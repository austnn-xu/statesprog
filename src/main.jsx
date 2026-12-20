import React, { useState, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  MapPinned,
  Map,
  Users,
  ChartNoAxesCombined,
  ArrowRight,
  Layers,
  LogOut,
  Plus,
  KeyRound,
  HelpCircle,
} from "lucide-react";
import "@fontsource-variable/inter/index.css";
import "./styles/app.css";
import VenueEditor from "./components/VenueEditor.jsx";
import Operations from "./components/Operations.jsx";
import Volunteer from "./components/Volunteer.jsx";
import Schedule from "./components/Schedule.jsx";
import Reports from "./components/Reports.jsx";
function Brand() {
  return (
    <div className="brand">
      <Layers size={29} /> StationWise
    </div>
  );
}
function Login({ login }) {
  const [isVolunteer, setIsVolunteer] = useState(false);
  return (
    <main className="login">
      <section className="art">
        <Brand />
        <div>
          <h1>
            Plan shifts around
            <br />
            your venue.
          </h1>
          <p>
            Create a venue map, assign shifts and respond to volunteer requests.
          </p>
        </div>
        <img src="/plan.svg" alt="" />
      </section>
      <section className="entry">
        <form
          className="stack"
          onSubmit={(ev) => {
            ev.preventDefault();
            const f = ev.target.elements;
            login(
              (isVolunteer ? f.person.value.trim() + "." : "") +
                f.secret.value.trim(),
            );
          }}
        >
          <div>
            <h2>Sign in</h2>
            <p className="muted">Choose how you’re joining the event.</p>
          </div>
          <div className="switch">
            {["Organizer", "Volunteer"].map((x, i) => (
              <button
                type="button"
                key={x}
                aria-pressed={isVolunteer === (i === 1)}
                onClick={() => setIsVolunteer(i === 1)}
              >
                {x}
              </button>
            ))}
          </div>
          {isVolunteer && (
            <label>
              Volunteer ID
              <input name="person" autoComplete="username" required />
            </label>
          )}
          <label>
            Access key
            <input
              key={String(isVolunteer)}
              name="secret"
              type="password"
              autoComplete="current-password"
              required
              placeholder="Enter your private key"
            />
          </label>
          <button className="primary">
            Sign in <ArrowRight />
          </button>
          <small>
            <KeyRound size={15} />{" "}
            {isVolunteer
              ? "Ask your organizer for your ID and private key."
              : "Enter the private organizer key provided by your administrator."}
          </small>
        </form>
      </section>
    </main>
  );
}
const tabs = {
  Operations: MapPinned,
  Venue: Map,
  Schedule: Users,
  Reports: ChartNoAxesCombined,
};
function App() {
  const [token, setToken] = useState(sessionStorage.access || "");
  const [data, setData] = useState();
  const [eventId, selectEvent] = useState("");
  const [page, go] = useState("Operations");
  const [preview, setPreview] = useState("");
  const [error, setError] = useState("");
  const [offline, setOffline] = useState(false);
  const [pending, setPending] = useState();
  const [lastSync, setLastSync] = useState("");
  const requestSequence = useRef(0);
  const stateTag = useRef("");
  const writing = useRef(false);
  const polling = useRef(false);
  const finishPendingChange = useRef(null);
  const event =
    data?.events.find((e) => e.id === eventId) || data?.events.at(-1);
  const dirty = useRef(false);
  const [isWriting, setIsWriting] = useState(false);
  function canLeave() {
    return !dirty.current || window.confirm("Leave Venue and discard unsaved changes?");
  }
  function logout() {
    setIsWriting(false);
    requestSequence.current++;
    writing.current = false;
    polling.current = false;
    finishPendingChange.current?.(false);
    finishPendingChange.current = null;
    sessionStorage.removeItem("access");
    stateTag.current = "";
    setToken("");
    setData(null);
    selectEvent("");
    setPreview("");
    go("Operations");
    setPending(null);
    setOffline(false);
    setError("");
  }
  async function uploadMap(key, body) {
    const bytes = new TextEncoder().encode(body);
    const size = 1024 * 1024;
    const total = Math.ceil(bytes.length / size);
    const { requestId } = JSON.parse(body);
    for (let part = 0; part < total; part++) {
      const query = new URLSearchParams({ upload: requestId, part, total });
      const response = await fetch("/api?" + query, {
        method: "POST",
        headers: { Authorization: "Bearer " + key },
        body: bytes.slice(part * size, (part + 1) * size),
        signal: AbortSignal.timeout(10000),
      });
      if (!response.ok) return response;
    }
    return fetch("/api", {
      method: "POST",
      headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
      body: JSON.stringify({ type: "uploaded", requestId, total }),
      signal: AbortSignal.timeout(10000),
    });
  }
  async function load(key, body) {
    // Skip overlapping polls. A write can supersede an older poll.
    if (writing.current || (!body && polling.current)) return false;
    polling.current = !body;
    const seq = ++requestSequence.current;
    if (body) {
      writing.current = true;
      setIsWriting(true);
    }
    try {
      // Vercel limits buffered requests. Send large map drafts as retryable parts.
      const oversizedMap =
        import.meta.env.VITE_HOSTED === "true" &&
        body && body.length > 3 * 1024 * 1024;
      const res = oversizedMap ? await uploadMap(key, body) : await fetch("/api", {
        method: body ? "POST" : "GET",
        body,
        headers: {
          Authorization: "Bearer " + key,
          "Content-Type": "application/json",
          ...(!body && stateTag.current ? { "If-None-Match": stateTag.current } : {}),
        },
        signal: AbortSignal.timeout(10000),
      });
      // A matching version avoids downloading every reference photo on each poll.
      if (res.status === 304 && seq === requestSequence.current) {
        setLastSync(new Date().toLocaleTimeString());
        setOffline(false);
        return true;
      }
      const result = await res.json();
      if (seq !== requestSequence.current) return false;
      if (!res.ok) {
        if (res.status === 401) logout();
        if (res.status === 409) setOffline(true);
        setError(result.error);
        if (body) {
          setPending(null);
          finishPendingChange.current?.(false);
          finishPendingChange.current = null;
        }
        return false;
      }
      stateTag.current = res.headers.get("ETag") || "";
      sessionStorage.access = key;
      setToken(key);
      setData(result);
      setLastSync(new Date().toLocaleTimeString());
      setOffline(false);
      selectEvent((prev) => prev || result.events.at(-1)?.id || "");
      if (body) {
        setError("");
        setPending(null);
        finishPendingChange.current?.(true);
        finishPendingChange.current = null;
      }
      const command = body && JSON.parse(body);
      if (command?.type === "create") {
        selectEvent(command.requestId);
        go("Venue");
      }
      return true;
    } catch {
      if (seq === requestSequence.current) {
        setOffline(true);
        if (body) {
          setPending(body);
          // Keep the form handler so a successful retry can finish the original submission.
          if (!finishPendingChange.current)
            return new Promise((resolve) => {
              finishPendingChange.current = resolve;
            });
        }
      }
      return false;
    } finally {
      if (seq === requestSequence.current) {
        if (body) setIsWriting(false);
        writing.current = false;
        polling.current = false;
      }
    }
  }
  useEffect(() => {
    if (!token) return;
    if (!data) load(token);
    const timer = setInterval(() => load(token), 3000);
    return () => clearInterval(timer);
  }, [token, !!data]);
  function send(cmd) {
    if (pending) {
      setError("Retry the pending change first.");
      return Promise.resolve(false);
    }
    return load(
      token,
      JSON.stringify({
        eventId: event?.id,
        version: event?.version,
        ...cmd,
        requestId: crypto.randomUUID(),
      }),
    );
  }
  const admin = data?.actor === "admin";
  return (
    <>
      {(error || offline || pending) && (
        <div className="alert row" role="alert">
          {error ||
            (pending
              ? "Change unconfirmed. Retry to check the result."
              : "Unable to sync. Data may be stale.")}
          {token && (
            <button
              onClick={() => {
                setError("");
                load(token, pending);
              }}
            >
              {pending ? "Retry change" : "Refresh"}
            </button>
          )}
          {error && <button onClick={() => setError("")}>Dismiss</button>}
        </div>
      )}
      {!data ? (
        <Login login={(key) => load(key)} />
      ) : (
        <>
          <header>
            <div className="wrap row spread">
              <Brand />
              <div className="row">
                <small
                  className="sync-status"
                  data-offline={offline || !!pending}
                >
                  {pending
                    ? "Awaiting retry"
                    : offline
                      ? "Stale"
                      : "Synced " + lastSync}
                </small>
                <button onClick={() => canLeave() && logout()}>
                  <LogOut /> Sign out
                </button>
              </div>
            </div>
          </header>
          <main className="wrap stack">
            {admin && (
              <div className="event-bar row spread">
                <div className="row">
                  {!!event && (
                    <select
                      aria-label="Event"
                      className="event"
                      value={event.id}
                      onChange={(ev) => {
                        if (!canLeave()) return;
                        selectEvent(ev.target.value);
                        go("Operations");
                        setPreview("");
                      }}
                    >
                      {data.events.map((e) => (
                        <option value={e.id} key={e.id}>
                          {e.name}
                        </option>
                      ))}
                    </select>
                  )}
                  <button
                    onClick={() => {
                      if (!canLeave()) return;
                      go("New");
                      setPreview("");
                    }}
                  >
                    <Plus /> New event
                  </button>
                </div>
                <details>
                  <summary>
                    <HelpCircle size={16} /> Quick guide
                  </summary>
                  <p>
                    1. Create an event. Add stations in Venue, enter directions,
                    save and publish.
                  </p>
                  <p>
                    2. In Schedule, add UTC blocks and opportunities. Enroll and
                    assign volunteers. Share their ID and key separately.
                  </p>
                  <p>
                    3. Check Operations for shortages. Pick a destination to
                    move someone. Review outcomes in Reports.
                  </p>
                </details>
              </div>
            )}
            {!admin && (
              <p className="narrow event-heading">
                {event.name} · {event.venue}
              </p>
            )}
            {event && admin && (
              <nav>
                {Object.entries(tabs).map(([name, Icon]) => (
                  <button
                    key={name}
                    aria-pressed={page === name && !preview}
                    onClick={() => {
                      if (name !== page && !canLeave()) return;
                      go(name);
                      setPreview("");
                    }}
                  >
                    <Icon />
                    {name}
                  </button>
                ))}
              </nav>
            )}
            <div key={event?.id}>
              {!admin || preview ? (
                <>
                  {preview && (
                    <button onClick={() => setPreview("")}>
                      Close volunteer preview
                    </button>
                  )}
                  <Volunteer
                    saving={isWriting || !!pending}
                    actor={preview || data.actor}
                    event={event}
                    send={preview ? null : send}
                  />
                </>
              ) : !event || page === "New" ? (
                <form
                  className="panel stack narrow"
                  onSubmit={(ev) => {
                    ev.preventDefault();
                    send({
                      type: "create",
                      ...Object.fromEntries(new FormData(ev.target)),
                    });
                  }}
                >
                  <h2>Create an event</h2>
                  <p>
                    Start with a name and venue. Next, you’ll design your
                    station map.
                  </p>
                  <label>
                    Event name
                    <input required maxLength={80} name="name" />
                  </label>
                  <label>
                    Venue name
                    <input required maxLength={80} name="venue" />
                  </label>
                  <button className="primary">
                    Create event <ArrowRight />
                  </button>
                </form>
              ) : page === "Operations" ? (
                <Operations event={event} send={send} go={go} />
              ) : page === "Schedule" ? (
                <Schedule event={event} send={send} preview={setPreview} />
              ) : page === "Venue" ? (
                <VenueEditor dirty={dirty} event={event} send={send} />
              ) : (
                <Reports event={event} />
              )}
            </div>
          </main>
        </>
      )}
    </>
  );
}
createRoot(document.getElementById("root")).render(<App />);
