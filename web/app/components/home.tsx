"use client";

import { useEffect, useMemo, useState, useCallback } from "react";

// --- Types ---

type ArtifactData = {
  artifactId: string;
  slug: string;
  title: string;
  content: string | null;
  updatedAt: string;
};

type HomeStateResponse = {
  today: ArtifactData | null;
  inbox: ArtifactData | null;
  preferences: ArtifactData | null;
  activeRun: {
    id: string;
    ritualType: string;
    status: string;
    startedAt: string;
  } | null;
};

type ProjectData = {
  id: string;
  slug: string;
  name: string;
  status: string;
  createdAt: string;
  updatedAt: string;
  artifacts: Array<{ slug: string; title: string; content: string | null }>;
};

type CommitData = {
  id: string;
  commitType: string;
  summary: string | null;
  createdAt: string;
  touchedFiles: string[];
};

type JournalEntry = {
  id: string;
  slug: string;
  title: string;
  content: string | null;
  createdAt: string;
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

type RitualType = "start" | "stop" | "weekly" | "process" | "checkin" | "journal" | "capture";
type Surface = "home" | "projects" | "inbox" | "history" | "journal" | "preferences";

type DocBlock =
  | { type: "paragraph"; text: string }
  | { type: "heading"; text: string }
  | { type: "tasks"; items: Array<{ checked: boolean; text: string }> };

// --- Constants ---

const RITUAL_OPTIONS: Array<{
  type: Exclude<RitualType, "capture">;
  label: string;
  subtitle: string;
  intent: string;
}> = [
  {
    type: "start",
    label: "Start your day",
    subtitle: "Review what matters, then make a plan.",
    intent: "Start my day from current reality.",
  },
  {
    type: "checkin",
    label: "Check in",
    subtitle: "Adjust the day when reality shifts.",
    intent: "Help me check in and adjust today based on what changed.",
  },
  {
    type: "process",
    label: "Process inbox",
    subtitle: "Sort loose notes into the system.",
    intent: "Process my inbox and turn it into the right next state.",
  },
  {
    type: "stop",
    label: "Shut down",
    subtitle: "Review the day and close loops.",
    intent: "Shut down the day, review what happened, and record it.",
  },
  {
    type: "weekly",
    label: "Weekly review",
    subtitle: "Look for patterns and reset direction.",
    intent: "Run my weekly review from the current workspace.",
  },
  {
    type: "journal",
    label: "Journal",
    subtitle: "Reflect without forcing it into tasks.",
    intent: "Help me journal from what is true right now.",
  },
];

const STATUS_REWRITES: Record<string, string> = {
  "Hydrating accepted workspace": "Loading your workspace",
  "Running pi ritual engine": "Thinking",
};

const NAV_ITEMS: Array<{ id: Surface; label: string; icon: string }> = [
  { id: "home", label: "Home", icon: "⌂" },
  { id: "projects", label: "Projects", icon: "▣" },
  { id: "inbox", label: "Inbox", icon: "⊙" },
  { id: "history", label: "History", icon: "↺" },
  { id: "journal", label: "Journal", icon: "✦" },
  { id: "preferences", label: "Preferences", icon: "⋯" },
];

// --- Helpers ---

function formatEvent(event: EventItem): string | null {
  if (event.eventType === "status" && event.payload && typeof event.payload === "object" && "label" in event.payload) {
    const raw = String((event.payload as { label: string }).label);
    return STATUS_REWRITES[raw] ?? raw;
  }
  if (event.eventType === "message_delta" && event.payload && typeof event.payload === "object" && "text" in event.payload) {
    return String((event.payload as { text: string }).text);
  }
  if (event.eventType === "proposal_updated") return "Draft updated";
  if (event.eventType === "review_ready") return "Ready for review";
  return null;
}

function parseDocBlocks(body: string): DocBlock[] {
  const normalized = body.replace(/\r/g, "");
  const rawLines = normalized.split("\n");
  const lines = rawLines[0]?.startsWith("# ") ? rawLines.slice(1) : rawLines;
  const blocks: DocBlock[] = [];
  let pendingTasks: Array<{ checked: boolean; text: string }> = [];

  function flushTasks() {
    if (pendingTasks.length > 0) {
      blocks.push({ type: "tasks", items: pendingTasks });
      pendingTasks = [];
    }
  }

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) { flushTasks(); continue; }

    const taskMatch = line.match(/^-\s\[( |x|X)\]\s(.+)$/);
    if (taskMatch) {
      pendingTasks.push({ checked: taskMatch[1].toLowerCase() === "x", text: taskMatch[2] });
      continue;
    }

    flushTasks();
    if (line.startsWith("## ")) { blocks.push({ type: "heading", text: line.slice(3) }); continue; }
    blocks.push({ type: "paragraph", text: line });
  }

  flushTasks();
  return blocks;
}

