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
import Editor from "./components/Editor.jsx";
import Operate from "./components/Operate.jsx";
import Volunteer from "./components/Volunteer.jsx";
import Plan from "./components/Plan.jsx";
import Reports from "./components/Reports.jsx";
function Brand() {
  return (
    <div className="brand">
      <Layers size={29} /> Stationwise
    </div>
  );
}
function Login({ login }) {
  const [vol, role] = useState(false);
  return (
    <main className="login">
      <section className="art">
        <Brand />
        <div>
          <h1>
            Every volunteer
            <br />
            in the right place.
          </h1>
          <p>
            Map your venue, coordinate shifts and respond to your team as the
            event unfolds.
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
              (vol ? f.person.value.trim() + "." : "") + f.secret.value.trim(),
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
                aria-pressed={vol === !!i}
                onClick={() => role(!!i)}
              >
                {x}
              </button>
            ))}
          </div>
          {vol && (
            <label>
              Volunteer ID
              <input name="person" autoComplete="username" required />
            </label>
          )}
          <label>
            Access key
            <input
              key={String(vol)}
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
            {vol
              ? "Ask your organizer for your ID and private key."
              : "Your organizer key appears in the terminal when the local server starts."}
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
  const [token, setToken] = useState(sessionStorage.access || ""),
    [data, set] = useState(),
    [id, choose] = useState(""),
    [page, go] = useState("Operations"),
    [preview, show] = useState(""),
    [error, warn] = useState(""),
    [offline, stale] = useState(false),
    [pending, retry] = useState(),
    [last, sync] = useState("");
  const serial = useRef(0),
    busy = useRef(false),
    reading = useRef(false),
    waiting = useRef(null);
  const event = data?.events.find((e) => e.id === id) || data?.events.at(-1);
  function logout() {
    serial.current++;
    busy.current = false;
    reading.current = false;
    waiting.current?.(false);
    waiting.current = null;
    sessionStorage.removeItem("access");
    setToken("");
    set(null);
    choose("");
    show("");
    go("Operations");
    retry(null);
    stale(false);
    warn("");
  }
  async function load(key, body) {
    if (busy.current || (!body && reading.current)) return false;
    reading.current = !body;
    const seq = ++serial.current;
    if (body) busy.current = true;
    try {
      const res = await fetch("/api", {
        method: body ? "POST" : "GET",
        body,
        headers: {
          Authorization: "Bearer " + key,
          "Content-Type": "application/json",
        },
        signal: AbortSignal.timeout(10000),
      });
      const result = await res.json();
      if (seq !== serial.current) return false;
      if (!res.ok) {
        if (res.status === 401) logout();
        if (res.status === 409) stale(true);
        warn(result.error);
        if (body) {
          retry(null);
          waiting.current?.(false);
          waiting.current = null;
        }
        return false;
      }
      sessionStorage.access = key;
      setToken(key);
      set(result);
      sync(new Date().toLocaleTimeString());
      stale(false);
      choose((prev) => prev || result.events.at(-1)?.id || "");
      if (body) {
        warn("");
        retry(null);
        waiting.current?.(true);
        waiting.current = null;
      }
      if (body && JSON.parse(body).type === "create") {
        choose(JSON.parse(body).requestId);
        go("Venue");
      }
      return true;
    } catch {
      if (seq === serial.current) {
        stale(true);
        if (body) {
          retry(body);
          // Keep the original form's completion handler attached to this exact request.
          if (!waiting.current)
            return new Promise((resolve) => {
              waiting.current = resolve;
            });
        }
      }
      return false;
    } finally {
      if (seq === serial.current) {
        busy.current = false;
        reading.current = false;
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
      warn("Retry the pending change first.");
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
                warn("");
                load(token, pending);
              }}
            >
              {pending ? "Retry change" : "Refresh"}
            </button>
          )}
          {error && <button onClick={() => warn("")}>Dismiss</button>}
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
                <small>{offline ? "Stale" : "Synced " + last}</small>
                <button onClick={logout}>
                  <LogOut /> Sign out
                </button>
              </div>
            </div>
          </header>
          <main className="wrap stack">
            {admin && (
              <div className="row spread">
                <div className="row">
                  {!!event && (
                    <select
                      aria-label="Event"
                      className="event"
                      value={event.id}
                      onChange={(ev) => {
                        choose(ev.target.value);
                        go("Operations");
                        show("");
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
                      go("New");
                      show("");
                    }}
                  >
                    <Plus /> New event
                  </button>
                </div>
                <details className="help">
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
              <h1 className="narrow">
                {event.name} · {event.venue}
              </h1>
            )}
            {event && admin && (
              <nav>
                {Object.entries(tabs).map(([name, Icon]) => (
                  <button
                    key={name}
                    aria-pressed={page === name && !preview}
                    onClick={() => {
                      go(name);
                      show("");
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
                    <button onClick={() => show("")}>
                      Close volunteer preview
                    </button>
                  )}
                  <Volunteer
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
                <Operate event={event} send={send} go={go} />
              ) : page === "Schedule" ? (
                <Plan event={event} send={send} preview={show} />
              ) : page === "Venue" ? (
                <Editor event={event} send={send} />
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
