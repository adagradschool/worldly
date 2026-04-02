import fs from "node:fs/promises";
import path from "node:path";
import matter from "gray-matter";

const rootDir = path.resolve(process.cwd(), "server", "data", "users", "demo");
const artifactsDir = path.join(rootDir, "artifacts");
const metadataDir = path.join(rootDir, "metadata");

const paths = {
  account: path.join(metadataDir, "account.json"),
  commits: path.join(metadataDir, "commits.json"),
  stagedChange: path.join(metadataDir, "staged-change.json"),
  inbox: path.join(artifactsDir, "inbox.md"),
  today: path.join(artifactsDir, "today.md"),
  preferences: path.join(artifactsDir, "preferences.md"),
  journalDir: path.join(artifactsDir, "journal"),
  doneDir: path.join(artifactsDir, "done"),
  projectContext: path.join(artifactsDir, "projects", "worldly", "context.md"),
  projectNextSteps: path.join(artifactsDir, "projects", "worldly", "next-steps.md"),
};

const seed = {
  account: {
    dateLabel: "Thursday, April 2",
  },
  commits: [
    {
      title: "Made today's plan",
      meta: "Today · saved",
      summary: "Set two real work items, one maybe item, and one clear not-today line.",
    },
    {
      title: "End of day check",
      meta: "Yesterday · saved",
      summary:
        "Wrote down low energy, dropped extra evening work, and kept one home task in the inbox.",
    },
    {
      title: "End of work check",
      meta: "Yesterday · saved",
      summary:
        "Wrote what got done, what comes next, and a note about trying to do too much after a win.",
    },
  ],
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
      {
        key: "next-step",
        value: "+ Triage feedback and clarify daemon ownership boundary",
        kind: "plus",
      },
      {
        key: "journal",
        value: "+ Good momentum, but tendency to broaden scope after a visible win",
        kind: "plus",
      },
    ],
  },
  today: {
    summary:
      "You have two real work items today. One home task can happen if you still have energy. Big extra plans are off the list tonight.",
    status: "Kept the plan honest",
    context: [
      "4 things to sort",
      "3 work items still open",
      "1 good slot after work",
    ],
    energy_summary:
      "Your notes say late plans usually fall apart after long work days.",
    bias_summary: "You often add extra work after a win.",
    why: [
      "This matches how your energy has really been going.",
      "It keeps the most important work moving.",
      "It cuts the part you were least likely to do.",
    ],
    items: [
      { text: "Finish the review feature today.", tag: "Main", tagClass: "" },
      {
        text: "Write a short note for tomorrow before you stop.",
        tag: "For later",
        tagClass: "",
      },
      {
        text: "Call the bank only if work ends before 7pm.",
        tag: "If you can",
        tagClass: "optional",
      },
      {
        text: "No side-project work tonight.",
        tag: "Not today",
        tagClass: "not-today",
      },
    ],
  },
  inbox: ["Review feedback from the design pass", "Call the bank", "Refine history layout", "Write tomorrow note"],
};

export async function ensureSeedData() {
  await fs.mkdir(metadataDir, { recursive: true });
  await fs.mkdir(paths.journalDir, { recursive: true });
  await fs.mkdir(paths.doneDir, { recursive: true });
  await fs.mkdir(path.dirname(paths.projectContext), { recursive: true });

  await writeJsonIfMissing(paths.account, seed.account);
  await writeJsonIfMissing(paths.commits, seed.commits);
  await writeJsonIfMissing(paths.stagedChange, seed.stagedChange);
  await writeMarkdownIfMissing(
    paths.inbox,
    {},
    seed.inbox.map((item) => `- ${item}`).join("\n"),
  );
  await writeMarkdownIfMissing(
    paths.preferences,
    {},
    [
      "# Preferences",
      "",
      "- Avoid big late-night plans after long work days.",
      "- Keep daily plans small enough to trust.",
    ].join("\n"),
  );
  await writeMarkdownIfMissing(
    paths.today,
    seed.today,
    [
      "# Today",
      "",
      seed.today.summary,
      "",
      "## Why",
      ...seed.today.why.map((item) => `- ${item}`),
    ].join("\n"),
  );
  await writeMarkdownIfMissing(
    path.join(paths.journalDir, "2026-04-01-evening.md"),
    { mood: "tired", energy: "low" },
    "Good progress today, but I am overestimating evening capacity again.",
  );
  await writeMarkdownIfMissing(
    path.join(paths.doneDir, "2026-04-01.md"),
    {},
    "- Review feature shipped to review\n- Wrote down low energy after work",
  );
  await writeMarkdownIfMissing(
    paths.projectContext,
    {},
    "# Worldly context\n\nThe product should feel warm on input and structured on output.",
  );
  await writeMarkdownIfMissing(
    paths.projectNextSteps,
    {},
    "# Next steps\n\n- Triage feedback and clarify daemon ownership boundary",
  );
}

export async function getDashboard() {
  const account = await readJson(paths.account);
  const history = await readJson(paths.commits);
  const stagedChange = await readJson(paths.stagedChange);
  const current = await readCurrentState();

  return {
    account,
    current,
    stagedChange,
    history,
  };
}

export async function getStagedChange() {
  return readJson(paths.stagedChange);
}