function formatDate(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

// --- DocView component ---

function DocView({ blocks }: { blocks: DocBlock[] }) {
  return (
    <div className="doc-view">
      {blocks.map((block, index) => {
        if (block.type === "heading") {
          return <h3 className="doc-heading" key={`h-${index}`}>{block.text}</h3>;
        }
        if (block.type === "tasks") {
          return (
            <div className="doc-task-list" key={`t-${index}`}>
              {block.items.map((item, i) => (
                <div className="doc-task" key={`t-${index}-${i}`}>
                  <span className={`doc-task-box${item.checked ? " is-checked" : ""}`} />
                  <span>{item.text}</span>
                </div>
              ))}
            </div>
          );
        }
        return <p className="doc-paragraph" key={`p-${index}`}>{block.text}</p>;
      })}
    </div>
  );
}

// --- Surface components ---

function InboxSurface({ artifact }: { artifact: ArtifactData | null }) {
  const blocks = useMemo(
    () => parseDocBlocks(artifact?.content ?? ""),
    [artifact],
  );

  return (
    <>
      <section className="surface-doc">
        <h2 className="surface-title">Inbox</h2>
        {blocks.length > 0 ? <DocView blocks={blocks} /> : (
          <div className="surface-empty"><p>Your inbox is empty.</p></div>
        )}
      </section>
      <aside className="home-shell-context" />
    </>
  );
}

function PreferencesSurface({ artifact }: { artifact: ArtifactData | null }) {
  const blocks = useMemo(
    () => parseDocBlocks(artifact?.content ?? ""),
    [artifact],
  );

  return (
    <>
      <section className="surface-doc">
        <h2 className="surface-title">Preferences</h2>
        {blocks.length > 0 ? <DocView blocks={blocks} /> : (
          <div className="surface-empty"><p>No preferences set yet.</p></div>
        )}
      </section>
      <aside className="home-shell-context" />
    </>
  );
}

function ProjectsSurface() {
  const [projects, setProjects] = useState<ProjectData[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    fetch("/api/state/projects")
      .then((r) => r.json())
      .then((data) => {
        const list = data.projects ?? [];
        setProjects(list);
        if (list.length > 0) setSelectedId(list[0].id);
        setLoaded(true);
      })
      .catch(() => setLoaded(true));
  }, []);

  const selected = projects.find((p) => p.id === selectedId);
  const contextArtifact = selected?.artifacts.find((a) => a.slug.includes("context"));
  const nextStepsArtifact = selected?.artifacts.find((a) => a.slug.includes("next-steps"));
  const contextBlocks = useMemo(() => parseDocBlocks(contextArtifact?.content ?? ""), [contextArtifact]);
  const nextStepsBlocks = useMemo(() => parseDocBlocks(nextStepsArtifact?.content ?? ""), [nextStepsArtifact]);

  if (!loaded) return <section className="surface-doc" />;

  if (!selected) {
    return (
      <>
        <section className="surface-doc">
          <h2 className="surface-title">Projects</h2>
          <div className="surface-empty"><p>No projects yet.</p></div>
        </section>
        <aside className="home-shell-context" />
      </>
    );
  }

  return (
    <>
      <section className="surface-workspace">
        <div className="surface-top-row">
          <h2 className="surface-title">{selected.name}</h2>
        </div>
        {contextBlocks.length > 0 ? (
          <div className="surface-card">
            <div className="surface-card-label">Context</div>
            <DocView blocks={contextBlocks} />
          </div>
        ) : null}
        {nextStepsBlocks.length > 0 ? (
          <div className="surface-card">
            <div className="surface-card-label">Next steps</div>
            <DocView blocks={nextStepsBlocks} />
          </div>
        ) : null}
      </section>

      <aside className="home-shell-context">
        <h2 className="home-shell-sidebar-label">Projects</h2>
        <div className="surface-list-panel">
          {projects.map((project) => {
            const steps = project.artifacts.find((a) => a.slug.includes("next-steps"));
            const taskCount = steps?.content?.match(/^- \[/gm)?.length ?? 0;
            return (
              <div
                key={project.id}
                className={`surface-list-item${project.id === selectedId ? " is-active" : ""}`}
                onClick={() => setSelectedId(project.id)}
              >
                <strong>{project.name}</strong>
                <div className="meta">{taskCount} next steps · {project.status}</div>
              </div>
            );
          })}
        </div>
      </aside>
    </>
  );
}

function HistorySurface() {
  const [commits, setCommits] = useState<CommitData[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    fetch("/api/state/history")
      .then((r) => r.json())
      .then((data) => {
        const list = data.commits ?? [];
        setCommits(list);
        if (list.length > 0) setSelectedId(list[0].id);
        setLoaded(true);
      })
      .catch(() => setLoaded(true));
  }, []);

  const selected = commits.find((c) => c.id === selectedId);

  if (!loaded) return <section className="surface-doc" />;

  if (!selected) {
    return (
      <>
        <section className="surface-doc">
          <h2 className="surface-title">History</h2>
          <div className="surface-empty"><p>No history yet.</p></div>
        </section>
        <aside className="home-shell-context" />
      </>
    );
  }

  return (
    <>
      <section className="surface-workspace">
        <div className="surface-top-row">
          <h2 className="surface-title">{selected.commitType} · {formatDate(selected.createdAt)}</h2>
        </div>
        <div className="surface-card">
          <div className="surface-card-label">Summary</div>
          <p className="surface-card-text">{selected.summary ?? "No summary."}</p>
        </div>
        {selected.touchedFiles.length > 0 ? (
          <div className="surface-card">
            <div className="surface-card-label">Touched</div>
            {selected.touchedFiles.map((f) => (
              <p className="surface-card-text" key={f}>{f}</p>
            ))}
          </div>
        ) : null}
      </section>

      <aside className="home-shell-context">
        <h2 className="home-shell-sidebar-label">History</h2>
        <div className="surface-list-panel">
          {commits.map((commit) => (
            <div
              key={commit.id}
              className={`surface-list-item${commit.id === selectedId ? " is-active" : ""}`}
              onClick={() => setSelectedId(commit.id)}
            >
              <strong>{commit.commitType} · {formatDate(commit.createdAt)}</strong>
              <div className="meta">{commit.summary ?? ""}</div>
            </div>
          ))}
        </div>
      </aside>
    </>
  );
}

