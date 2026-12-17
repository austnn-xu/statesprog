import sharp from "sharp";
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { once } from "node:events";
import { createServer } from "../server/index.js";
import { coverage } from "../src/lib/shared.js";

// Synthetic event data. Each scenario has its own SQLite file and real HTTP server.
const block = {
  type: "block",
  name: "Night",
  start: "2027-02-28T23:00",
  end: "2027-03-01T01:00",
};
const token = (person) => person.id + "." + person.key;
const reference = (a) => ({ assignmentId: a.id, revision: a.revision });

async function scenario(t) {
  const dir = await mkdtemp(join(tmpdir(), "stationwise-"));
  const key = randomUUID();
  let server;
  const close = () => new Promise((resolve) => server.close(resolve));
  async function restart() {
    if (server) await close();
    server = createServer(join(dir, "test.db"), key);
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
  }
  await restart();
  t.after(async () => {
    await close();
    await rm(dir, { recursive: true });
  });

  async function request(body, auth = key, expected = 200) {
    const response = await fetch(
      "http://127.0.0.1:" + server.address().port + "/api",
      {
        method: body ? "POST" : "GET",
        headers: {
          Authorization: "Bearer " + auth,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      },
    );
    const result = await response.json();
    if (expected !== null)
      assert.equal(response.status, expected, body?.type + ": " + result.error);
    if (!response.ok) assert.ok(result.error);
    return { ...result, code: response.status };
  }
  const read = async (auth) => (await request(undefined, auth)).events[0];
  let state;
  function command(cmd) {
    return {
      eventId: state?.id,
      version: state?.version,
      requestId: randomUUID(),
      ...cmd,
    };
  }
  async function send(cmd, auth, expected) {
    const result = await request(command(cmd), auth, expected);
    state = await read();
    return result;
  }
  await send({ type: "create", name: "Distribution", venue: "Gym" });
  const zones = ["Packing", "Sorting", "Delivery", "Entry", "Supplies"].map(
    (name, i) => ({
      id: randomUUID(),
      name,
      kind: "station",
      x: 10 + i * 190,
      y: 100,
      w: 180,
      h: 100,
      directions: "Follow the arrows",
      access: "Side door",
      photo: "",
      alt: "",
    }),
  );
  await send({ type: "draft", zones });
  await send({ type: "publish" });
  await send(block);
  for (const zone of zones.slice(0, 3)) {
    await send({
      type: "job",
      zoneId: zone.id,
      blockId: state.blocks[0].id,
      role: "Helper",
      instructions: "Label boxes",
      required: 4,
    });
  }
  for (const name of ["Alex", "Robin"]) {
    await send({ type: "person", name });
    await send({
      type: "assign",
      personId: state.people.find((p) => p.name === name).id,
      jobId: state.jobs[0].id,
    });
  }
  const [a, b] = state.assignments;
  return {
    restart,
    command,
    send,
    request,
    read,
    event: () => state,
    a,
    b,
    auth: token(state.people.find((p) => p.id === a.personId)),
    other: token(state.people.find((p) => p.id === b.personId)),
  };
}

test("AC1: publish, assign, reload and limit personal destination access", async (t) => {
  const { event, restart, read, request, send, auth, a, other } =
    await scenario(t);
  const { zones, jobs } = event();
  assert.equal(zones.length, 5);
  await send({ type: "ack", ...reference(a) }, auth);
  const draft = structuredClone(zones);
  draft[0].x += 5;
  draft[0].directions = "Follow the new signs";
  await send({ type: "draft", zones: draft });
  await restart();
  assert.deepEqual(await read(), event());
  const own = await read(auth);
  assert.deepEqual(own.zones, zones);
  assert.deepEqual(own.draft, []);
  assert.deepEqual(
    own.people.map((p) => p.id),
    [a.personId],
  );
  assert.equal(own.people[0].key, undefined);
  assert.deepEqual(
    own.assignments.map((x) => x.id),
    [a.id],
  );
  assert.equal(own.jobs[0].zoneId, jobs[0].zoneId);
  await request(undefined, auth + "x", 401);
  await send({ type: "publish" }, auth, 403);
  await send({ type: "ack", ...reference(a) }, other, 403);
  await send({ type: "publish" });
  const updated = await read(auth);
  assert.equal(updated.zones[0].directions, draft[0].directions);
  assert.equal(updated.assignments[0].jobId, a.jobId);
  assert.equal(updated.assignments[0].ackAt, null);
  assert.equal(updated.assignments[0].revision, a.revision + 1);
});

test("AC1: invalid geometry, photo, references and deletion leave state unchanged", async (t) => {
  const { event, send, a } = await scenario(t);
  const initial = event();
  const [first, ...others] = initial.zones;
  for (const bad of [
    { x: -1 },
    { w: 1001 },
    { name: " " },
    { photo: "data:image/jpeg;base64,SGk=", alt: "Entrance" },
  ]) {
    await send(
      { type: "draft", zones: [{ ...first, ...bad }, ...others] },
      undefined,
      400,
    );
  }
  await send({ type: "draft", zones: others }, undefined, 400);
  await send(
    { type: "assign", personId: a.personId, jobId: randomUUID() },
    undefined,
    400,
  );
  await send(
    {
      type: "job",
      role: "Runner",
      instructions: "",
      blockId: initial.blocks[0].id,
      zoneId: others.at(-1).id,
      required: 0,
    },
    undefined,
    400,
  );
  assert.deepEqual(event(), initial);
});

test("AC2: half-open overnight blocks, staffing and unavailability", async (t) => {
  const { event, send, a, b, auth, other } = await scenario(t);
  const job = event().jobs[0];
  await send(
    { type: "assign", jobId: event().jobs[1].id, personId: a.personId },
    undefined,
    400,
  );
  for (const start of ["2027-03-01T00:59", block.end]) {
    await send({ ...block, name: "Overlap", start }, undefined, 400);
  }
  await send(
    {
      ...block,
      name: "Invalid calendar day",
      start: "2027-02-29T12:00",
      end: "2027-03-01T13:00",
    },
    undefined,
    400,
  );
  await send({
    ...block,
    name: "Morning",
    start: block.end,
    end: "2027-03-01T03:00",
  });
  await send({
    type: "job",
    role: "Runner",
    instructions: "Move boxes",
    blockId: event().blocks[1].id,
    zoneId: job.zoneId,
    required: 1,
  });
  await send({
    type: "assign",
    jobId: event().jobs.at(-1).id,
    personId: a.personId,
  });
  await send({ type: "ack", ...reference(a) }, auth);
  await send({ type: "ack", ...reference(b) }, other);
  assert.deepEqual(coverage(event(), job), {
    planned: 2,
    confirmed: 2,
    arrived: 0,
    required: 4,
  });
  await send({ type: "status", ...reference(b), status: "unavailable" }, other);
  assert.deepEqual(coverage(event(), job), {
    planned: 1,
    confirmed: 1,
    arrived: 0,
    required: 4,
  });
});

test("AC3: concurrent moves, lost-response retries, targeted revisions and stale acknowledgments", async (t) => {
  const { event, request, command, read, send, a, auth, other } =
    await scenario(t);
  await send(
    { type: "status", ...reference(a), status: "completed" },
    auth,
    400,
  );
  const ack = command({ type: "ack", ...reference(a) });
  await request(ack, auth);
  const confirmed = await read();
  await request(ack, auth);
  assert.deepEqual(await read(), confirmed);
  const unchanged = await read(other);
  const moves = confirmed.jobs
    .slice(1)
    .map((job) =>
      command({
        type: "move",
        ...reference(a),
        version: confirmed.version,
        jobId: job.id,
      }),
    );
  const results = await Promise.all(
    moves.map((body) => request(body, undefined, null)),
  );
  assert.deepEqual(results.map((r) => r.code).sort(), [200, 409]);
  const winner = moves[results.findIndex((r) => r.code === 200)];
  const after = await read();
  await request(winner);
  assert.deepEqual(await read(), after);
  const moved = (await read(auth)).assignments[0];
  assert.equal(moved.jobId, winner.jobId);
  assert.equal(moved.revision, a.revision + 1);
  assert.equal(moved.ackAt, null);
  assert.equal(
    moved.history.length,
    confirmed.assignments[0].history.length + 1,
  );
  assert.deepEqual((await read(other)).assignments, unchanged.assignments);
  await send(
    { type: "ack", ...reference(a), version: after.version },
    auth,
    409,
  );
  assert.deepEqual(event(), after);
  await send({ type: "ack", ...reference(moved) }, auth);
  assert.ok((await read(auth)).assignments[0].ackAt);
});

test("AC4: issue submission retries, scoped visibility, acknowledgment and resolution", async (t) => {
  const { event, command, send, request, read, auth, other, a } =
    await scenario(t);
  const issue = {
    type: "issue",
    ...reference(a),
    category: "Supply shortage",
    note: "Need boxes",
  };
  await send({ ...issue, note: "x".repeat(5000) }, auth, 400);
  await send(issue, other, 403);
  const body = command(issue);
  await Promise.all([request(body, auth), request(body, auth)]);
  await request(body, auth);
  const initial = await read();
  assert.equal(initial.version, event().version + 1);
  assert.equal(initial.issues.length, 1);
  const [report] = initial.issues;
  assert.equal(report.zoneId, initial.jobs[0].zoneId);
  assert.equal(report.status, "new");
  assert.equal(report.personId, a.personId);
  assert.deepEqual((await read(other)).issues, []);
  const resolve = {
    type: "resolve",
    issueId: report.id,
    status: "acknowledged",
  };
  await send({ ...resolve, version: initial.version }, auth, 403);
  await send(resolve);
  assert.equal(event().issues[0].status, "acknowledged");
  await send({ ...resolve, status: "resolved" });
  assert.equal((await read(auth)).issues[0].status, "resolved");
});

test("AC1: decode a JPEG and require a text alternative before publishing", async (t) => {
  const { event, send, auth, read } = await scenario(t);
  const bytes = await sharp({
    create: { width: 20, height: 20, channels: 3, background: "red" },
  })
    .jpeg()
    .toBuffer();
  const zones = structuredClone(event().zones);
  zones[0].photo = "data:image/jpeg;base64," + bytes.toString("base64");
  await send({ type: "draft", zones }, undefined, 400);
  zones[0].alt = "Red sign";
  await send({ type: "draft", zones });
  await send({ type: "publish" });
  assert.deepEqual((await read(auth)).zones[0], zones[0]);
});

test("AC1: reject cross-event access and volunteer-created events", async (t) => {
  const { request, auth, a } = await scenario(t);
  const create = {
    type: "create",
    name: "Second",
    venue: "Garden",
    requestId: randomUUID(),
  };
  await request(create, auth, 403);
  const second = (await request(create)).events[1];
  assert.equal((await request(undefined, auth)).events.length, 1);
  await request(
    {
      type: "ack",
      ...reference(a),
      version: second.version,
      eventId: second.id,
      requestId: randomUUID(),
    },
    auth,
    403,
  );
});

test("AC3: retrying an arrival after restart records exactly one transition", async (t) => {
  const { event, send, request, auth, a, command, restart, read } =
    await scenario(t);
  await send({ type: "ack", ...reference(a) }, auth);
  const initial = event();
  const arrive = command({
    type: "status",
    ...reference(a),
    status: "arrived",
  });
  await request(arrive, auth);
  await restart();
  await request(arrive, auth);
  await request({ ...arrive, status: "working" }, auth, 409);
  const updated = await read();
  assert.equal(updated.version, initial.version + 1);
  assert.ok(updated.assignments[0].arrivedAt);
  assert.equal(
    updated.assignments[0].history.length,
    initial.assignments[0].history.length + 1,
  );
  assert.equal(coverage(updated, updated.jobs[0]).arrived, 1);
});

test("AC3: publishing new directions preserves a blockage and the recorded arrival", async (t) => {
  const { event, send, auth, a } = await scenario(t);
  await send({ type: "ack", ...reference(a) }, auth);
  for (const status of ["arrived", "blocked"]) {
    await send({ type: "status", ...reference(a), status }, auth);
  }
  const before = event().assignments[0];
  const zones = structuredClone(event().zones);
  zones[0].directions = "Use the north door";
  await send({ type: "draft", zones });
  await send({ type: "publish" });
  const after = event().assignments[0];
  assert.equal(after.status, "blocked");
  assert.equal(after.arrivedAt, before.arrivedAt);
  assert.equal(after.revision, before.revision + 1);
  assert.equal(after.ackAt, null);
  assert.equal(coverage(event(), event().jobs[0]).planned, 1);
});
