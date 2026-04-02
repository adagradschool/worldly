import React, { useEffect, useState } from "react";
import { api } from "./api.js";
import { supabase, supabaseEnabled } from "./supabase.js";

const navItems = [
  { id: "capture", label: "Add" },
  { id: "today", label: "Today" },
  { id: "review", label: "Check" },
  { id: "history", label: "Past" },
];

const emptyReview = {
  ritual: "Nothing to check yet",
  title: "Nothing staged yet.",
  summary: [],
  rationale: [],
  artifacts: [],
  diff: [],
};

function getLocalMode() {
  if (typeof window === "undefined") {
    return false;
  }

  return new URLSearchParams(window.location.search).get("local") === "1";
}

export default function App() {
  const [auth, setAuth] = useState(() => {
    if (!supabaseEnabled && getLocalMode()) {
      return "ready";
    }

    return supabaseEnabled ? "loading_auth" : "signed_out";
  });
  const [route, setRoute] = useState("capture");
  const [reviewMode, setReviewMode] = useState("summary");
  const [captureText, setCaptureText] = useState("");
  const [toast, setToast] = useState("");
  const [authEmail, setAuthEmail] = useState("");
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState("");
  const [sessionEmail, setSessionEmail] = useState("");
  const [account, setAccount] = useState({ dateLabel: "Thursday, April 2" });
  const [runtime, setRuntime] = useState({ connected: false });
  const [current, setCurrent] = useState(null);
  const [review, setReview] = useState(emptyReview);
  const [history, setHistory] = useState([]);
  const [busy, setBusy] = useState(false);
  const needsAppData = auth === "ready";

  useEffect(() => {
    if (!supabaseEnabled || !supabase) {
      return undefined;
    }

    let active = true;

    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      const session = data.session;
      if (session) {
        setSessionEmail(session.user.email ?? "");
        setAuth("ready");
      } else {
        setAuth("signed_out");
      }
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session) {
        setSessionEmail(session.user.email ?? "");
        setAuth("ready");
      } else {
        setSessionEmail("");
        setAuth("signed_out");
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!needsAppData) {
      return undefined;
    }

    let cancelled = false;

    async function load() {
      const data = await api.getDashboard();
      if (cancelled) return;
      setAccount(data.account);
      setRuntime(data.runtime || { connected: false });
      setCurrent(data.current);
      setReview(data.stagedChange || emptyReview);
      setHistory(data.history);
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [needsAppData]);

  useEffect(() => {
    if (!toast) return undefined;
    const timeout = window.setTimeout(() => setToast(""), 1800);
    return () => window.clearTimeout(timeout);
  }, [toast]);

  async function stage(mode) {
    setBusy(true);
    const staged = await api.stageCapture(captureText, mode);
    setReview(staged);
    setRoute("review");
    setBusy(false);
    setToast(mode === "plan" ? "Made a draft for Today." : "Saved a draft note.");
  }

  async function commit() {
    setBusy(true);
    await api.commitStagedChange();
    const data = await api.getDashboard();
    setCurrent(data.current);
    setReview(data.stagedChange || emptyReview);
    setHistory(data.history);
    setRoute("today");
    setBusy(false);
    setToast("Changes saved.");
  }

  async function discard() {
    setBusy(true);
    await api.discardStagedChange();
    setReview(emptyReview);
    setBusy(false);
    setToast("Draft thrown away.");
  }

  async function sendEmailLink() {
    if (!supabase) return;
    setAuthBusy(true);
    setAuthError("");

    const { error } = await supabase.auth.signInWithOtp({
      email: authEmail,
      options: {
        emailRedirectTo: window.location.origin,
      },
    });

    setAuthBusy(false);
    if (error) {
      setAuthError(error.message);
      return;
    }

    setToast("Check your email for the sign-in link.");
  }

  async function signOut() {
    if (supabase) {
      await supabase.auth.signOut();
    }
    setCurrent(null);
    setReview(emptyReview);
    setHistory([]);
    setRuntime({ connected: false });
    setAuth("signed_out");
    setToast("Signed out.");
  }

  if (auth === "loading_auth") {
    return <div className="loading-shell">Loading…</div>;
  }

  if (auth === "signed_out") {
    return (
      <>
        <section className="auth-shell is-active">
          <div className="auth-card auth-landing">
            <div className="brand auth-brand">
              <span className="brand-dot" />
              <div>
                <div className="brand-name">Worldly</div>
                <div className="brand-subtitle">Helps you sort your day</div>
              </div>
            </div>

            <div className="auth-copy">
              <h1>Stay close to what is real.</h1>
              <p>
                Write things down, make a simple plan, and keep your day from
                getting too big.
              </p>
            </div>

            <div className="auth-panel">
              <h2>Sign in</h2>
              <p className="microcopy">
                Your account keeps your notes and lists together.
              </p>
              {supabaseEnabled ? (
                <>
                  <div className="auth-fields">
                    <label className="field">
                      <span>Email</span>
                      <input
                        type="email"
                        value={authEmail}
                        onChange={(event) => setAuthEmail(event.target.value)}
                        placeholder="you@example.com"
                      />
                    </label>
                  </div>
                  {authError ? <p className="form-error">{authError}</p> : null}
                  <div className="auth-actions">
                    <button className="button auth-button" disabled={authBusy} onClick={sendEmailLink}>
                      Email me a link
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <p className="microcopy">
                    Supabase is not set up yet. Add `VITE_SUPABASE_URL` and
                    `VITE_SUPABASE_ANON_KEY` to turn on real login.
                  </p>
                </>
              )}
            </div>
          </div>
        </section>
        <div className={`toast${toast ? " is-visible" : ""}`}>{toast}</div>
      </>
    );
  }

  return (
    <>
      {!current ? <div className="loading-shell">Loading…</div> : null}

      <div className="app-shell" style={{ display: auth === "ready" ? "block" : "none" }}>
        <header className="topbar">
          <div className="brand">
            <span className="brand-dot" />
            <div>
              <div className="brand-name">Worldly</div>
              <div className="brand-subtitle">Helps you sort your day</div>
            </div>
          </div>

          <nav className="topnav" aria-label="Primary">
            {navItems.map((item) => (
              <button
                key={item.id}
                className={`nav-link${route === item.id ? " is-active" : ""}`}
                onClick={() => setRoute(item.id)}
              >
                {item.label}
              </button>
            ))}
          </nav>

          <div className="topbar-meta">
            {runtime.connected ? <span className="meta-pill">Runtime on</span> : null}
            <span className="meta-pill">{account.dateLabel}</span>
            <button
              className="meta-pill meta-pill-button"
              onClick={signOut}
            >
              Sign out
            </button>
          </div>
        </header>

        <main className="main">
          {route === "capture" && (
            <section className="screen screen-capture">
              <div className="capture-card">
                <div className="screen-header">
                  <div>
                    <h1>What’s going on?</h1>
                    <p>
                      Write what is on your mind. It can be a task, a worry, a note,
                      or “help me make a plan.”
                    </p>
                  </div>
                  <div className="screen-meta">Start here</div>
                </div>

                <label className="input-shell" htmlFor="capture-input">
                  <textarea
                    id="capture-input"
                    placeholder="Finish the review feature today. I’m probably too tired for big plans tonight."
                    value={captureText}
                    onChange={(event) => setCaptureText(event.target.value)}
                  />
                </label>

                <div className="token-row" aria-label="Hints">
                  <span className="hint-token">task</span>
                  <span className="hint-token">feeling</span>
                  <span className="hint-token">limit</span>
                  <span className="hint-token">help me plan</span>
                </div>

                <div className="capture-actions">
                  <div className="action-row">
                    <button
                      className="button button-secondary"
                      disabled={busy}
                      onClick={() => stage("capture")}
                    >
                      Just save it
                    </button>
                    <button className="button" disabled={busy} onClick={() => stage("plan")}>
                      Plan today
                    </button>
                  </div>
                </div>
              </div>
            </section>
          )}

          {route === "today" && (
            <section className="screen screen-today">
              <div className="screen-header screen-header-tight">
                <div>
                  <h2>Today</h2>
                  <p>Your list for today.</p>
                </div>
                <div className="pill-row">
                  <span className="meta-pill">Used your notes</span>
                  <span className="meta-pill">Kept it realistic</span>
                </div>
              </div>

              <div className="today-layout">
                <aside className="context-column">
                  <div className="panel">
                    <h3>What we looked at</h3>
                    <ul>
                      {current.context.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  </div>
                  <div className="panel">
                    <h3>How you might feel later</h3>
                    <p>{current.energySummary}</p>
                  </div>
                  <div className="panel">
                    <h3>Watch out</h3>
                    <p>{current.biasSummary}</p>
                  </div>
                </aside>

                <div className="today-column">
                  <div className="panel panel-accent">
                    <h3>{current.title}</h3>
                    <p>{current.summary}</p>
                    <span className="status-pill">{current.status}</span>
                  </div>

                  <div className="panel panel-strong">
                    <h3>Today</h3>
                    <div className="checklist">
                      {current.checklist.length > 0 ? current.checklist.map((item) => (
                        <div className="check-item" key={`${item.text}-${item.tag}`}>
                          <div className="check-head">
                            <span className="check-bullet" />
                            <div className="check-text">{item.text}</div>
                          </div>
                          <span className={`tag ${item.tagClass}`.trim()}>{item.tag}</span>
                        </div>
                      )) : <p className="microcopy">Nothing here yet.</p>}
                    </div>
                  </div>

                  <div className="panel">
                    <h3>Why</h3>
                    {current.why.length > 0 ? <ul>
                      {current.why.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul> : <p className="microcopy">A reason will show up here after you make a plan.</p>}
                  </div>
                </div>
              </div>
            </section>
          )}

          {route === "review" && (
            <section className="screen screen-review">
              <div className="screen-header screen-header-tight">
                <div>
                  <h2>Check</h2>
                  <p>Look this over before you save it.</p>
                </div>
                <div className="pill-row">
                  <button
                    className={`meta-pill meta-pill-button${reviewMode === "summary" ? " is-active" : ""}`}
                    onClick={() => setReviewMode("summary")}
                  >
                    Simple view
                  </button>
                  <button
                    className={`meta-pill meta-pill-button${reviewMode === "diff" ? " is-active" : ""}`}
                    onClick={() => setReviewMode("diff")}
                  >
                    Exact changes
                  </button>
                </div>
              </div>

              <div className="review-layout">
                <aside className="context-column">
                  <div className="panel">
                    <h3>You were</h3>
                    <p>{review.ritual}</p>
                  </div>
                  <div className="panel">
                    <h3>This will change</h3>
                    {review.artifacts.length > 0 ? <ul>
                      {review.artifacts.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul> : <p className="microcopy">Nothing is waiting right now.</p>}
                  </div>
                </aside>

                <div className="review-column">
                  <div className="panel panel-accent">
                    <h3>{review.title}</h3>
                    {review.summary.length > 0 ? <ul>
                      {review.summary.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul> : <p className="microcopy">Write a note or start a plan to make changes.</p>}
                  </div>

                  {reviewMode === "summary" && (
                    <div className="panel">
                      <h3>Why this is okay</h3>
                      {review.rationale.length > 0 ? <ul>
                        {review.rationale.map((item) => (
                          <li key={item}>{item}</li>
                        ))}
                      </ul> : <p className="microcopy">There is nothing to explain yet.</p>}
                    </div>
                  )}

                  {reviewMode === "diff" && (
                    <div className="panel">
                      <h3>Exact changes</h3>
                      <p className="microcopy">
                        Use this if you want to see every line. Most of the time you do
                        not need it.
                      </p>
                      <div className="diff-table">
                        {review.diff.length > 0 ? review.diff.map((item, index) => (
                          <div className="diff-row" key={`${item.key}-${item.value}-${index}`}>
                            <div className="diff-key">{item.key}</div>
                            <div className={`diff-val ${item.kind}`}>{item.value}</div>
                          </div>
                        )) : <p className="microcopy">No exact changes yet.</p>}
                      </div>
                    </div>
                  )}

                  <div className="panel">
                    <h3>Pick one</h3>
                    <p className="microcopy">
                      You do not need to write all of this yourself. Just look it over and
                      pick what to do next.
                    </p>
                    <div className="action-row">
                      <button className="button" disabled={busy} onClick={commit}>
                        Save changes
                      </button>
                      <button className="button button-secondary" disabled={busy} onClick={discard}>
                        Throw away
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </section>
          )}

          {route === "history" && (
            <section className="screen screen-history">
              <div className="screen-header screen-header-tight">
                <div>
                  <h2>Past</h2>
                  <p>Look back if you want to remember what happened.</p>
                </div>
              </div>
              <div className="history-list">
                {history.length > 0 ? history.map((item) => (
                  <div className="panel history-item" key={`${item.title}-${item.meta}`}>
                    <div className="history-title">{item.title}</div>
                    <div className="history-meta">{item.meta}</div>
                    <div className="microcopy">{item.summary}</div>
                  </div>
                )) : <div className="panel history-item">
                  <div className="history-title">Nothing yet</div>
                  <div className="microcopy">When you save changes, they will show up here.</div>
                </div>}
              </div>
            </section>
          )}
        </main>
      </div>

      <div className={`toast${toast ? " is-visible" : ""}`}>{toast}</div>
    </>
  );
}