function JournalSurface() {
  const [entries, setEntries] = useState<JournalEntry[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    fetch("/api/state/journal")
      .then((r) => r.json())
      .then((data) => {
        const list = data.entries ?? [];
        setEntries(list);
        if (list.length > 0) setSelectedId(list[0].id);
        setLoaded(true);
      })
      .catch(() => setLoaded(true));
  }, []);

  const selected = entries.find((e) => e.id === selectedId);
  const blocks = useMemo(() => parseDocBlocks(selected?.content ?? ""), [selected]);

  if (!loaded) return <section className="surface-doc" />;

  if (!selected) {
    return (
      <>
        <section className="surface-doc">
          <h2 className="surface-title">Journal</h2>
          <div className="surface-empty"><p>No journal entries yet.</p></div>
        </section>
        <aside className="home-shell-context" />
      </>
    );
  }

  return (
    <>
      <section className="surface-workspace">
        <div className="surface-top-row">
          <h2 className="surface-title">{selected.title}</h2>
        </div>
        {blocks.length > 0 ? (
          <div className="surface-card">
            <DocView blocks={blocks} />
          </div>
        ) : null}
      </section>

      <aside className="home-shell-context">
        <h2 className="home-shell-sidebar-label">Journal</h2>
        <div className="surface-list-panel">
          {entries.map((entry) => (
            <div
              key={entry.id}
              className={`surface-list-item${entry.id === selectedId ? " is-active" : ""}`}
              onClick={() => setSelectedId(entry.id)}
            >
              <strong>{entry.title}</strong>
              <div className="meta">{formatDate(entry.createdAt)}</div>
            </div>
          ))}
        </div>
      </aside>
    </>
  );
}

