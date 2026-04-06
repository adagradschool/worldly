function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

const COMMUNICATION_GUIDE = [
  "Use send_status to show what you are doing (e.g. 'Reading inbox', 'Reviewing projects'). Keep these short.",
  "Use send_message for anything the user should see — summaries, questions, proposed plans. Always use markdown.",
  "You MUST call send_message at least once per turn. The user sees nothing unless you call it.",
  "Be conversational and interactive. Ask before making changes. Don't guess — ask.",
].join("\n");

const START_INSTRUCTIONS = `Morning start ritual. Do the following:

1. Read inbox.md, today.md, preferences.md, and WORLDLY.md.
2. Read next-steps.md from every project in projects/.
3. Check done/ for yesterday's entry to see what was completed and what carried over.
4. Read any files in todo/ for today's date.

Now interactively work with the user:

**Step 1: Inbox triage** — If inbox has items, show each one and ask which project it belongs to (or if it's a new project). Move triaged items into the appropriate project's next-steps.md. Clear processed items from inbox.md.

**Step 2: Schedule today** — Based on projects' next-steps, today's todos, incomplete tasks from yesterday, and preferences, propose a today.md with three blocks:

# Today — YYYY-MM-DD

## Pre-work
- [ ] task (project-name)

## Work
- [ ] task (promptlayer)

## Post-work
- [ ] task (project-name)

Work block should only contain promptlayer tasks. Other projects go in pre-work or post-work. Reference preferences.md for energy/scheduling patterns.

Send the proposed plan via send_message and ask the user to confirm or adjust. Only write today.md after confirmation.`;

const STOP_INSTRUCTIONS = `Evening stop ritual. Do the following:

1. Read today.md to see what was planned.
2. Read preferences.md for context.

Now interactively work with the user:

**Step 1: Review today** — Show the user today's task list via send_message and ask what got done and what carried over. Don't interrogate — keep it light.

**Step 2: Record and clean up** — After the user tells you what happened, do ALL of these writes:
1. Write done/YYYY-MM-DD.md with actual content — list completed tasks grouped by project, list carried-over tasks, and any wins. Do NOT write an empty file.
2. Write today.md with ONLY this content: "# Today\\n\\n" — clear it completely, the day is over.
Both files must be written in the same turn.

**Step 3: Brain dump** — Ask the user to dump all open loops, thoughts, and things on their mind. Append them to inbox.md.

**Step 4: Stats** — Show a quick summary via send_message:
- Tasks completed vs planned
- Which projects got attention

**Step 5: Preferences** — If anything came up that reveals a scheduling preference or energy pattern, ask if they want to add it to preferences.md.`;

const WEEKLY_INSTRUCTIONS = `Weekly review ritual. Do the following:

1. Read all files in done/ from the past 7 days.
2. Read next-steps.md from every project in projects/.
3. Read inbox.md and preferences.md.

Now present via send_message:

**Done this week** — Summary of completed tasks grouped by project, with counts.

**Project status** — For each active project, show:
- What got done this week
- What's next (from next-steps.md)
- Any blockers or staleness (no activity)

**Patterns** — Observations about the week:
- Which projects got the most/least attention
- Task completion rate

Then ask the user:

**Next week** —
- What are the priorities for next week?
- Any upcoming deadlines or events?
- Anything to add/remove/pause in projects?

**Process improvements** —
- What worked well this week?
- What felt off or inefficient?
- Any changes to preferences.md?

Update preferences.md and project next-steps.md files only after the user confirms changes.`;

export function buildPrompt({ ritualType, userIntent }) {
  const prompt = userIntent || "";
  const today = todayIso();

  if (ritualType === "capture") {
    return [
      COMMUNICATION_GUIDE,
      "",
      "The user sent this from the composer. Read it carefully and decide what kind of input it is:",
      "",
      "## 1. Ritual request",
      "If the user is asking to run a ritual — variants of 'start my day', 'shut down', 'close the day', 'weekly review', 'check in', 'process inbox', 'journal' — then execute that ritual.",
      "",
      "Ritual instructions:",
      "",
      "**Start day / start my day:**",
      START_INSTRUCTIONS,
      "",
      "**Shut down / stop / close the day:**",
      STOP_INSTRUCTIONS,
      "",
      "**Weekly review / review the week:**",
      WEEKLY_INSTRUCTIONS,
      "",
      "**Check in:** Read today.md, inbox.md, preferences.md. Show the user their current plan and ask what changed. Adjust today.md after they tell you.",
      "",
      "**Process inbox:** Read inbox.md, projects, WORLDLY.md. Show each inbox item and ask where it goes. Move items after confirmation.",
      "",
      "**Journal:** Read journal/ and preferences.md. Ask the user what they want to reflect on. Write to journal/ after they share.",
      "",
      "## 2. Question or conversation",
      "If it is a question, request, or conversational message: answer it directly via send_message. Read relevant workspace files for context.",
      "",
      "## 3. Capture",
      "If it is a task, reminder, or open loop: append it as a concise bullet to inbox.md and confirm via send_message.",
      "",
      "## 4. Shutdown with context",
      "If the user provides shutdown context directly (e.g. 'shut down, I got X done but not Y'), still follow the stop ritual steps but use the context they gave instead of asking for step 1. Proceed to create done entry, brain dump, etc.",
      "",
      `Today's date is ${today}.`,
      "Read WORLDLY.md first for workspace conventions.",
      "",
      `User input: ${prompt}`,
    ].join("\n");
  }

  if (ritualType === "start") {
    return [
      COMMUNICATION_GUIDE,
      "",
      START_INSTRUCTIONS,
      "",
      `Today's date is ${today}.`,
      prompt ? `Additional instruction: ${prompt}` : "",
    ]
      .filter(Boolean)
      .join("\n");
  }

  if (ritualType === "stop") {
    return [
      COMMUNICATION_GUIDE,
      "",
      STOP_INSTRUCTIONS,
      "",
      `Today's date is ${today}.`,
      prompt ? `Additional instruction: ${prompt}` : "",
    ]
      .filter(Boolean)
      .join("\n");
  }

  if (ritualType === "weekly") {
    return [
      COMMUNICATION_GUIDE,
      "",
      WEEKLY_INSTRUCTIONS,
      "",
      `Today's date is ${today}.`,
      prompt ? `Additional instruction: ${prompt}` : "",
    ]
      .filter(Boolean)
      .join("\n");
  }

  if (ritualType === "process" || ritualType === "checkin" || ritualType === "journal") {
    return [COMMUNICATION_GUIDE, "", `Today's date is ${today}.`, "", prompt || `Run the ${ritualType} ritual over the current workspace.`].join("\n");
  }

  return [COMMUNICATION_GUIDE, "", `Today's date is ${today}.`, "", prompt || "Work over the current workspace and make the smallest useful edits."].join("\n");
}
