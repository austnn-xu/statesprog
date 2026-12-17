import { randomBytes, randomUUID } from "node:crypto";
import { categories, nextStatuses } from "../src/lib/shared.js";

function check(ok, message, status = 400) {
  if (!ok) throw Object.assign(new Error(message), { status });
}

function field(value, label, max = 80, required = true) {
  if (!required && value == null) return "";
  check(
    typeof value === "string" && (!required || value.trim()),
    label + " is required.",
  );
  check(
    value.trim().length <= max,
    label + " must be at most " + max + " characters.",
  );
  return value.trim();
}

function get(list, id, label) {
  const item = list.find((i) => i.id === id);
  check(item, "Choose a valid " + label + " in this event.");
  return item;
}

function zone(z) {
  check(
    typeof z?.id === "string" &&
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        z.id,
      ),
    "Invalid location ID.",
  );
  const { id, kind, x, y, w, h } = z;
  const name = field(z.name, "Location name", 40);
  check(
    kind === "station" || kind === "landmark",
    "Choose station or landmark.",
  );
  const [minW, minH] = kind === "station" ? [110, 70] : [40, 40];
  check(
    [x, y, w, h].every(Number.isFinite) &&
      w >= minW &&
      h >= minH &&
      x >= 0 &&
      y >= 0 &&
      x + w <= 1000 &&
      y + h <= 600,
    name +
      " must fit inside the map and measure at least " +
      minW +
      " × " +
      minH +
      ".",
  );
  const photo = z.photo ?? "";
  check(typeof photo === "string", "Invalid photo.");
  if (photo) {
    const prefix = "data:image/jpeg;base64,";
    const bytes = Buffer.from(photo.slice(prefix.length), "base64");
    check(
      bytes.length <= 500000 &&
        bytes[0] === 255 &&
        bytes[1] === 216 &&
        bytes[2] === 255 &&
        photo === prefix + bytes.toString("base64"),
      "Choose a JPEG up to 500 KB.",
    );
  }
  return {
    id,
    name,
    kind,
    x,
    y,
    w,
    h,
    photo,
    alt: field(z.alt, "Photo description", 200, !!photo),
    directions: field(z.directions, "Directions", 500, false),
    access: field(z.access, "Access notes", 500, false),
  };
}

function validateReferences(e, zones) {
  for (const job of e.jobs) {
    check(
      zones.some((z) => z.id === job.zoneId && z.kind === "station"),
      "A scheduled station cannot be removed or changed to a landmark.",
    );
  }
}

function validateTime(value) {
  check(
    typeof value === "string" &&
      /^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(value) &&
      Number.isFinite(Date.parse(value + "Z")) &&
      new Date(value + "Z").toISOString().slice(0, 16) === value,
    "Enter a valid UTC date and time.",
  );
}

export function createEvent(cmd) {
  return {
    // The client uses the request ID to select the new event after a retry.
    id: cmd.requestId,
    name: field(cmd.name, "Event name"),
    venue: field(cmd.venue, "Venue"),
    version: 1,
    revision: 0,
    draft: [],
    zones: [],
    blocks: [],
    jobs: [],
    people: [],
    assignments: [],
    issues: [],
  };
}

export function view(e, actor) {
  if (actor === "admin") return e;
  const person = e.people.find((p) => p.id === actor);
  check(person, "Access denied.", 403);
  const assignments = e.assignments.filter((a) => a.personId === actor);
  const jobs = e.jobs.filter((j) => assignments.some((a) => a.jobId === j.id));
  return {
    id: e.id,
    name: e.name,
    venue: e.venue,
    version: e.version,
    revision: e.revision,
    draft: [],
    zones: e.zones,
    people: [{ id: person.id, name: person.name }],
    assignments,
    jobs,
    blocks: e.blocks.filter((b) => jobs.some((j) => j.blockId === b.id)),
    issues: e.issues.filter((i) => i.personId === actor),
  };
}

const terminal = (a) =>
  ["completed", "canceled", "unavailable"].includes(a.status);

function log(a, at, description) {
  a.updatedAt = at;
  a.history.push({
    at,
    status: a.status,
    jobId: a.jobId,
    revision: a.revision,
    description,
  });
}

function revise(a, at, description) {
  a.revision++;
  a.ackAt = null;
  // New guidance needs acknowledgment. The volunteer keeps their status and arrival time.
  log(a, at, description);
}

function publish(e, at) {
  validateReferences(e, e.draft);
  const stations = e.draft.filter((z) => z.kind === "station");
  check(stations.length, "Add a station before publishing.");
  for (const station of stations) {
    check(
      station.directions,
      "Add directions for " + station.name + " before publishing.",
    );
  }
  for (const a of e.assignments) {
    if (terminal(a)) continue;
    const { zoneId } = get(e.jobs, a.jobId, "opportunity");
    const before = get(e.zones, zoneId, "station");
    const after = get(e.draft, zoneId, "station");
    const changes = [];
    if (before.name !== after.name)
      changes.push(before.name + " → " + after.name);
    if (["x", "y", "w", "h"].some((k) => before[k] !== after[k]))
      changes.push("map position or size changed");
    for (const key of ["directions", "access"]) {
      if (before[key] !== after[key])
        changes.push(key + " “" + before[key] + "” → “" + after[key] + "”");
    }
    if (before.photo !== after.photo || before.alt !== after.alt)
      changes.push("photo guidance changed");
    if (changes.length) revise(a, at, after.name + " · " + changes.join(" · "));
  }
  e.zones = structuredClone(e.draft);
  e.revision++;
}

