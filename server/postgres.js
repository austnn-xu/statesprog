import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import pg from "pg";
import { apply, createEvent, view } from "./domain.js";
import { reject, sameSecret } from "./validation.js";

let pool;
function database() {
  if (!process.env.DATABASE_URL) throw new Error("Missing database configuration");
  pool ??= new pg.Pool({
    connectionString: process.env.DATABASE_URL,
    max: 1,
    connectionTimeoutMillis: 5000,
    idleTimeoutMillis: 10000,
    ssl: {
      ca: readFileSync(new URL("./supabase-ca.crt", import.meta.url), "utf8"),
      rejectUnauthorized: true,
    },
  });
  return pool;
}

export async function authorize(header) {
  const organizerKey = process.env.STATIONWISE_ORGANIZER_KEY;
  if (!organizerKey) throw new Error("Missing organizer key");
  const testOrganizerKey = process.env.STATIONWISE_TEST_ORGANIZER_KEY;
  const token = /^Bearer (\S+)$/i.exec(header)?.[1];
  // A separately configured test key grants the same Organizer permissions.
  if (
    token &&
    (sameSecret(token, organizerKey) ||
      (testOrganizerKey && sameSecret(token, testOrganizerKey)))
  ) {
    return { actor: "admin" };
  }
  if (token) {
    const [id] = token.split(".");
    const { rows } = await database().query(
      `SELECT e.id AS event_id, person ->> 'key' AS secret
       FROM stationwise.events e
       CROSS JOIN LATERAL jsonb_array_elements(e.data -> 'people') AS person
       WHERE person ->> 'id' = $1`,
      [id],
    );
    const row = rows[0];
    if (row && sameSecret(token, id + "." + row.secret))
      return { actor: id, eventId: row.event_id };
  }
  reject("Check your access key and try again.", 401);
}

export function stateTag(actor, events) {
  const versions = events.map(({ id, version }) => [id, Number(version)]);
  return '"' + createHash("sha256").update(JSON.stringify([actor, versions])).digest("hex") + '"';
}

export async function readStateTag(user) {
  const admin = user.actor === "admin";
  const { rows } = await database().query(
    admin
      ? "SELECT id, data->>'version' AS version FROM stationwise.events ORDER BY sequence"
      : "SELECT id, data->>'version' AS version FROM stationwise.events WHERE id = $1",
    admin ? [] : [user.eventId],
  );
  return stateTag(user.actor, rows);
}

export async function readState(user) {
  const admin = user.actor === "admin";
  const { rows } = await database().query(
    admin
      ? "SELECT data FROM stationwise.events ORDER BY sequence"
      : "SELECT data FROM stationwise.events WHERE id = $1",
    admin ? [] : [user.eventId],
  );
  return { actor: user.actor, events: rows.map(({ data }) => view(data, user.actor)) };
}

export async function commit({ actor, eventId }, cmd) {
  const digest = createHash("sha256").update(JSON.stringify(cmd)).digest("hex");
  const client = await database().connect();
  try {
    await client.query("BEGIN");
    // Serialize retries for the same actor and request ID, even before a receipt exists.
    await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))", [
      actor + ":" + cmd.requestId,
    ]);
    const { rows: receipts } = await client.query(
      "SELECT digest FROM stationwise.receipts WHERE actor = $1 AND request_id = $2",
      [actor, cmd.requestId],
    );
    if (receipts.length) {
      if (receipts[0].digest !== digest)
        reject("This request ID was already used for another change.", 409);
    } else {
      if (cmd.type === "create") {
        const event = createEvent(cmd);
        await client.query("INSERT INTO stationwise.events (id, data) VALUES ($1, $2)", [
          event.id, event,
        ]);
      } else {
        if (typeof cmd.eventId !== "string") reject("Choose an event.");
        // Lock the event until its version, update and receipt are committed together.
        const { rows } = await client.query(
          "SELECT data FROM stationwise.events WHERE id = $1 FOR UPDATE",
          [eventId ?? cmd.eventId],
        );
        if (!rows.length) reject("Event unavailable.");
        const event = rows[0].data;
        if (event.id !== cmd.eventId) reject("Event unavailable.");
        if (cmd.version !== event.version)
          reject("The event changed. Refresh and review your changes.", 409);
        apply(event, actor, cmd);
        event.version++;
        await client.query("UPDATE stationwise.events SET data = $1 WHERE id = $2", [
          event, event.id,
        ]);
      }
      await client.query(
        "INSERT INTO stationwise.receipts (actor, request_id, digest) VALUES ($1, $2, $3)",
        [actor, cmd.requestId, digest],
      );
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function uploadPart(requestId, part, total, bytes) {
  // Uploads are temporary; identical parts can be retried after a lost response.
  await database().query("DELETE FROM stationwise.upload_parts WHERE expires_at < now()");
  const { rowCount } = await database().query(
    `INSERT INTO stationwise.upload_parts (request_id, part, total, data)
      VALUES ($1, $2, $3, $4)
      ON CONFLICT (request_id, part) DO UPDATE
      SET expires_at = now() + interval '1 hour'
      WHERE stationwise.upload_parts.data = EXCLUDED.data
        AND stationwise.upload_parts.total = EXCLUDED.total`,
    [requestId, part, total, bytes],
  );
  if (!rowCount) reject("Upload part does not match the earlier request.", 409);
}

export async function readUpload(requestId, total) {
  const { rows } = await database().query(
    `SELECT part, total, data FROM stationwise.upload_parts
     WHERE request_id = $1 AND expires_at > now() ORDER BY part`,
    [requestId],
  );
  if (rows.length !== total || rows.some((row, index) => row.total !== total || row.part !== index))
    reject("The map upload is incomplete. Retry the change.", 409);
  return Buffer.concat(rows.map((row) => row.data));
}