export async function stageCapture(text, mode) {
  const cleaned = text.trim();
  const base = cleaned || "Saved one quick note.";
  const planning = mode === "plan";
  const staged = {
    ritual: planning ? "Plan today" : "Quick note",
    title: planning
      ? "Three changes are ready to save."
      : "Two changes are ready to save.",
    summary: planning
      ? [
          "Updated Today from what you just wrote.",
          "Kept one item as a maybe instead of pretending it must happen.",
          "Saved your note about tonight so the plan does not get too big.",
        ]
      : [
          "Added your note to the inbox.",
          "Added your feeling note to the journal.",
        ],
    rationale: planning
      ? [
          "The plan now matches your real energy better.",
          "The maybe item stays small instead of turning into pressure.",
          "Things got sorted after you talked, not before.",
        ]
      : [
          "You got the note down fast.",
          "You did not have to make a full plan right away.",
        ],
    artifacts: planning ? ["today", "journal"] : ["inbox", "journal"],
    diff: planning
      ? [
          { key: "today", value: `+ ${truncate(extractFirstSentence(base), 56)}`, kind: "plus" },
          { key: "today", value: "+ Keep one home task as a maybe", kind: "plus" },
          { key: "journal", value: "+ Wrote down how tonight may feel", kind: "plus" },
        ]
      : [
          { key: "inbox", value: `+ ${truncate(base, 58)}`, kind: "plus" },
          { key: "journal", value: "+ Wrote down how tonight may feel", kind: "plus" },
        ],
    sourceText: cleaned,
    mode,
  };

  await writeJson(paths.stagedChange, staged);
  return staged;
}

export async function commitStagedChange() {
  const staged = await readJson(paths.stagedChange);
  if (!staged) {
    return { ok: false };
  }

  if (staged.mode === "plan") {
    const today = await readMarkdown(paths.today);
    const firstLine = extractFirstSentence(
      staged.sourceText || "Finish the review feature today.",
    );
    const nextToday = {
      ...today.data,
      summary:
        "Today now matches what you just wrote. One work item leads, one home task is a maybe, and tonight stays simple.",
      items: [
        { text: firstLine, tag: "Main", tagClass: "" },
        {
          text: "Write a short note for tomorrow before you stop.",
          tag: "For later",
          tagClass: "",
        },
        {
          text: "Call the bank only if you still have energy after work.",
          tag: "If you can",
          tagClass: "optional",
        },
        {
          text: "No side-project work tonight.",
          tag: "Not today",
          tagClass: "not-today",
        },
      ],
    };
    await writeMarkdown(
      paths.today,
      nextToday,
      ["# Today", "", nextToday.summary, "", "## Why", ...nextToday.why.map((item) => `- ${item}`)].join(
        "\n",
      ),
    );
    await appendJournalNote("Wrote down how tonight may feel.");
  } else {
    await appendInboxItem(staged.sourceText || "Saved one quick note.");
    await appendJournalNote("Saved a quick note without forcing a full plan.");
  }

  const commits = await readJson(paths.commits);
  commits.unshift({
    title: staged.mode === "capture" ? "Quick note" : staged.ritual,
    meta: "Just now · saved",
    summary:
      staged.mode === "capture"
        ? "Saved a live note and an energy note without forcing a full plan."
        : staged.summary[0],
  });
  await writeJson(paths.commits, commits);
  await writeJson(paths.stagedChange, null);

  return { ok: true };
}

export async function discardStagedChange() {
  await writeJson(paths.stagedChange, null);
  return { ok: true };
}

async function readCurrentState() {
  const today = await readMarkdown(paths.today);
  const inbox = await readMarkdown(paths.inbox);

  return {
    context: [
      `${countBullets(inbox.content)} things to sort`,
      ...(today.data.context ?? []).slice(1),
    ],
    energySummary: today.data.energy_summary,
    biasSummary: today.data.bias_summary,
    title: "Today is set.",
    summary: today.data.summary,
    status: today.data.status,
    why: today.data.why ?? [],
    checklist: today.data.items ?? [],
  };
}

async function appendInboxItem(text) {
  const inbox = await readMarkdown(paths.inbox);
  const next = `${inbox.content.trim()}\n- ${text.trim()}`.trim();
  await writeMarkdown(paths.inbox, inbox.data, `${next}\n`);
}

async function appendJournalNote(text) {
  const today = "2026-04-02.md";
  const journalPath = path.join(paths.journalDir, today);
  const existing = await readMarkdownMaybe(journalPath);
  const body = existing
    ? `${existing.content.trim()}\n\n- ${text}`
    : `- ${text}`;
  await writeMarkdown(journalPath, existing?.data ?? {}, `${body}\n`);
}

async function writeJsonIfMissing(filePath, value) {
  try {
    await fs.access(filePath);
  } catch {
    await writeJson(filePath, value);
  }
}

async function writeMarkdownIfMissing(filePath, data, content) {
  try {
    await fs.access(filePath);
  } catch {
    await writeMarkdown(filePath, data, content);
  }
}

async function readJson(filePath) {
  const text = await fs.readFile(filePath, "utf8");
  return JSON.parse(text);
}

async function writeJson(filePath, value) {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}

async function readMarkdown(filePath) {
  const text = await fs.readFile(filePath, "utf8");
  return matter(text);
}

async function readMarkdownMaybe(filePath) {
  try {
    return await readMarkdown(filePath);
  } catch {
    return null;
  }
}

async function writeMarkdown(filePath, data, content) {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, matter.stringify(content, data), "utf8");
}

function countBullets(text) {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.startsWith("- ")).length;
}

function truncate(text, limit) {
  return text.length > limit ? `${text.slice(0, limit - 1)}…` : text;
}

function extractFirstSentence(text) {
  if (!text) return "Finish the review feature today.";
  const first = text
    .split(/[.!?]/)
    .map((part) => part.trim())
    .find(Boolean);
  return first || text.trim();
}
