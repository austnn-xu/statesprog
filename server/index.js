import { createServer as httpServer } from "node:http";
import { DatabaseSync, backup } from "node:sqlite";
import { randomBytes, createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { extname } from "node:path";
import { reject, sameSecret, parseCommand, validatePhotos } from "./validation.js";
import { apply, createEvent, view } from "./domain.js";

function openDatabase(path) {
  const db = new DatabaseSync(path, { timeout: 3000 });
  db.exec(`
    CREATE TABLE IF NOT EXISTS events (id TEXT PRIMARY KEY, data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS receipts (
      actor TEXT NOT NULL, requestId TEXT NOT NULL, digest TEXT NOT NULL,
      PRIMARY KEY(actor, requestId)
    );
  `);
  return db;
}

function authorize(db, organizerKey, header) {
  const token = /^Bearer (\S+)$/i.exec(header)?.[1];
  if (token && sameSecret(token, organizerKey)) return { actor: "admin" };
  if (token) {
    const [id] = token.split(".");
    const row = db
      .prepare(
        `
      SELECT events.id AS eventId, person.value ->> 'key' AS secret
      FROM events, json_each(events.data, '$.people') AS person
      WHERE person.value ->> 'id' = ?
    `,
      )
      .get(id);
    if (row && sameSecret(token, id + "." + row.secret))
      return { actor: id, eventId: row.eventId };
  }
  reject("Check your access key and try again.", 401);
}

async function readCommand(req) {
  if (!/^application\/json(?:;|$)/i.test(req.headers["content-type"]))
    reject("Expected JSON.");
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 16 * 1024 * 1024) reject("Request exceeds 16 MiB.", 413);
    chunks.push(chunk);
  }
  return parseCommand(Buffer.concat(chunks).toString());
}

function commit(db, { actor, eventId }, cmd) {
  const digest = createHash("sha256").update(JSON.stringify(cmd)).digest("hex");
  db.exec("BEGIN IMMEDIATE");
  try {
    const receipt = db
      .prepare("SELECT digest FROM receipts WHERE actor=? AND requestId=?")
      .get(actor, cmd.requestId);
    // Check the receipt first so a committed retry can use the original event version.
    if (receipt) {
      if (receipt.digest !== digest)
        reject("This request ID was already used for another change.", 409);
    } else {
      if (cmd.type === "create") {
        const event = createEvent(cmd);
        db.prepare("INSERT INTO events VALUES(?,?)").run(
          event.id,
          JSON.stringify(event),
        );
      } else {
        if (typeof cmd.eventId !== "string") reject("Choose an event.");
        const row = db
          .prepare("SELECT data FROM events WHERE id=?")
          .get(eventId ?? cmd.eventId);
        if (!row) reject("Event unavailable.");
        const event = JSON.parse(row.data);
        if (event.id !== cmd.eventId) reject("Event unavailable.");
        if (cmd.version !== event.version)
          reject("The event changed. Refresh and review your changes.", 409);
        apply(event, actor, cmd);
        event.version++;
        db.prepare("UPDATE events SET data=? WHERE id=?").run(
          JSON.stringify(event),
          event.id,
        );
      }
      db.prepare("INSERT INTO receipts VALUES(?,?,?)").run(
        actor,
        cmd.requestId,
        digest,
      );
    }
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

async function api(req, res, db, organizerKey) {
  const user = authorize(db, organizerKey, req.headers.authorization);
  if (req.method === "POST") {
    const cmd = await readCommand(req);
    if (
      user.actor !== "admin" &&
      (cmd.eventId !== user.eventId ||
        !["status", "ack", "issue"].includes(cmd.type))
    )
      reject("No permission for this action.", 403);
    await validatePhotos(cmd);
    commit(db, user, cmd);
  } else if (req.method !== "GET") reject("Unsupported method.", 405);
  const rows =
    user.actor === "admin"
      ? db.prepare("SELECT data FROM events ORDER BY rowid").all()
      : db.prepare("SELECT data FROM events WHERE id=?").all(user.eventId);
  const events = rows.map((row) => view(JSON.parse(row.data), user.actor));
  res.end(JSON.stringify({ events, actor: user.actor }));
}

const types = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".woff2": "font/woff2",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".json": "application/json",
};
async function asset(req, res) {
  const path = req.url.split("?")[0];
  const file = path === "/" ? "/index.html" : path;
  if (
    req.method !== "GET" ||
    !(
      file === "/index.html" ||
      file === "/plan.svg" ||
      file === "/film/manifest.json" ||
      /^\/film\/[\w-]+\/\d+\/f_\d+\.webp$/.test(file) ||
      /^\/assets\/[\w.-]+$/.test(file)
    ) ||
    !types[extname(file)]
  )
    reject("Not found.", 404);
  const data = await readFile(new URL("../dist" + file, import.meta.url)).catch(
    () => reject("Not found.", 404),
  );
  res.setHeader("Content-Type", types[extname(file)]);
  res.end(data);
}

export function createServer(path, organizerKey) {
  if (!organizerKey) throw new Error("Missing organizer key");
  const db = openDatabase(path);
  const server = httpServer(async (req, res) => {
    res.setHeader("Content-Type", "application/json");
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; base-uri 'none'; frame-ancestors 'none'; object-src 'none'",
    );
    try {
      if (req.url === "/api") await api(req, res, db, organizerKey);
      else await asset(req, res);
    } catch (error) {
      if (!error.status) console.error(error);
      res.statusCode = error.status || 500;
      res.end(
        JSON.stringify({
          error: error.status
            ? error.message
            : "Server error. Refresh to check your changes.",
        }),
      );
    }
  });
  server.on("close", () => db.close());
  return server;
}

if (import.meta.main) {
  process.umask(0o077);
  mkdirSync(".data", { recursive: true, mode: 0o700 });
  const path = ".data/events.sqlite";
  if (process.argv[2] === "--backup") {
    const db = new DatabaseSync(path, { readOnly: true });
    const target = ".data/backup-" + Date.now() + ".sqlite";
    await backup(db, target);
    db.close();
    console.log("Saved private database snapshot to", target);
  } else {
    const keyFile = ".data/organizer.key";
    try {
      writeFileSync(keyFile, randomBytes(32).toString("base64url"), {
        flag: "wx",
        mode: 0o600,
      });
    } catch (e) {
      if (e.code !== "EEXIST") throw e;
    }
    const key = readFileSync(keyFile, "utf8").trim();
    const server = createServer(path, key);
    server.listen(
      Number(process.env.PORT ?? 3000),
      process.env.STATIONWISE_HOST ?? "127.0.0.1",
      () => {
        console.log("Stationwise http://127.0.0.1:" + server.address().port);
        console.log("Private organizer key:", key);
      },
    );
  }
}
