import React, { useState } from "react";
import { ArrowRightLeft, TriangleAlert, MapPinned } from "lucide-react";
import MapView from "./MapView.jsx";
import { coverage, when, stamp, active } from "../lib/shared.js";
export default function Operations({ event: e, send, go }) {
  const [blockId, block] = useState(""),
    [selected, select] = useState(""),
    [move, setMove] = useState(null),
    [query, search] = useState("");
  const b = e.blocks.find((x) => x.id === blockId) || e.blocks[0];
  const jobs = e.jobs.filter((j) => j.blockId === b?.id);
  const person = (id) => e.people.find((p) => p.id === id)?.name;
  const station = (id) => e.zones.find((z) => z.id === id)?.name;
  const stats = {};
  const issues = e.issues.filter((i) => i.status !== "resolved");
  for (const j of jobs) {
    const c = coverage(e, j);
    stats[j.zoneId] = {
      short: c.confirmed < c.required,
      label: c.confirmed + "/" + c.required + " confirmed",
    };
  }
  for (const i of issues) {
    const s = (stats[i.zoneId] ??= { label: "" });
    if (!s.label.includes("⚠")) s.label += " ⚠ Help";
  }
  const zone =
    e.zones.find((z) => z.id === selected) ||
    e.zones.find((z) => z.id === jobs[0]?.zoneId) ||
    e.zones[0];
  const job = jobs.find((j) => j.zoneId === zone?.id);
  function choose(id) {
    select(id);
    setMove(null);
  }
  const assigned = e.assignments.filter((a) => a.jobId === job?.id);
  const eligible = e.assignments.filter(
    (a) =>
      a.status === "assigned" &&
      jobs.some((j) => j.id === a.jobId && j.id !== job?.id),
  );
  const source = move && jobs.find((j) => j.id === move.jobId);
  const missing = jobs.reduce(
    (n, j) => n + Math.max(0, j.required - coverage(e, j).confirmed),
    0,
  );
  // These metrics share the selected time block with the map and station table.
  const awaiting = e.assignments.filter(
    (a) =>
      jobs.some((j) => a.jobId === j.id) &&
      !a.ackAt &&
      (active(a) || a.status === "blocked"),
  ).length;
  const confirmed = jobs.reduce((n, j) => n + coverage(e, j).confirmed, 0);
  const required = jobs.reduce((n, j) => n + j.required, 0);
  return (
    <div className="stack">
      <div className="row spread">
        <h2>Station coverage</h2>
        {b && (
          <select
            aria-label="Current time block"
            value={b.id}
            onChange={(ev) => {
              block(ev.target.value);
              choose("");
            }}
          >
            {e.blocks.map((x) => (
              <option value={x.id} key={x.id}>
                {when(x)}
              </option>
            ))}
          </select>
        )}
      </div>
      {!e.zones.length ? (
        <div className="panel stack">
          <MapPinned size={36} />
          <h2>Start with your venue</h2>
          <p>
            Add stations, mark entrances and publish a map before assigning
            volunteers.
          </p>
          <button className="primary" onClick={() => go("Venue")}>
            Design venue
          </button>
        </div>
      ) : (
        <>
          {!jobs.length && (
            <div className="panel row spread">
              No shifts scheduled for this block.
              <button onClick={() => go("Schedule")}>Plan shifts</button>
            </div>
          )}
          <div className="coverage-summary">
            <div className="metric">
              <span>Confirmed volunteers</span>
              <strong>
                {confirmed}<small> / {required} needed</small>
              </strong>
            </div>
            <div className="metric" data-attention={missing > 0}>
              <span>Confirmations needed</span>
              <strong>{missing}</strong>
            </div>
            <div className="metric">
              <span>Awaiting acknowledgment</span>
              <strong>{awaiting}</strong>
            </div>
            <div className="metric" data-attention={issues.length > 0}>
              <span>Open help requests (all blocks)</span>
              <strong>{issues.length}</strong>
            </div>
          </div>
          <div className="ops">
            <section className="panel stack">
              <div className="row spread">
                <h3>{e.venue}</h3>
                <span className="badge">Map v{e.revision}</span>
              </div>
              <MapView
                zones={e.zones}
                selected={zone?.id}
                onSelect={choose}
                stats={stats}
              />
              <div className="map-legend" aria-label="Map legend">
                <span>
                  <i className="legend-selected" /> Selected
                </span>
                <span>
                  <i className="legend-staffed" /> Station
                </span>
                <span>
                  <i className="legend-short" /> Needs confirmations
                </span>
                <span>
                  <i className="legend-landmark" /> Landmark
                </span>
              </div>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Location</th>
                      <th>Needed</th>
                      <th>Planned</th>
                      <th>Confirmed</th>
                      <th>Reported arrivals</th>
                    </tr>
                  </thead>
                  <tbody>
                    {e.zones.map((z) => {
                      const j = jobs.find((x) => x.zoneId === z.id),
                        c = j && coverage(e, j);
                      return (
                        <tr key={z.id}>
                          <td>
                            <button
                              aria-pressed={zone?.id === z.id}
                              onClick={() => choose(z.id)}
                            >
                              {z.name}
                              {issues.some((i) => i.zoneId === z.id) &&
                                " ⚠ Help"}
                            </button>
                          </td>
                          {c ? (
                            <>
                              <td>{c.required}</td>
                              <td>{c.planned}</td>
                              <td>
                                {c.confirmed}
                                {c.confirmed < c.required && (
                                  <span className="warning">
                                    {" "}
                                    · {c.required - c.confirmed} short
                                  </span>
                                )}
                              </td>
                              <td>{c.arrived}</td>
                            </>
                          ) : (
                            <td colSpan="4">No shift</td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <small>
                Active assignments only. Blocked, unavailable, canceled and
                completed shifts are excluded. Arrivals are self-reported.
              </small>
            </section>
            <div className="stack">
              <section className="panel stack station-detail">
                <div className="station-heading">
                  <small>Selected location</small>
                  <h2>{zone.name}</h2>
                </div>
                <p>{zone.directions}</p>
                {job && (
                  <>
                    <h3>{job.role}</h3>
                    {assigned.map((a) => (
                      <div className="line" key={a.id}>
                        <b>{person(a.personId)}</b> · {a.status}
                        {(active(a) || a.status === "blocked") &&
                          (a.ackAt ? " · Confirmed" : " · Pending")}
                      </div>
                    ))}
                    {!assigned.length && <p>No assignments yet.</p>}
                    <button onClick={() => go("Schedule")}>
                      Manage assignments
                    </button>
                    {!!eligible.length && (
                      <label>
                        <span>
                          <ArrowRightLeft size={16} /> Move to {zone.name}
                        </span>
                        <select
                          value={move?.id || ""}
                          onChange={(ev) => {
                            const a = eligible.find(
                              (x) => x.id === ev.target.value,
                            );
                            setMove(a ? { ...a, version: e.version } : null);
                          }}
                        >
                          <option value="">Select a volunteer</option>
                          {eligible.map((a) => (
                            <option key={a.id} value={a.id}>
                              {person(a.personId)} ·{" "}
                              {station(
                                jobs.find((j) => j.id === a.jobId).zoneId,
                              )}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}
                    {move &&
                      (move.version !== e.version ? (
                        <p role="alert">
                          The plan has changed.{" "}
                          <button onClick={() => setMove(null)}>
                            Reset preview
                          </button>
                        </p>
                      ) : (
                        <div className="stack notice">
                          {[source, job].map((j) => {
                            const c = coverage(e, j),
                              out = j === source;
                            return (
                              <div key={j.id}>
                                <b>
                                  {station(j.zoneId)} · {c.required} needed
                                </b>
                                <p>
                                  Planned {c.planned} →{" "}
                                  {c.planned + (out ? -1 : 1)}
                                  <br />
                                  Confirmed {c.confirmed} →{" "}
                                  {c.confirmed - (out && move.ackAt ? 1 : 0)}
                                </p>
                              </div>
                            );
                          })}
                          <small>
                            The volunteer must acknowledge the new assignment.
                          </small>
                          <button
                            className="primary"
                            onClick={async () => {
                              if (
                                await send({
                                  type: "move",
                                  assignmentId: move.id,
                                  revision: move.revision,
                                  jobId: job.id,
                                  version: move.version,
                                })
                              )
                                setMove(null);
                            }}
                          >
                            Confirm move
                          </button>
                        </div>
                      ))}
                  </>
                )}
              </section>
            </div>
          </div>
        </>
      )}
      <section className="panel stack">
        <div className="row spread">
          <h2>
            <TriangleAlert /> Help requests · {issues.length} open
          </h2>
          <input
            type="search"
            aria-label="Search all requests"
            placeholder="Search requests"
            value={query}
            onChange={(ev) => search(ev.target.value)}
          />
        </div>
        {!e.issues.length && <p>No help requests yet.</p>}
        {e.issues
          .toReversed()
          .filter((i) =>
            [
              station(i.zoneId),
              person(i.personId),
              i.category,
              i.note,
              i.status,
            ]
              .join(" ")
              .toLowerCase()
              .includes(query.toLowerCase()),
          )
          .map((i) => (
            <div className="line row spread" key={i.id}>
              <div>
                <b>
                  {station(i.zoneId)} · {i.category}
                </b>
                <p>{i.note}</p>
                <small>
                  {person(i.personId)} · {stamp(i.createdAt)} · {i.status}
                </small>
              </div>
              {i.status !== "resolved" && (
                <button
                  onClick={() =>
                    send({
                      type: "resolve",
                      issueId: i.id,
                      status: i.status === "new" ? "acknowledged" : "resolved",
                    })
                  }
                >
                  {i.status === "new" ? "Acknowledge request" : "Resolve"}
                </button>
              )}
            </div>
          ))}
      </section>
    </div>
  );
}
