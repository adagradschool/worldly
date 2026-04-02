const initialData = {
  account: {
    dateLabel: "Thursday, April 2",
  },
  current: {
    context: [
      "4 things in your inbox",
      "3 work items still open",
      "1 good slot after work",
    ],
    energySummary:
      "Your notes say late-night plans usually fall apart after long work days.",
    biasSummary:
      "You often add extra work after a win.",
    title: "Today is set.",
    summary:
      "You have two real work items today. One home task can happen if you still have energy. Big extra plans are off the list tonight.",
    status: "Kept the plan honest",
    why: [
      "This matches how your energy has really been going.",
      "It keeps the most important work moving.",
      "It cuts the part you were least likely to do.",
    ],
    checklist: [
      { text: "Finish the review feature today.", tag: "Main", tagClass: "" },
      { text: "Write a short note for tomorrow before you stop.", tag: "For later", tagClass: "" },
      { text: "Call the bank only if work ends before 7pm.", tag: "If you can", tagClass: "optional" },
      { text: "No side-project work tonight.", tag: "Not today", tagClass: "not-today" },
    ],
  },
  stagedChange: {
    ritual: "End of work check",
    title: "Three changes are ready to save.",
    summary: [
      "Marked your main work item as done in Today.",
      "Updated the next small step for the project.",
      "Added a short note about trying to do too much after a win.",
    ],
    rationale: [
      "Now your list matches what really happened.",
      "Tomorrow will be easier to start.",
      "The note helps you notice a pattern without changing the whole plan.",
    ],
    artifacts: ["today", "project next step", "journal"],
    diff: [
      { key: "today", value: "+ Review feature shipped to review", kind: "plus" },
      { key: "next-step", value: "- Design notification layer", kind: "minus" },
      { key: "next-step", value: "+ Triage feedback and clarify daemon ownership boundary", kind: "plus" },
      { key: "journal", value: "+ Good momentum, but tendency to broaden scope after a visible win", kind: "plus" },
    ],
  },
  history: [
    {
      title: "Made today's plan",
      meta: "Today · saved",
      summary: "Set two real work items, one maybe item, and one clear not-today line.",
    },
    {
      title: "End of day check",
      meta: "Yesterday · saved",
      summary: "Wrote down low energy, dropped extra evening work, and kept one home task in the inbox.",
    },
    {
      title: "End of work check",
      meta: "Yesterday · saved",
      summary: "Wrote what got done, what comes next, and a note about trying to do too much after a win.",
    },
  ],
};

const state = {
  auth: "signed_out",
  route: "capture",
  reviewMode: "summary",
  data: structuredClone(initialData),
  workingDraft: null,
  providerConnected: false,
};

const fakeBackend = {
  async getDashboard() {
    return delay(structuredClone(state.data), 140);
  },
  async stageCapture(text, mode) {
    const cleaned = text.trim();
    const base = cleaned || "Saved one quick note.";
    const ritual = mode === "capture" ? "Quick note" : "Plan today";
    const summary =
      mode === "capture"
        ? [
            "Added your note to the inbox.",
            "Added your feeling note to the journal.",
          ]
        : [
            "Updated Today from what you just wrote.",
            "Kept one item as a maybe instead of pretending it must happen.",
            "Saved your note about tonight so the plan does not get too big.",
          ];

    const rationale =
      mode === "capture"
        ? [
            "You got the note down fast.",
            "You did not have to make a full plan right away.",
          ]
        : [
            "The plan now matches your real energy better.",
            "The maybe item stays small instead of turning into pressure.",
            "We sorted things after you talked, not before.",
          ];

    const diff =
      mode === "capture"
        ? [
            { key: "inbox", value: `+ ${truncate(base, 58)}`, kind: "plus" },
            { key: "journal", value: "+ Wrote down how tonight may feel", kind: "plus" },
          ]
        : [
            { key: "today", value: `+ ${truncate(extractFirstSentence(base), 56)}`, kind: "plus" },
            { key: "today", value: "+ Keep one home task as a maybe", kind: "plus" },
            { key: "journal", value: "+ Wrote down how tonight may feel", kind: "plus" },
          ];

    state.workingDraft = {
      ritual,
      title: mode === "capture" ? "Two changes are ready to save." : "Three changes are ready to save.",
      summary,
      rationale,
      artifacts: mode === "capture" ? ["inbox", "journal"] : ["today", "journal"],
      diff,
      sourceText: cleaned,
      mode,
    };

    return delay(structuredClone(state.workingDraft), 240);
  },
  async getStagedChange() {
    return delay(structuredClone(state.workingDraft || state.data.stagedChange), 100);
  },
  async commitStagedChange() {
    const staged = state.workingDraft || state.data.stagedChange;
    if (!staged) return delay(null, 120);

    if (staged.mode === "plan") {
      state.data.current.summary =
        "Today now matches what you just wrote. One work item leads, one home task is a maybe, and tonight stays simple.";
      state.data.current.checklist = [
        { text: extractFirstSentence(staged.sourceText || "Finish the review feature today."), tag: "Main", tagClass: "" },
        { text: "Write a short note for tomorrow before you stop.", tag: "For later", tagClass: "" },
        { text: "Call the bank only if you still have energy after work.", tag: "If you can", tagClass: "optional" },
        { text: "No side-project work tonight.", tag: "Not today", tagClass: "not-today" },
      ];
    }

    if (staged.mode === "capture") {
      state.data.history.unshift({
        title: "Quick note",
        meta: "Just now · saved",
        summary: "Saved a live note and an energy note without forcing a full plan.",
      });
    } else {
      state.data.history.unshift({
        title: staged.ritual,
        meta: "Just now · saved",
        summary: staged.summary[0],
      });
    }

    state.data.stagedChange = structuredClone(staged);
    state.workingDraft = null;
    return delay(true, 220);
  },
  async discardStagedChange() {
    state.workingDraft = null;
    return delay(true, 140);
  },
};

