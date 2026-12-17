import React, { useState } from "react";
import { Eye, Plus, UserPlus } from "lucide-react";
import { when, coverage } from "../lib/shared.js";

export default function Plan({ event, send, preview }) {
  const { people, blocks, jobs, zones, assignments } = event;
  const [blockId, setBlock] = useState("");
  const [jobId, setJob] = useState("");
  const selectedBlock = blockId || blocks[0]?.id;
  const selectedJob = jobs.find((j) => j.id === jobId) || jobs[0];
  const stations = zones.filter(
    (z) =>
      z.kind === "station" &&
      !jobs.some((j) => j.blockId === selectedBlock && j.zoneId === z.id),
  );
  const blockFor = (job) => blocks.find((b) => b.id === job.blockId);
  const jobName = (job) =>
    job.role + " · " + zones.find((z) => z.id === job.zoneId).name;
  const blockName = when;
  const jobFor = (a) => jobs.find((j) => j.id === a.jobId);
  const eligible = people.filter(
    (p) =>
      !assignments.some(
        (a) =>
          a.personId === p.id &&
          jobFor(a).blockId === selectedJob?.blockId &&
          !["unavailable", "canceled"].includes(a.status),
      ),
  );

  function submit(type) {
    return async (e) => {
      e.preventDefault();
      const form = e.currentTarget;
      const fields = Object.fromEntries(new FormData(form));
      if (type === "job") fields.required = Number(fields.required);
      if (await send({ type, ...fields })) form.reset();
    };
  }
  return (
    <div className="stack">
      <div className="columns">
        <section className="panel stack">
          <h2>Time blocks</h2>
          <p className="muted">
            Use UTC for all times. Blocks may touch but cannot overlap. For
            overnight shifts, choose the next day as the end date.
          </p>
          {blocks.map((b) => (
            <div key={b.id}>{blockName(b)}</div>
          ))}
          <form className="stack" onSubmit={submit("block")}>
            <label>
              Block name
              <input required name="name" maxLength={80} />
            </label>
            <label>
              Starts (UTC)
              <input type="datetime-local" required name="start" />
            </label>
            <label>
              Ends (UTC)
              <input type="datetime-local" required name="end" />
            </label>
            <button>
              <Plus size={16} />
              Add block
            </button>
          </form>
        </section>
        <section className="panel stack">
          <h2>Service opportunities</h2>
          {!blocks.length || !zones.some((z) => z.kind === "station") ? (
            <p>
              Publish a station and add a time block to create an opportunity.
            </p>
          ) : (
            <form className="stack" onSubmit={submit("job")}>
              <label>
                Time block
                <select
                  value={selectedBlock}
                  name="blockId"
                  onChange={(e) => setBlock(e.target.value)}
                >
                  {blocks.map((b) => (
                    <option key={b.id} value={b.id}>
                      {blockName(b)}
                    </option>
                  ))}
                </select>
              </label>
              {stations.length ? (
                <>
                  <label>
                    Station
                    <select name="zoneId" required>
                      {stations.map((z) => (
                        <option key={z.id} value={z.id}>
                          {z.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Role
                    <input required name="role" maxLength={80} />
                  </label>
                  <label>
                    Required volunteers
                    <input
                      name="required"
                      type="number"
                      required
                      min={1}
                      defaultValue={1}
                    />
                  </label>
                  <label>
                    Instructions
                    <textarea name="instructions" maxLength={500} />
                  </label>
                  <button>
                    <Plus size={16} />
                    Add opportunity
                  </button>
                </>
              ) : (
                <p>Every station has an opportunity for this block.</p>
              )}
            </form>
          )}
        </section>
      </div>
      <div className="columns">
        <section className="panel stack">
          <h2>Volunteer roster</h2>
          <form className="stack" onSubmit={submit("person")}>
            <label>
              Volunteer name
              <input required name="name" maxLength={80} />
            </label>
            <button>
              <UserPlus size={16} />
              Enroll volunteer
            </button>
          </form>
          {people.length > 0 && (
            <p className="muted">
              Give each volunteer their ID and private key through separate
              channels. Anyone with both can act as that volunteer.
            </p>
          )}
          {people.map((p) => (
            <div key={p.id}>
              <div className="row">
                <strong>{p.name}</strong>
                <button onClick={() => preview(p.id)}>
                  <Eye size={16} /> Preview
                </button>
              </div>
              <details>
                <summary>Access details</summary>
                <label>
                  Volunteer ID
                  <input
                    readOnly
                    value={p.id}
                    onFocus={(e) => e.target.select()}
                  />
                </label>
                <label>
                  Private key
                  <input
                    readOnly
                    value={p.key}
                    onFocus={(e) => e.target.select()}
                  />
                </label>
              </details>
            </div>
          ))}
        </section>
        <section className="panel stack">
          <h2>Assign a volunteer</h2>
          {!selectedJob ? (
            <p>Create an opportunity to begin.</p>
          ) : (
            <form className="stack" onSubmit={submit("assign")}>
              <label>
                Opportunity
                <select
                  name="jobId"
                  value={selectedJob.id}
                  onChange={(e) => setJob(e.target.value)}
                >
                  {jobs.map((j) => (
                    <option value={j.id} key={j.id}>
                      {jobName(j)} · {blockName(blockFor(j))}
                    </option>
                  ))}
                </select>
              </label>
              <p>
                {coverage(event, selectedJob).planned} assigned of{" "}
                {selectedJob.required} required
              </p>
              {eligible.length ? (
                <>
                  <label>
                    Volunteer
                    <select name="personId" required key={selectedJob.id}>
                      <option value="">Select volunteer</option>
                      {eligible.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button className="primary">Assign</button>
                </>
              ) : (
                <p>Enroll a volunteer without an assignment in this block.</p>
              )}
            </form>
          )}
        </section>
      </div>
      <section className="panel stack">
        <h2>Assignments</h2>
        {!assignments.length ? (
          <p>No assignments yet.</p>
        ) : (
          <div className="tableWrap">
            <table>
              <thead>
                <tr>
                  <th>Volunteer</th>
                  <th>Opportunity</th>
                  <th>Time block</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {assignments.map((a) => {
                  const job = jobFor(a);
                  const name = people.find((p) => p.id === a.personId).name;
                  return (
                    <tr key={a.id}>
                      <td>{name}</td>
                      <td>{jobName(job)}</td>
                      <td>{blockName(blockFor(job))}</td>
                      <td>{a.status}</td>
                      <td>
                        {!["unavailable", "canceled", "completed"].includes(
                          a.status,
                        ) && (
                          <button
                            onClick={() => {
                              if (
                                confirm(
                                  "Cancel " +
                                    name +
                                    "’s assignment at " +
                                    jobName(job) +
                                    "?",
                                )
                              )
                                send({ type: "cancel", assignmentId: a.id });
                            }}
                          >
                            Cancel
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