function volunteer(e, actor, cmd, at) {
  const a = e.assignments.find(
    (item) => item.id === cmd.assignmentId && item.personId === actor,
  );
  check(a, "Only the assigned volunteer can do this.", 403);
  check(
    a.revision === cmd.revision,
    "Assignment changed. Review the latest details.",
    409,
  );
  check(!terminal(a), "This assignment is closed.");
  if (cmd.type === "issue") {
    check(categories.includes(cmd.category), "Select an issue category.");
    const { zoneId } = get(e.jobs, a.jobId, "opportunity");
    // Store the current job and station so later moves leave this report in place.
    e.issues.push({
      id: randomUUID(),
      assignmentId: a.id,
      jobId: a.jobId,
      zoneId,
      personId: actor,
      category: cmd.category,
      note: field(cmd.note, "Note", 500, false),
      status: "new",
      createdAt: at,
      updatedAt: at,
    });
  } else if (cmd.type === "ack") {
    if (a.ackAt) return;
    a.ackAt = at;
    log(a, at, "Acknowledged");
  } else {
    check(nextStatuses(a).includes(cmd.status), "Invalid status transition.");
    a.status = cmd.status;
    if (a.status === "arrived") a.arrivedAt = at;
    log(a, at, "Reported " + a.status);
  }
}

export function apply(e, actor, cmd) {
  const at = new Date().toISOString();
  if (["issue", "ack", "status"].includes(cmd.type))
    return volunteer(e, actor, cmd, at);
  check(actor === "admin", "Organizer access required.", 403);
  switch (cmd.type) {
    case "draft": {
      check(
        Array.isArray(cmd.zones) && cmd.zones.length <= 24,
        "A map supports up to 24 locations.",
      );
      const draft = cmd.zones.map(zone);
      check(
        new Set(draft.map((z) => z.id)).size === draft.length,
        "Duplicate location ID.",
      );
      validateReferences(e, draft);
      e.draft = draft;
      break;
    }
    case "publish":
      publish(e, at);
      break;
    case "block": {
      const { start, end } = cmd;
      validateTime(start);
      validateTime(end);
      check(start < end, "End must be after start.");
      check(
        !e.blocks.some((b) => b.start < end && start < b.end),
        "Time blocks cannot overlap.",
      );
      e.blocks.push({
        id: randomUUID(),
        name: field(cmd.name, "Block name"),
        start,
        end,
      });
      e.blocks.sort((a, b) => a.start.localeCompare(b.start));
      break;
    }
    case "job": {
      const { blockId, zoneId, required } = cmd;
      get(e.blocks, blockId, "time block");
      check(
        get(e.zones, zoneId, "station").kind === "station",
        "Choose a published station.",
      );
      check(
        e.draft.some((z) => z.id === zoneId && z.kind === "station"),
        "This station was removed from the draft. Publish the map before scheduling.",
      );
      check(
        Number.isSafeInteger(required) && required > 0,
        "Enter a positive whole staffing target.",
      );
      check(
        !e.jobs.some((j) => j.blockId === blockId && j.zoneId === zoneId),
        "Station already scheduled in this block.",
      );
      e.jobs.push({
        id: randomUUID(),
        blockId,
        zoneId,
        required,
        role: field(cmd.role, "Role"),
        instructions: field(cmd.instructions, "Instructions", 500, false),
      });
      break;
    }
    case "person":
      e.people.push({
        id: randomUUID(),
        name: field(cmd.name, "Volunteer name"),
        key: randomBytes(32).toString("hex"),
      });
      break;
    case "assign": {
      const { personId, jobId } = cmd;
      get(e.people, personId, "volunteer");
      const job = get(e.jobs, jobId, "opportunity");
      // Blocks never overlap, so a volunteer can only have a conflict in this block.
      check(
        !e.assignments.some(
          (a) =>
            a.personId === personId &&
            !["unavailable", "canceled"].includes(a.status) &&
            get(e.jobs, a.jobId, "opportunity").blockId === job.blockId,
        ),
        "Volunteer already scheduled in this block.",
      );
      const a = {
        id: randomUUID(),
        personId,
        jobId,
        status: "assigned",
        revision: 1,
        ackAt: null,
        arrivedAt: null,
        history: [],
      };
      log(a, at, "Assigned to " + get(e.zones, job.zoneId, "station").name);
      e.assignments.push(a);
      break;
    }
    case "cancel": {
      const a = get(e.assignments, cmd.assignmentId, "assignment");
      check(!terminal(a), "This assignment is closed.");
      a.status = "canceled";
      log(a, at, "Canceled by organizer");
      break;
    }
    case "move": {
      const a = get(e.assignments, cmd.assignmentId, "assignment");
      check(
        a.revision === cmd.revision,
        "Assignment changed. Refresh before moving.",
        409,
      );
      check(a.status === "assigned", "Only assigned volunteers may move.");
      const from = get(e.jobs, a.jobId, "opportunity");
      const to = get(e.jobs, cmd.jobId, "opportunity");
      check(
        from.id !== to.id && from.blockId === to.blockId,
        "Choose another station in this block.",
      );
      const destination = (j) =>
        get(e.zones, j.zoneId, "station").name + " (" + j.role + ")";
      a.jobId = to.id;
      revise(a, at, destination(from) + " → " + destination(to));
      break;
    }
    case "resolve": {
      const i = get(e.issues, cmd.issueId, "issue");
      check(
        (i.status === "new" && cmd.status === "acknowledged") ||
          (i.status === "acknowledged" && cmd.status === "resolved"),
        "Invalid issue transition.",
      );
      i.status = cmd.status;
      i.updatedAt = at;
      break;
    }
    default:
      check(false, "Unknown action.");
  }
}
