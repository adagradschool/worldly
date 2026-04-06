import { Type } from "@sinclair/typebox";

function textResult(text, details = {}) {
  return {
    content: [{ type: "text", text }],
    details,
  };
}

export function createWorkspaceTools(workspace, { emit } = {}) {
  let writeQueue = Promise.resolve();

  async function queueWrite(operation) {
    const next = writeQueue.then(operation, operation);
    writeQueue = next.then(
      () => undefined,
      () => undefined,
    );
    return next;
  }

  return [
    {
      name: "list_files",
      label: "List Files",
      description: "List all files in the current draft workspace.",
      parameters: Type.Object({}),
      async execute() {
        const files = await workspace.listFiles();
        return textResult(files.join("\n"), { count: files.length });
      },
    },
    {
      name: "read_file",
      label: "Read File",
      description: "Read the contents of a file in the current draft workspace.",
      parameters: Type.Object({
        path: Type.String({ description: "Relative path to the file." }),
      }),
      async execute(_toolCallId, params) {
        const content = await workspace.readFile(params.path);
        return textResult(content, { path: params.path, bytes: content.length });
      },
    },
    {
      name: "search_files",
      label: "Search Files",
      description: "Search all files in the current draft workspace for matching text.",
      parameters: Type.Object({
        query: Type.String({ description: "Case-insensitive search query." }),
      }),
      async execute(_toolCallId, params) {
        const matches = await workspace.searchFiles(params.query);
        const body = matches
          .map((match) => `${match.path}:${match.lineNumber}: ${match.lineText}`)
          .join("\n");
        return textResult(body || "No matches found.", { count: matches.length, query: params.query });
      },
    },
    {
      name: "write_file",
      label: "Write File",
      description: "Overwrite a file in the draft workspace with full new content.",
      parameters: Type.Object({
        path: Type.String({ description: "Relative path to the file." }),
        content: Type.String({ description: "Full file contents to write." }),
      }),
      async execute(_toolCallId, params) {
        await queueWrite(() => workspace.writeFile(params.path, params.content));
        return textResult(`Wrote ${params.path}`, { path: params.path, bytes: params.content.length });
      },
    },
    {
      name: "apply_patch",
      label: "Apply Patch",
      description: "Apply a unified diff patch to the current draft workspace.",
      parameters: Type.Object({
        patch: Type.String({ description: "Unified diff patch text." }),
      }),
      async execute(_toolCallId, params) {
        const output = await queueWrite(() => workspace.applyPatch(params.patch));
        return textResult(output || "Patch applied.", {});
      },
    },
    {
      name: "list_draft_changes",
      label: "List Draft Changes",
      description: "List the files that currently differ from accepted state.",
      parameters: Type.Object({}),
      async execute() {
        const changes = await workspace.listDraftChanges();
        return textResult(changes.join("\n") || "No draft changes.", { count: changes.length });
      },
    },
    {
      name: "diff",
      label: "Diff",
      description: "Show the current diff between accepted state and draft state.",
      parameters: Type.Object({
        path: Type.Optional(Type.String({ description: "Optional relative file path." })),
      }),
      async execute(_toolCallId, params) {
        const diff = await workspace.diff(params.path);
        return textResult(diff || "No diff.", { path: params.path ?? null });
      },
    },
    {
      name: "send_status",
      label: "Send Status",
      description:
        "Send a brief, transient status update to the user. Use this to show what you are currently doing. These are collapsed after the next status arrives. Keep it short — a few words.",
      parameters: Type.Object({
        text: Type.String({ description: "Short status text, e.g. 'Reading inbox' or 'Reviewing projects'" }),
      }),
      async execute(_toolCallId, params) {
        if (emit) {
          await emit("status_update", { text: params.text });
        }
        return textResult("Status sent.", {});
      },
    },
    {
      name: "send_message",
      label: "Send Message",
      description:
        "Send a meaningful, persistent message to the user. Use this for substantive communication: summaries, findings, proposed plans, questions, or explanations. These stay visible in the thread. Supports markdown.",
      parameters: Type.Object({
        content: Type.String({ description: "Message content. Markdown supported." }),
      }),
      async execute(_toolCallId, params) {
        if (emit) {
          await emit("user_message", { content: params.content });
        }
        return textResult("Message sent.", {});
      },
    },
  ];
}