const els = {
  authShell: document.getElementById("auth-shell"),
  setupShell: document.getElementById("setup-shell"),
  appShell: document.querySelector(".app-shell"),
  signInEmail: document.getElementById("sign-in-email"),
  signInGoogle: document.getElementById("sign-in-google"),
  tryDemo: document.getElementById("try-demo"),
  connectCodex: document.getElementById("connect-codex"),
  skipProvider: document.getElementById("skip-provider"),
  connectModel: document.getElementById("connect-model"),
  signOut: document.getElementById("sign-out"),
  routes: [...document.querySelectorAll(".route")],
  navLinks: [...document.querySelectorAll(".nav-link")],
  datePill: document.getElementById("date-pill"),
  captureInput: document.getElementById("capture-input"),
  captureOnly: document.getElementById("capture-only"),
  planToday: document.getElementById("plan-today"),
  contextList: document.getElementById("context-list"),
  energySummary: document.getElementById("energy-summary"),
  biasSummary: document.getElementById("bias-summary"),
  todayTitle: document.getElementById("today-title"),
  todaySummary: document.getElementById("today-summary"),
  todayStatus: document.getElementById("today-status"),
  todayChecklist: document.getElementById("today-checklist"),
  todayWhy: document.getElementById("today-why"),
  reviewModeButtons: [...document.querySelectorAll("[data-review-mode]")],
  reviewRitual: document.getElementById("review-ritual"),
  reviewArtifacts: document.getElementById("review-artifacts"),
  reviewTitle: document.getElementById("review-title"),
  reviewSummaryList: document.getElementById("review-summary-list"),
  reviewRationaleList: document.getElementById("review-rationale-list"),
  reviewDiffTable: document.getElementById("review-diff-table"),
  reviewDiffPanel: document.getElementById("review-diff-panel"),
  reviewRationalePanel: document.getElementById("review-rationale-panel"),
  commitChanges: document.getElementById("commit-changes"),
  discardChanges: document.getElementById("discard-changes"),
  historyList: document.getElementById("history-list"),
  toast: document.getElementById("toast"),
};

init();

async function init() {
  bindEvents();
  const data = await fakeBackend.getDashboard();
  hydrateAccount(data.account);
  renderToday(data.current);
  renderReview(state.data.stagedChange);
  renderHistory(data.history);
  renderAuth();
}

function bindEvents() {
  els.signInEmail.addEventListener("click", () => {
    state.auth = "setup";
    renderAuth();
  });

  els.signInGoogle.addEventListener("click", () => {
    state.auth = "setup";
    renderAuth();
  });

  els.tryDemo.addEventListener("click", () => {
    state.auth = "ready";
    state.providerConnected = false;
    hydrateAccount(state.data.account);
    renderAuth();
    toast("Opened demo mode.");
  });

  els.connectCodex.addEventListener("click", () => {
    state.providerConnected = true;
    state.auth = "ready";
    hydrateAccount(state.data.account);
    renderAuth();
    toast("Model connected.");
  });

  els.skipProvider.addEventListener("click", () => {
    state.providerConnected = false;
    state.auth = "ready";
    hydrateAccount(state.data.account);
    renderAuth();
    toast("You can add a model later.");
  });

  els.connectModel.addEventListener("click", () => {
    state.auth = "setup";
    renderAuth();
  });

  els.signOut.addEventListener("click", () => {
    state.auth = "signed_out";
    state.providerConnected = false;
    renderAuth();
    toast("Signed out.");
  });

  els.navLinks.forEach((button) => {
    button.addEventListener("click", () => setRoute(button.dataset.route));
  });

  els.reviewModeButtons.forEach((button) => {
    button.addEventListener("click", () => {
      state.reviewMode = button.dataset.reviewMode;
      updateReviewMode();
    });
  });

  els.captureOnly.addEventListener("click", async () => {
    await stageFromInput("capture");
  });

  els.planToday.addEventListener("click", async () => {
    await stageFromInput("plan");
  });

  els.commitChanges.addEventListener("click", async () => {
    const ok = await fakeBackend.commitStagedChange();
    if (!ok) return;
    const fresh = await fakeBackend.getDashboard();
    renderToday(fresh.current);
    renderReview(fresh.stagedChange);
    renderHistory(fresh.history);
    toast("Changes saved.");
    setRoute("today");
  });

  els.discardChanges.addEventListener("click", async () => {
    await fakeBackend.discardStagedChange();
    renderReview(state.data.stagedChange);
    toast("Draft thrown away.");
  });
}

