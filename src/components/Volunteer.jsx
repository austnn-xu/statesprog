import React, { useState, useRef, useId } from "react";
import MapView from "./MapView.jsx";
import { categories, when, stamp, nextStatuses } from "../lib/shared.js";
import {
  MapPin,
  MessageCircleQuestion,
  Map,
  X,
  Clock,
  Square,
  Camera,
  Navigation,
} from "lucide-react";
const actions = {
  arrived: "Report arrival",
  working: "Start work",
  blocked: "I’m blocked",
  completed: "Finish shift",
  unavailable: "I’m unavailable",
};
function LocationGuide({ zones, station }) {
  const dialog = useRef(null);
  const title = useId();
  const [location, select] = useState(station.id);
  const place = zones.find((x) => x.id === location) || station;
  const [visible, show] = useState(false);
  return (
    <>
      <button
        className="find"
        aria-haspopup="dialog"
        onClick={() => {
          select(station.id);
          show(true);
          dialog.current.showModal();
          dialog.current.scrollTop = 0;
        }}
      >
        <Map /> View venue map
      </button>
      <dialog
        onClose={() => show(false)}
        ref={dialog}
        aria-labelledby={title}
        className="guide"
      >
        <div className="guide-head row spread">
          <h2 id={title}>Venue map</h2>
          <button onClick={() => dialog.current.close()}>
            <X /> Back to shifts
          </button>
        </div>
        {visible && (
          <div className="stack guide-body">
            <button className="assigned" onClick={() => select(station.id)}>
              <Navigation /> Your station · {station.name}
            </button>
            <MapView zones={zones} selected={place.id} onSelect={select} />
            <section tabIndex={-1} className="place" aria-live="polite">
              <h3>{place.name}</h3>
              {place.directions && <p>{place.directions}</p>}
              {place.access && (
                <p>
                  <b>Access</b> · {place.access}
                </p>
              )}
              {place.photo && (
                <figure>
                  <img src={place.photo} alt={place.alt} />
                  <figcaption>{place.alt}</figcaption>
                </figure>
              )}
            </section>
            <div role="group" aria-label="Explore locations" className="places">
              <h3>Locations</h3>
              {zones.map((x) => (
                <button
                  key={x.id}
                  aria-pressed={x.id === place.id}
                  onClick={() => {
                    select(x.id);
                    dialog.current.scrollTop = 0;
                    dialog.current
                      .querySelector(".place")
                      .focus({ preventScroll: true });
                  }}
                >
                  {x.kind === "station" ? <Square /> : <MapPin />}
                  <span>
                    {x.name}
                    {x.id === station.id ? " · Your station" : ""}
                  </span>
                  {x.photo && <Camera aria-label="Photo" />}
                </button>
              ))}
            </div>
          </div>
        )}
      </dialog>
    </>
  );
}
function Destination({ event: e, a, send, saving }) {
  const j = e.jobs.find((x) => x.id === a.jobId),
    z = e.zones.find((x) => x.id === j.zoneId);
  const statusRef = useRef(null);
  const [progress, setProgress] = useState("");
  async function commit(command) {
    setProgress(command.type === "issue" ? "Sending request…" : "Saving…");
    const ok = await send(command);
    setProgress("");
    if (ok && command.type !== "issue") statusRef.current?.focus();
    return ok;
  }
  const ref = { assignmentId: a.id, revision: a.revision };
  const availableStatuses = nextStatuses(a);
  const open = availableStatuses.length > 0;
  const needsAcknowledgment = open && !a.ackAt && a.revision > 1;
  const update = needsAcknowledgment
    ? a.history.find((entry) => entry.revision === a.revision)
    : null;
  return (
    <section className="panel stack shift">
      <div className="shift-time">
        <Clock size={16} />
        {when(e.blocks.find((b) => b.id === j.blockId))}
      </div>
      {needsAcknowledgment && (
        <div className="notice">
          <b>Assignment updated · {stamp(update.at)}</b>
          <p>{update.description}</p>
        </div>
      )}
      <div className="shift-title">
        <h2>
          <MapPin /> {z.name}
        </h2>
        <div ref={statusRef} tabIndex={-1} className="row" role="status">
          <strong>{j.role}</strong>
          <span className="badge" data-status={a.status}>
            {a.status}
          </span>
        </div>
        {j.instructions && <p>{j.instructions}</p>}
      </div>
      <div className="directions">
        <b>Getting there</b>
        <p>{z.directions}</p>
        {z.access && (
          <p>
            <b>Access</b> · {z.access}
          </p>
        )}
        {z.photo && <img src={z.photo} alt={z.alt} />}
        <LocationGuide station={z} zones={e.zones} />
      </div>
      {progress && <strong role="status">{progress}</strong>}
      {a.ackAt && <small>Acknowledged {stamp(a.ackAt)}</small>}
      {open && (
        <fieldset className="stack" disabled={!send || saving || !!progress}>
          {!a.ackAt && (
            <button
              className="primary"
              onClick={() => commit({ type: "ack", ...ref })}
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
                  commit({ type: "status", status, ...ref });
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
                  await commit({
                    ...Object.fromEntries(new FormData(f)),
                    type: "issue",
                    ...ref,
                  })
                ) {
                  f.reset();
                  f.parentElement.open = false;
                  f.parentElement.querySelector("summary").focus();
                }
              }}
            >
              <small>
                Request help at {z.name}. For emergencies, contact emergency services.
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
export default function Volunteer({ event: e, actor, send, saving }) {
  const index = (a) =>
    e.blocks.findIndex(
      (b) => b.id === e.jobs.find((j) => j.id === a.jobId).blockId,
    );
  const list = e.assignments
    .filter((a) => a.personId === actor)
    .sort((a, b) => index(a) - index(b));
  return (
    <div className="narrow stack">
      <div className="volunteer-title">
        <h1>My shifts</h1>
        <p className="muted">{e.people.find((p) => p.id === actor).name}</p>
      </div>
      {!list.length && <p>No shifts yet. Check with your organizer.</p>}
      {/* A new revision resets the map selection to the assigned station. */}
      {list.map((a) => (
        <Destination
          key={a.id + a.revision}
          event={e}
          a={a}
          send={send}
          saving={saving}
        />
      ))}
    </div>
  );
}
