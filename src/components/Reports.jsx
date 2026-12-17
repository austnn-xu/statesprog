import React, { useState } from "react";
import { stamp, when } from "../lib/shared.js";

function minutes(block) {
  return (Date.parse(block.end + "Z") - Date.parse(block.start + "Z")) / 60000;
}

export default function Reports({ event }) {
  const { people, blocks, jobs, zones, assignments, issues } = event;
  const [filters, setFilters] = useState({});
  function filter(label, key, options) {
    return (
      <label>
        {label}
        <select
          value={filters[key] || ""}
          onChange={(e) => setFilters({ ...filters, [key]: e.target.value })}
        >
          <option value="">All</option>
          {options.map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      </label>
    );
  }
  const options = (list) => [...new Set(list)].map((value) => [value, value]);
  const matches = (key, value) => !filters[key] || filters[key] === value;
  const jobFor = (row) => jobs.find((j) => j.id === row.jobId);
  const blockFor = (row) => blocks.find((b) => b.id === jobFor(row).blockId);
  const station = (row) => zones.find((z) => z.id === jobFor(row).zoneId).name;
  const volunteer = (row) => people.find((p) => p.id === row.personId).name;
  const included = (row) =>
    matches("person", row.personId) &&
    matches("block", jobFor(row).blockId) &&
    matches("station", jobFor(row).zoneId) &&
    matches("role", jobFor(row).role);
  const shifts = assignments.filter(
    (a) => included(a) && matches("assignment", a.status),
  );
  const reports = issues.filter(
    (i) => included(i) && matches("issue", i.status),
  );
  const scheduled = shifts.filter(
    (a) => !["unavailable", "canceled"].includes(a.status),
  );
  return (
    <div className="stack">
      <section className="panel stack">
        <h2>Report filters</h2>
        <div className="columns">
          {filter(
            "Time block",
            "block",
            blocks.map((b) => [b.id, when(b)]),
          )}
          {filter(
            "Station",
            "station",
            zones
              .filter((z) => z.kind === "station")
              .map((z) => [z.id, z.name]),
          )}
          {filter("Role", "role", options(jobs.map((j) => j.role)))}
          {filter(
            "Volunteer",
            "person",
            people.map((p) => [p.id, p.name]),
          )}
          {filter(
            "Assignment status",
            "assignment",
            options([
              "assigned",
              "arrived",
              "working",
              "blocked",
              "completed",
              "unavailable",
              "canceled",
            ]),
          )}
          {filter(
            "Issue status",
            "issue",
            options(["new", "acknowledged", "resolved"]),
          )}
        </div>
        <div className="row">
          <button onClick={() => setFilters({})}>Clear filters</button>
          <span className="muted">
            Each status filter applies only to its own table.
          </span>
        </div>
      </section>
      <section className="panel stack">
        <h2>Participation</h2>
        <strong>
          {shifts.length} assignments ·{" "}
          {scheduled.reduce((sum, a) => sum + minutes(blockFor(a)), 0)}{" "}
          scheduled minutes · {shifts.filter((a) => a.arrivedAt).length}{" "}
          reported arrivals
        </strong>
        <p className="muted">
          Scheduled time counts full blocks except canceled and unavailable
          assignments. Arrival is self-reported for the assignment. Neither
          measure verifies service hours. A dash means no record.
        </p>
        {!shifts.length ? (
          <p>No matching assignments.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Volunteer</th>
                  <th>Station</th>
                  <th>Role</th>
                  <th>Time block</th>
                  <th>Block minutes</th>
                  <th>Status</th>
                  <th>Acknowledged</th>
                  <th>Reported arrival</th>
                </tr>
              </thead>
              <tbody>
                {shifts.map((a) => (
                  <tr key={a.id}>
                    <td>{volunteer(a)}</td>
                    <td>{station(a)}</td>
                    <td>{jobFor(a).role}</td>
                    <td>{when(blockFor(a))}</td>
                    <td>{minutes(blockFor(a))}</td>
                    <td>
                      {a.status}
                      <details>
                        <summary>History</summary>
                        {a.history.map((h, i) => (
                          <p key={i}>
                            {stamp(h.at)} · {h.description}
                          </p>
                        ))}
                      </details>
                    </td>
                    <td>{stamp(a.ackAt)}</td>
                    <td>{stamp(a.arrivedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <section className="panel stack">
        <h2>Issue outcomes</h2>
        <strong>
          {reports.filter((i) => i.status === "resolved").length} resolved of{" "}
          {reports.length} issues
        </strong>
        <p className="muted">
          Issues stay linked to the original station and role after a
          reassignment.
        </p>
        {!reports.length ? (
          <p>No matching issues.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Volunteer</th>
                  <th>Station</th>
                  <th>Role</th>
                  <th>Category</th>
                  <th>Note</th>
                  <th>Status</th>
                  <th>Reported</th>
                  <th>Updated</th>
                </tr>
              </thead>
              <tbody>
                {reports.map((i) => (
                  <tr key={i.id}>
                    <td>{volunteer(i)}</td>
                    <td>{station(i)}</td>
                    <td>{jobFor(i).role}</td>
                    <td>{i.category}</td>
                    <td>{i.note || "—"}</td>
                    <td>{i.status}</td>
                    <td>{stamp(i.createdAt)}</td>
                    <td>{stamp(i.updatedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
