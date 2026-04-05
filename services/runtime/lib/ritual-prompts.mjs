function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

export function buildPrompt({ ritualType, userIntent }) {
  const prompt = userIntent || "";

  if (ritualType === "capture") {
    return [
      "Treat this as capture.",
      "Read WORLDLY.md and inbox.md first.",
      "Route the thought into the least-lossy artifact.",
      "Open loops and tasks usually belong in inbox.md.",
      "Reflective material, principles, or personal observations may belong in journal/*.md.",
      "If the prompt clearly references an existing journal topic, update that journal file instead of inbox.md.",
      "If the prompt is ambiguous, prefer inbox.md.",
      "Do not over-process.",
      "Make the needed workspace edit directly now.",
      "For this kind of open loop, the default action is to append one concise bullet to inbox.md.",
      "",
      `Captured item: ${prompt}`,
    ].join("\n");
  }

  if (ritualType === "start") {
    return [
      "Morning start ritual.",
      "Read inbox.md, today.md, preferences.md, WORLDLY.md, and relevant project next-steps files before editing.",
      "Process inbox items that clearly belong in projects or today.",
      "Update today.md with a realistic plan using the existing structure.",
      "Keep the plan narrow and realistic.",
      "Make the workspace edits directly, not just a written recommendation.",
      `Today's date is ${todayIso()}.`,
      prompt ? `Additional instruction: ${prompt}` : "",
    ]
      .filter(Boolean)
      .join("\n");
  }

  if (ritualType === "stop") {
    return [
      "Evening stop ritual.",
      "Read today.md, preferences.md, inbox.md, and WORLDLY.md.",
      "Be conservative and grounded.",
      "Create or update a done entry only if the prompt provides enough signal.",
      "Append genuine new open loops to inbox.md.",
      "Make the needed workspace edits directly.",
      `Today's date is ${todayIso()}.`,
      prompt ? `Additional instruction: ${prompt}` : "",
    ]
      .filter(Boolean)
      .join("\n");
  }

  if (ritualType === "weekly") {
    return [
      "Weekly review ritual.",
      "Read done/, project next-steps, inbox.md, preferences.md, and WORLDLY.md.",
      "Summarize what moved this week and make only grounded updates.",
      "Update project next-steps.md files only when there is enough evidence.",
      "Make the needed workspace edits directly.",
      `Today's date is ${todayIso()}.`,
      prompt ? `Additional instruction: ${prompt}` : "",
    ]
      .filter(Boolean)
      .join("\n");
  }

  if (ritualType === "process" || ritualType === "checkin" || ritualType === "journal") {
    return prompt || `Run the ${ritualType} ritual over the current workspace.`;
  }

  return prompt || "Work over the current workspace and make the smallest useful edits.";
}
