"use client";

import { useEffect, useMemo, useState } from "react";

type HomeState = {
  me?: {
    email: string;
  };
  currentState?: Record<string, { title: string; body: string }>;
};

type EventItem = {
  eventType: string;
  payload: unknown;
};

type RunResponse = {
  runId: string;
  ritualType: string;
  runtimeToken: string;
  runtimeSessionId: string;
};

function formatEvent(event: EventItem) {
  if (event.eventType === "status" && event.payload && typeof event.payload === "object" && "label" in event.payload) {
    return String((event.payload as { label: string }).label);
  }
  if (event.eventType === "message_delta" && event.payload && typeof event.payload === "object" && "text" in event.payload) {
    return String((event.payload as { text: string }).text);
  }
  if (event.eventType === "proposal_updated") {
    return "Draft updated";
  }
  if (event.eventType === "review_ready") {
    return "Ready for review";
  }
  return event.eventType;
}

export function HomeApp() {
  const [homeState, setHomeState] = useState<HomeState | null>(null);
  const [capture, setCapture] = useState("");
  const [threadEvents, setThreadEvents] = useState<EventItem[]>([]);
  const [ritualStatus, setRitualStatus] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      const [meResponse, homeResponse] = await Promise.all([fetch("/api/me"), fetch("/api/home-state")]);
      const me = await meResponse.json();
      const home = await homeResponse.json();
      setHomeState({
        me,
        currentState: home.currentState,
      });
    }

    load().catch((error) => {
      console.error(error);
    });
  }, []);

  const todayBody = useMemo(
    () => homeState?.currentState?.["today.md"]?.body ?? "# Today\n\nNo plan yet.",
    [homeState],
  );

  async function startRitual(ritualType: "start" | "capture") {
    const userIntent =
      ritualType === "start"
        ? "Start my day from current reality."
        : capture.trim() || "Capture this note.";

    setThreadEvents([]);
    setRitualStatus("Starting ritual");

    const runResponse = await fetch("/api/ritual-runs", {
      method: "POST",
      headers: {
        "content-type": "application/json",
      },
      body: JSON.stringify({
        ritualType,
        userIntent,
      }),
    });

    const run = (await runResponse.json()) as RunResponse;

    const invokeResponse = await fetch("/api/runtime/invoke", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-session-id": run.runtimeSessionId,
      },
      body: JSON.stringify({
        runtimeToken: run.runtimeToken,
        runId: run.runId,
        message: userIntent,
      }),
    });

    if (!invokeResponse.body) {
      setRitualStatus("Runtime returned no stream");
      return;
    }

    const reader = invokeResponse.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const chunks = buffer.split("\n\n");
      buffer = chunks.pop() ?? "";

      for (const chunk of chunks) {
        const line = chunk
          .split("\n")
          .find((entry) => entry.startsWith("data: "));
        if (!line) continue;
        const parsed = JSON.parse(line.slice(6)) as EventItem;
        setThreadEvents((current) => [...current, parsed]);
        if (parsed.eventType === "result") {
          setRitualStatus("Awaiting review");
        }
      }
    }

    if (ritualType === "capture") {
      setCapture("");
    }
  }

  return (
    <>
      <div className="home-grid">
        <nav className="rail">
          <div className="rail-title">Worldly</div>
          <span className="rail-link active">Home</span>
          <span className="rail-link">Projects</span>
          <span className="rail-link">Inbox</span>
          <span className="rail-link">History</span>
          <span className="rail-link">Journal</span>
          <span className="rail-link">Prefs</span>
        </nav>

        <main className="center">
          <section className="hero">
            <h1>Start your day ▾</h1>
            <p>{homeState?.me ? `Signed in as ${homeState.me.email}` : "Loading your workspace..."}</p>
            <a className="ritual-link" href="#" onClick={(event) => { event.preventDefault(); void startRitual("start"); }}>
              Begin a grounded plan
            </a>
          </section>

          <div className="composer-dock">
            <div className="composer">
              <textarea
                value={capture}
                onChange={(event) => setCapture(event.target.value)}
                placeholder="Empty your mind here…"
              />
              <div className="composer-footer">
                <button className="button" type="button" onClick={() => void startRitual("capture")}>
                  Capture
                </button>
              </div>
            </div>
          </div>
        </main>

        <aside className="sidebar">
          <div>
            <h2>Today</h2>
          </div>
          <div className="today-card">
            <pre>{todayBody}</pre>
          </div>
        </aside>
      </div>

      <div style={{ marginTop: 24 }} className="thread-shell">
        <div className="rail" />
        <section className="thread">
          <div className="thread-header">
            <div>
              <h2>Ritual thread</h2>
            </div>
            {ritualStatus ? <span className="status-pill">{ritualStatus}</span> : null}
          </div>
          <div className="thread-body">
            {threadEvents.length === 0 ? (
              <div className="message agent">Start a ritual to stream progress here.</div>
            ) : (
              threadEvents.map((event, index) => (
                <div key={`${event.eventType}-${index}`} className="message agent">
                  {formatEvent(event)}
                </div>
              ))
            )}
          </div>
        </section>

        <aside className="sidebar">
          <div>
            <h2>Live events</h2>
          </div>
          <div className="event-list">
            {threadEvents.slice(-6).map((event, index) => (
              <div className="event-item" key={`${event.eventType}-${index}`}>
                {formatEvent(event)}
              </div>
            ))}
          </div>
        </aside>
      </div>
    </>
  );
}
