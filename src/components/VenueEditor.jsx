import React, { useState } from "react";
import { Plus, MapPin, Upload, Trash2, Eye, Pencil } from "lucide-react";
import MapView from "./MapView.jsx";
import "../styles/editor.css";

function newLocation(kind, zones) {
  const station = kind === "station";
  const w = station ? 210 : 40,
    h = station ? 126 : 40;
  const names = new Set(zones.map((z) => z.name));
  let i = 1;
  const label = station ? "Station " : "Landmark ";
  while (names.has(label + i)) i++;
  const zone = {
    id: crypto.randomUUID(),
    kind,
    name: label + i,
    x: 20,
    y: 20,
    w,
    h,
    directions: "",
    access: "",
    photo: "",
    alt: "",
  };
  for (let y = 30; y + h <= 600; y += 140) {
    for (let x = 35; x + w <= 1000; x += 235) {
      if (
        zones.every(
          (z) =>
            x + w <= z.x || y + h <= z.y || x >= z.x + z.w || y >= z.y + z.h,
        )
      )
        return { ...zone, x, y };
    }
  }
  return zone;
}

// Export the canvas so the saved photo contains resized pixels without the source metadata.
async function photograph(file) {
  if (
    file.size > 8 * 1024 * 1024 ||
    !["image/jpeg", "image/png", "image/webp"].includes(file.type)
  )
    throw new Error("Choose a JPEG, PNG or WebP up to 8 MB.");
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error("Could not open this image.");
  });
  const scale = Math.min(1, 960 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const data = canvas.toDataURL("image/jpeg", 0.78);
  if (data.length > 666666) throw new Error("Choose a smaller image.");
  return data;
}