async function stageFromInput(mode) {
  const text = els.captureInput.value;
  const staged = await fakeBackend.stageCapture(text, mode);
  renderReview(staged);
  toast(mode === "plan" ? "Made a new draft for Today." : "Saved a draft note.");
  setRoute("review");
}

function setRoute(route) {
  state.route = route;
  els.routes.forEach((screen) => {
    screen.classList.toggle("is-active", screen.dataset.screen === route);
  });
  els.navLinks.forEach((button) => {
    button.classList.toggle("is-active", button.dataset.route === route);
  });
}

function hydrateAccount(account) {
  els.datePill.textContent = account.dateLabel;
  els.connectModel.textContent = state.providerConnected ? "Model ready" : "Add model";
}

function renderAuth() {
  const signedOut = state.auth === "signed_out";
  const setup = state.auth === "setup";
  const ready = state.auth === "ready";

  els.authShell.classList.toggle("is-active", signedOut);
  els.setupShell.classList.toggle("is-active", setup);
  els.appShell.style.display = ready ? "block" : "none";
}

function renderToday(today) {
  els.contextList.innerHTML = today.context.map((item) => `<li>${escapeHtml(item)}</li>`).join("");
  els.energySummary.textContent = today.energySummary;
  els.biasSummary.textContent = today.biasSummary;
  els.todayTitle.textContent = today.title;
  els.todaySummary.textContent = today.summary;
  els.todayStatus.textContent = today.status;
  els.todayChecklist.innerHTML = today.checklist
    .map(
      (item) => `
        <div class="check-item">
          <div class="check-head">
            <span class="check-bullet"></span>
            <div class="check-text">${escapeHtml(item.text)}</div>
          </div>
          <span class="tag ${escapeHtml(item.tagClass || "")}">${escapeHtml(item.tag)}</span>
        </div>
      `
    )
    .join("");
  els.todayWhy.innerHTML = today.why.map((item) => `<li>${escapeHtml(item)}</li>`).join("");
}

function renderReview(review) {
  if (!review) return;
  els.reviewRitual.textContent = review.ritual;
  els.reviewArtifacts.innerHTML = review.artifacts.map((item) => `<li>${escapeHtml(item)}</li>`).join("");
  els.reviewTitle.textContent = review.title;
  els.reviewSummaryList.innerHTML = review.summary.map((item) => `<li>${escapeHtml(item)}</li>`).join("");
  els.reviewRationaleList.innerHTML = review.rationale.map((item) => `<li>${escapeHtml(item)}</li>`).join("");
  els.reviewDiffTable.innerHTML = review.diff
    .map(
      (row) => `
        <div class="diff-row">
          <div class="diff-key">${escapeHtml(row.key)}</div>
          <div class="diff-val ${escapeHtml(row.kind)}">${escapeHtml(row.value)}</div>
        </div>
      `
    )
    .join("");
  updateReviewMode();
}

function updateReviewMode() {
  els.reviewModeButtons.forEach((button) => {
    button.classList.toggle("is-active", button.dataset.reviewMode === state.reviewMode);
  });
  const showDiff = state.reviewMode === "diff";
  els.reviewDiffPanel.style.display = showDiff ? "block" : "none";
  els.reviewRationalePanel.style.display = showDiff ? "none" : "block";
}

function renderHistory(history) {
  els.historyList.innerHTML = history
    .map(
      (entry) => `
        <article class="panel history-item">
          <div class="history-title">${escapeHtml(entry.title)}</div>
          <div class="history-meta">${escapeHtml(entry.meta)}</div>
          <div class="microcopy">${escapeHtml(entry.summary)}</div>
        </article>
      `
    )
    .join("");
}

function delay(value, ms) {
  return new Promise((resolve) => setTimeout(() => resolve(value), ms));
}

function truncate(str, length) {
  return str.length <= length ? str : `${str.slice(0, length - 1)}…`;
}

function extractFirstSentence(str) {
  const trimmed = str.trim();
  if (!trimmed) return "Capture current reality and update today's plan.";
  const idx = trimmed.search(/[.!?]/);
  return idx === -1 ? truncate(trimmed, 64) : trimmed.slice(0, idx + 1);
}

function toast(message) {
  els.toast.textContent = message;
  els.toast.classList.add("is-visible");
  window.clearTimeout(toast._timer);
  toast._timer = window.setTimeout(() => {
    els.toast.classList.remove("is-visible");
  }, 1800);
}

function escapeHtml(value) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}