// --- Main app ---

export function HomeApp() {
  const [homeState, setHomeState] = useState<HomeStateResponse | null>(null);
  const [capture, setCapture] = useState("");
  const [threadEvents, setThreadEvents] = useState<EventItem[]>([]);
  const [ritualStatus, setRitualStatus] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isRitualMenuOpen, setIsRitualMenuOpen] = useState(false);
  const [selectedRitual, setSelectedRitual] = useState<Exclude<RitualType, "capture">>("start");
  const [selectedSurface, setSelectedSurface] = useState<Surface>("home");

  useEffect(() => {
    async function load() {
      const [meResponse, homeResponse] = await Promise.all([fetch("/api/me"), fetch("/api/home-state")]);
      if (meResponse.status === 401 || homeResponse.status === 401) {
        window.location.href = "/api/auth/logout";
        return;
      }
      if (!meResponse.ok || !homeResponse.ok) {
        throw new Error("home_state_failed");
      }
      const home = (await homeResponse.json()) as HomeStateResponse;
      setHomeState(home);
      setLoadError(null);
    }

    load().catch((error) => {
      console.error(error);
      setLoadError("Couldn't load your workspace.");
    });
  }, []);

  const todayBlocks = useMemo(
    () => parseDocBlocks(homeState?.today?.content ?? "No plan yet."),
    [homeState],
  );

  const hasActiveThread = Boolean(ritualStatus) || threadEvents.length > 0;
  const selectedRitualMeta = RITUAL_OPTIONS.find((option) => option.type === selectedRitual) ?? RITUAL_OPTIONS[0];
  const isHomeSurface = selectedSurface === "home";

  const startRitual = useCallback(async (ritualType: RitualType) => {
    const userIntent =
      ritualType === "capture"
        ? capture.trim() || "Capture this note."
        : RITUAL_OPTIONS.find((option) => option.type === ritualType)?.intent ?? "Help me with this ritual.";

    setCapture("");
    setThreadEvents([]);
    setRitualStatus("Starting ritual");
    setIsRitualMenuOpen(false);

    const runResponse = await fetch("/api/ritual-runs", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ritualType, userIntent }),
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
        const line = chunk.split("\n").find((entry) => entry.startsWith("data: "));
        if (!line) continue;
        const parsed = JSON.parse(line.slice(6)) as EventItem;
        setThreadEvents((current) => [...current, parsed]);
        if (parsed.eventType === "result") {
          setRitualStatus("Awaiting review");
        }
      }
    }
  }, [capture]);

  // --- Render surface content ---

  function renderSurface() {
    switch (selectedSurface) {
      case "inbox":
        return <InboxSurface artifact={homeState?.inbox ?? null} />;
      case "preferences":
        return <PreferencesSurface artifact={homeState?.preferences ?? null} />;
      case "projects":
        return <ProjectsSurface />;
      case "history":
        return <HistorySurface />;
      case "journal":
        return <JournalSurface />;
      default:
        return null;
    }
  }

  return (
    <div className="app-shell">
      <nav className="home-shell-rail">
        <a className="home-shell-brand" href="/">Worldly</a>
        <div className="rail-group">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              className={`home-shell-link${selectedSurface === item.id ? " active" : ""}`}
              type="button"
              onClick={() => setSelectedSurface(item.id)}
              aria-pressed={selectedSurface === item.id}
            >
              <span className="home-shell-link-icon">{item.icon}</span>
              <span className="home-shell-link-label">{item.label}</span>
            </button>
          ))}
        </div>
      </nav>

      {isHomeSurface ? (
        <>
          <main className={`home-shell-main${hasActiveThread ? " is-thread-open" : ""}`}>
            <section className="home-shell-stage-layer" aria-hidden={hasActiveThread}>
              <section className="home-shell-stage">
                <div className="home-shell-invite">
                  <div className="home-shell-invite-picker">
                    <button
                      className="home-shell-invite-button"
                      type="button"
                      onClick={() => setIsRitualMenuOpen((current) => !current)}
                      aria-haspopup="menu"
                      aria-expanded={isRitualMenuOpen}
                    >
                      {selectedRitualMeta.label} ▾
                    </button>
                    {isRitualMenuOpen ? (
                      <div className="home-shell-ritual-menu" role="menu">
                        {RITUAL_OPTIONS.map((option) => (
                          <button
                            key={option.type}
                            className={`home-shell-ritual-option${option.type === selectedRitual ? " is-active" : ""}`}
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setSelectedRitual(option.type);
                              void startRitual(option.type);
                            }}
                          >
                            <span className="home-shell-ritual-option-label">{option.label}</span>
                            <span className="home-shell-ritual-option-subtitle">{option.subtitle}</span>
                          </button>
                        ))}
                      </div>
                    ) : null}
                  </div>
                  <div className="home-shell-invite-subtitle">{selectedRitualMeta.subtitle}</div>
                </div>
              </section>
            </section>

            <section className="home-shell-thread-layer" aria-hidden={!hasActiveThread}>
              <section className="home-shell-thread">
                <div className="home-shell-thread-body">
                  {threadEvents.length === 0 ? (
                    <div className="home-shell-thread-empty">
                      <p>Nothing is running yet.</p>
                      <span>Start your day or capture a thought to open the thread.</span>
                    </div>
                  ) : (
                    threadEvents.map((event, index) => {
                      const text = formatEvent(event);
                      if (!text) return null;
                      return (
                        <div key={`${event.eventType}-${index}`} className="message agent">
                          {text}
                        </div>
                      );
                    })
                  )}
                </div>
              </section>
            </section>

            <div className={`composer ${hasActiveThread ? "home-shell-composer" : "home-shell-dock"}`}>
              <textarea
                value={capture}
                onChange={(event) => setCapture(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && event.metaKey) {
                    event.preventDefault();
                    void startRitual("capture");
                  }
                }}
                placeholder="Empty your mind here…"
              />
              <div className="composer-footer">
                <button className="button" type="button" onClick={() => void startRitual("capture")}>
                  Capture
                </button>
              </div>
            </div>
          </main>

          <aside className="home-shell-context">
            <section className="sidebar home-shell-sidebar home-shell-sidebar-today">
              <div>
                <h2>Today</h2>
              </div>
              <div className="today-card">
                <DocView blocks={todayBlocks} />
              </div>
            </section>
          </aside>
        </>
      ) : (
        renderSurface()
      )}
    </div>
  );
}
