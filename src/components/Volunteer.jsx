import React, { useState } from "react";
import MapView from "./MapView.jsx";
import { categories, when, stamp, nextStatuses } from "../lib/shared.js";
import { MapPin, MessageCircleQuestion } from "lucide-react";
const actions = {
  arrived: "Report arrival",
  working: "Start work",
  blocked: "I’m blocked",
  completed: "Finish shift",
  unavailable: "I’m unavailable",
};
function Destination({ event: e, a, send }) {
  const j = e.jobs.find((x) => x.id === a.jobId),
    z = e.zones.find((x) => x.id === j.zoneId);
  const [location, select] = useState(z.id);
  const place = e.zones.find((x) => x.id === location) || z;
  const ref = { assignmentId: a.id, revision: a.revision };
  const availableStatuses = nextStatuses(a);
  const open = availableStatuses.length > 0;
  const needsAcknowledgment = open && !a.ackAt && a.revision > 1;
  const update = needsAcknowledgment
    ? a.history.find((entry) => entry.revision === a.revision)
    : null;
  return (
    <section className="panel stack">
      <b className="muted">{when(e.blocks.find((b) => b.id === j.blockId))}</b>
      {needsAcknowledgment && (
        <div className="notice">
          <b>Assignment updated · {stamp(update.at)}</b>
          <p>{update.description}</p>
        </div>
      )}
      <h2>
        <MapPin /> {z.name}
      </h2>
      <h3>
        {j.role} · {a.status}
      </h3>
      {j.instructions && <p>{j.instructions}</p>}
      <p>
        <b>Getting there</b>
        <br />
        {z.directions}
      </p>
      {z.access && (
        <p>
          <b>Access notes from organizer</b>
          <br />
          {z.access}
        </p>
      )}
      {z.photo && <img src={z.photo} alt={z.alt} />}
      <details>
        <summary>Venue map and location list</summary>
        <MapView zones={e.zones} selected={place.id} onSelect={select} />
        <label>
          Explore locations
          <select onChange={(ev) => select(ev.target.value)} value={place.id}>
            {e.zones.map((x) => (
              <option value={x.id} key={x.id}>
                {x.name}
                {x.id === z.id ? " · Your station" : ""}
              </option>
            ))}
          </select>
        </label>
        <p>
          {place.directions} {place.access}
        </p>
        {place.photo && <img src={place.photo} alt={place.alt} />}
      </details>
      {a.ackAt && <small>Acknowledged {stamp(a.ackAt)}</small>}
      {open && (
        <fieldset className="stack" disabled={!send}>
          {!a.ackAt && (
            <button
              className="primary"
              onClick={() => send({ type: "ack", ...ref })}
            >
              Acknowledge assignment
            </button>
          )}
          {availableStatuses.map((status) => (
            <button
              key={status}
              onClick={() => {
                if (
                  !["unavailable", "completed"].includes(status) ||
                  confirm("Close this assignment as " + status + "?")
                )
                  send({ type: "status", status, ...ref });
              }}
            >
              {actions[status]}
            </button>
          ))}
          <details>
            <summary>
              <MessageCircleQuestion size={18} /> Report an issue
            </summary>
            <form
              className="stack"
              onSubmit={async (ev) => {
                ev.preventDefault();
                const f = ev.target;
                if (
                  await send({
                    ...Object.fromEntries(new FormData(f)),
                    type: "issue",
                    ...ref,
                  })
                ) {
                  f.reset();
                  f.parentElement.open = false;
                }
              }}
            >
              <small>
                For operational help at {z.name} only. No emergency dispatch.
                Avoid personal or medical details.
              </small>
              <label>
                Category
                <select name="category">
                  {categories.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </label>
              <label>
                Note
                <textarea maxLength={500} name="note" />
              </label>
              <button>Send request</button>
            </form>
          </details>
        </fieldset>
      )}
      {e.issues
        .filter((i) => i.assignmentId === a.id)
        .map((i) => (
          <div className="line" key={i.id}>
            {e.zones.find((x) => x.id === i.zoneId)?.name} · {i.category} ·{" "}
            <b>{i.status}</b>
            <p>{i.note}</p>
          </div>
        ))}
      <details>
        <summary>Assignment history</summary>
        {a.history.toReversed().map((h, i) => (
          <p key={i}>
            {stamp(h.at)} · {h.description}
          </p>
        ))}
      </details>
    </section>
  );
}
export default function Volunteer({ event: e, actor, send }) {
  const index = (a) =>
    e.blocks.findIndex(
      (b) => b.id === e.jobs.find((j) => j.id === a.jobId).blockId,
    );
  const list = e.assignments
    .filter((a) => a.personId === actor)
    .sort((a, b) => index(a) - index(b));
  return (
    <div className="narrow stack">
      <h2>{e.people.find((p) => p.id === actor).name} · My shifts</h2>
      {!list.length && <p>No shifts yet. Check with your organizer.</p>}
      {/* A new revision resets the map selection to the assigned station. */}
      {list.map((a) => (
        <Destination key={a.id + a.revision} event={e} a={a} send={send} />
      ))}
    </div>
  );
}
