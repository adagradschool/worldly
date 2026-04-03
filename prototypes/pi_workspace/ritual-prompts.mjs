export const ritualCommands = ["capture", "start", "stop", "weekly", "weekly-questions"];

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

export function buildPrompt({ command, prompt }) {
  if (!command) return prompt;

  if (command === "capture") {
    return [
      "Treat this as capture.",
      "Route the thought into the least-lossy artifact.",
      "Open loops and tasks usually belong in inbox.md.",
      "Reflective material, principles, or personal observations may belong in journal/*.md.",
      "If the prompt clearly references an existing journal topic, update that journal file instead of inbox.md.",
      "If a follow-up elaborates on a journal capture, append that elaboration to the same journal entry.",
      "Preserve the user's wording as much as possible, especially for reflective journal captures.",
      "If the prompt is ambiguous, prefer inbox.md.",
      "Do not over-process.",
      "",
      `Captured item: ${prompt}`,
    ].join("\n");
  }

  if (command === "start") {
    return [
      "Morning start ritual.",
      "",
      "Do the following:",
      "1. Read inbox.md, all files in todo/, today.md, preferences.md, and WORLDLY.md.",
      "2. Read relevant next-steps.md files from projects/.",
      "3. Read done/ for yesterday's entry to see what carried over.",
      "4. Identify incomplete tasks from today.md.",
      "",
      "Then update the workspace in the spirit of the GTD /start ritual:",
      "- Process inbox items that clearly belong in projects or today.",
      "- Propose a realistic today.md with three blocks: Pre-work, Work, Post-work.",
      "- Work should contain only promptlayer tasks.",
      "- Other projects should go in pre-work or post-work.",
      "- Preserve the current today.md structure and checkbox style.",
      "- Keep the plan narrow and realistic according to preferences.md.",
      "",
      "This prototype is non-interactive, so make the best reasonable draft directly.",
      "When in doubt, prefer fewer tasks and leave ambiguous items in inbox.md.",
      "",
      `Today's date is ${todayIso()}.`,
      prompt ? `Additional instruction: ${prompt}` : "",
    ]
      .filter(Boolean)
      .join("\n");
  }

  if (command === "stop") {
    return [
      "Evening stop ritual.",
      "",
      "Do the following:",
      "1. Read today.md, preferences.md, inbox.md, and WORLDLY.md.",
      "2. Read recent done/ entries for tone and structure.",
      "",
      "Then update the workspace in the spirit of the GTD /stop ritual:",
      "- Review today's task list and mark obvious completions only if the prompt clearly says so.",
      "- Create a new done/YYYY-MM-DD.md entry if the prompt provides enough signal.",
      "- Append any new open loops to inbox.md.",
      "- Update preferences.md only for durable learnings, not fleeting emotions.",
      "",
      "This prototype is non-interactive, so do not invent completions. Be conservative.",
      "",
      `Today's date is ${todayIso()}.`,
      prompt ? `Additional instruction: ${prompt}` : "",
    ]
      .filter(Boolean)
      .join("\n");
  }

  if (command === "weekly") {
    return [
      "Weekly review ritual.",
      "",
      "Do the following:",
      "1. Read all files in done/ from the past week.",
      "2. Read next-steps.md from every project in projects/.",
      "3. Read inbox.md, todo/, preferences.md, and WORLDLY.md.",
      "",
      "Then work in the spirit of the GTD /weekly ritual:",
      "- Summarize what moved this week.",
      "- Identify project status and staleness from the workspace.",
      "- Update project next-steps.md files only when the prompt gives enough evidence.",
      "- Update preferences.md only with clear durable learnings.",
      "",
      "This prototype is non-interactive, so make only grounded updates.",
      "",
      `Today's date is ${todayIso()}.`,
      prompt ? `Additional instruction: ${prompt}` : "",
    ]
      .filter(Boolean)
      .join("\n");
  }

  if (command === "weekly-questions") {
    return [
      "Weekly review preflight.",
      "",
      "Do the following:",
      "1. Read all files in done/ from the past week.",
      "2. Read next-steps.md from every project in projects/.",
      "3. Read inbox.md, todo/, preferences.md, and WORLDLY.md.",
      "",
      "Then ask exactly 3 short, high-leverage questions for the user to answer while you continue thinking.",
      "These questions should help improve the eventual weekly review.",
      "Prefer questions like:",
      "- next week's top 1-2 priorities",
      "- deadlines or events coming up",
      "- what felt off or inefficient this week",
      "",
      "Important constraints:",
      "- do not edit any files yet",
      "- do not propose final updates yet",
      "- just ask the 3 questions, concise and direct",
      "- after the user answers, continue the weekly ritual automatically and make grounded updates",
      "",
      `Today's date is ${todayIso()}.`,
      prompt ? `Additional instruction: ${prompt}` : "",
    ]
      .filter(Boolean)
      .join("\n");
  }

  throw new Error(`Unknown command: ${command}`);
}