export default function VenueEditor({ event, send }) {
  const [local, setLocal] = useState(null);
  const [selection, select] = useState(null);
  const [preview, setPreview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const saved = JSON.stringify(event.draft);
  const zones = local?.zones ?? event.draft;
  const conflict = local && local.original !== saved;
  const current = zones.find((z) => z.id === selection) ?? zones[0];
  const referenced = event.jobs.some((j) => j.zoneId === current?.id);
  const station = current?.kind === "station";
  const incomplete = zones.filter(
    (z) => z.kind === "station" && !z.directions.trim(),
  );
  const warnings = zones.filter((z) => !z.photo || !z.access.trim());
  const published = !local && JSON.stringify(event.zones) === saved;
  function edit(next) {
    setError("");
    setLocal({ original: local?.original ?? saved, zones: next });
  }
  function update(fields, id = current.id) {
    edit(zones.map((z) => (z.id === id ? { ...z, ...fields } : z)));
  }
  function add(kind) {
    if (zones.length >= 24)
      return setError("A venue supports up to 24 locations.");
    const z = newLocation(kind, zones);
    edit([...zones, z]);
    select(z.id);
    setPreview(false);
  }
  async function save() {
    setBusy(true);
    if (await send({ type: "draft", zones })) setLocal(null);
    setBusy(false);
  }
  async function publish() {
    if (
      !window.confirm(
        "Publish this map for volunteers? Changes to destination details may require fresh acknowledgments.",
      )
    )
      return;
    setBusy(true);
    if (await send({ type: "publish" })) setPreview(false);
    setBusy(false);
  }
  async function attach(file) {
    if (!file) return;
    setBusy(true);
    try {
      update({ photo: await photograph(file), alt: "" });
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="stack venue-editor">
      <div className="row">
        <div className="editor-title">
          <h2>{event.venue}</h2>
          <small className="muted">
            {local
              ? "Unsaved changes"
              : published && event.revision
                ? "Published map"
                : "Private draft"}{" "}
            · Version {event.revision}
          </small>
        </div>
        {!preview && (
          <>
            <button disabled={busy} onClick={() => add("station")}>
              <Plus size={16} /> Add station
            </button>
            <button disabled={busy} onClick={() => add("landmark")}>
              <MapPin size={16} /> Add landmark
            </button>
            <button disabled={!local || busy || conflict} onClick={save}>
              Save draft
            </button>
          </>
        )}
        <button
          className="primary"
          disabled={busy || !zones.length}
          onClick={() => setPreview(!preview)}
        >
          {preview ? (
            <>
              <Pencil size={16} /> Edit map
            </>
          ) : (
            <>
              <Eye size={16} /> Preview map
            </>
          )}
        </button>
      </div>
      {conflict && (
        <div role="alert">
          Another session changed this draft. Copy any changes you need before
          reloading.{" "}
          <button onClick={() => setLocal(null)}>
            Discard edits and reload
          </button>
        </div>
      )}
      {error && <div role="alert">{error}</div>}
      {preview && (
        <section className="panel stack">
          <h3>Publication review</h3>
          {!zones.some((z) => z.kind === "station") && (
            <strong>Add at least one station.</strong>
          )}
          {incomplete.length > 0 && (
            <strong>
              Directions required before publishing for{" "}
              {incomplete.map((z) => z.name).join(", ")}.
            </strong>
          )}
          {warnings.length > 0 && (
            <div>
              Consider adding missing photos or access notes for{" "}
              {warnings.map((z) => z.name).join(", ")}.
            </div>
          )}
          {local ? (
            <span>
              Return to editing and save your draft before publishing.
            </span>
          ) : published ? (
            <span>This map is already published.</span>
          ) : (
            <button
              className="primary"
              disabled={
                busy ||
                incomplete.length > 0 ||
                !zones.some((z) => z.kind === "station")
              }
              onClick={publish}
            >
              Publish map
            </button>
          )}
        </section>
      )}
      <div className="editor-grid">
        <section className="panel stack">
          <MapView
            zones={zones.filter(
              (z) =>
                [z.x, z.y, z.w, z.h].every(Number.isFinite) &&
                z.w > 0 &&
                z.h > 0,
            )}
            selected={current?.id}
            onSelect={select}
            onChange={preview || busy ? undefined : (z) => update(z, z.id)}
          />
          {!preview && (
            <small className="muted">
              Drag stations to move them, or use the position fields. Save your
              draft before leaving this page.
            </small>
          )}
          <div className="row" aria-label="Locations">
            {zones.map((z) => (
              <button
                key={z.id}
                aria-pressed={current === z}
                onClick={() => select(z.id)}
              >
                {z.name || "Unnamed location"}
              </button>
            ))}
          </div>
        </section>
        {!current ? (
          <section className="panel stack">
            <h3>Build your venue</h3>
            <p>
              Add a station for each volunteer team. Use landmarks to mark
              entrances, restrooms and other points of reference.
            </p>
          </section>
        ) : preview ? (
          <section className="panel stack">
            <h3>{current.name}</h3>
            {current.photo && <img src={current.photo} alt={current.alt} />}
            <strong>Directions</strong>
            {current.directions || "No directions provided"}
            <strong>Access notes</strong>
            {current.access || "No notes provided"}
          </section>
        ) : (
          <fieldset className="panel stack" disabled={busy} key={current.id}>
            <h3>{station ? "Station" : "Landmark"} details</h3>
            <label>
              Name
              <input
                value={current.name}
                maxLength={40}
                required
                onChange={(e) => update({ name: e.target.value })}
              />
            </label>
            <div className="editor-geometry">
              {Object.entries({
                x: "Left",
                y: "Top",
                ...(station ? { w: "Width", h: "Height" } : {}),
              }).map(([key, label]) => (
                <label key={key}>
                  {label}
                  <input
                    type="number"
                    min={key === "w" ? 110 : key === "h" ? 70 : 0}
                    max={
                      {
                        x: 1000 - current.w,
                        y: 600 - current.h,
                        w: 1000 - current.x,
                        h: 600 - current.y,
                      }[key]
                    }
                    value={current[key]}
                    onChange={(e) =>
                      update({
                        [key]:
                          e.target.value === "" ? "" : e.target.valueAsNumber,
                      })
                    }
                  />
                </label>
              ))}
            </div>
            <label>
              Directions {station && "(required to publish)"}
              <textarea
                rows={2}
                maxLength={500}
                placeholder="Which entrance should volunteers use?"
                value={current.directions}
                onChange={(e) => update({ directions: e.target.value })}
              />
            </label>
            <label>
              Access notes
              <textarea
                rows={2}
                maxLength={500}
                value={current.access}
                placeholder="Step-free access, stairs or restrictions"
                onChange={(e) => update({ access: e.target.value })}
              />
            </label>
            {current.photo ? (
              <>
                <img src={current.photo} alt={current.alt} />
                <label>
                  Photo description (required)
                  <input
                    value={current.alt}
                    required
                    maxLength={200}
                    onChange={(e) => update({ alt: e.target.value })}
                  />
                </label>
                <button onClick={() => update({ photo: "", alt: "" })}>
                  Remove photo
                </button>
              </>
            ) : (
              <label>
                <span className="row">
                  <Upload size={16} /> Reference photo
                </span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => {
                    attach(e.target.files[0]);
                    e.target.value = "";
                  }}
                />
              </label>
            )}
            {referenced ? (
              <small className="muted">
                This station has scheduled work and cannot be deleted.
              </small>
            ) : (
              <button
                className="editor-delete"
                onClick={() => {
                  if (
                    window.confirm(
                      "Remove " + current.name + " from this draft?",
                    )
                  )
                    edit(zones.filter((z) => z !== current));
                }}
              >
                <Trash2 size={16} /> Delete location
              </button>
            )}
          </fieldset>
        )}
      </div>
    </div>
  );
}
