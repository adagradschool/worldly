import { Type } from "@sinclair/typebox";

function textResult(text, details = {}) {
  return {
    content: [{ type: "text", text }],
    details,
  };
}

export function createWorkspaceTools(workspace, runId) {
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
        const files = await workspace.listFiles(runId);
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
        const content = await workspace.readFile(runId, params.path);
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
        const matches = await workspace.searchFiles(runId, params.query);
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
        await queueWrite(() => workspace.writeFile(runId, params.path, params.content));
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
        const output = await queueWrite(() => workspace.applyPatch(runId, params.patch));
        return textResult(output || "Patch applied.", {});
      },
    },
    {
      name: "list_draft_changes",
      label: "List Draft Changes",
      description: "List the files that currently differ from accepted state.",
      parameters: Type.Object({}),
      async execute() {
        const changes = await workspace.listDraftChanges(runId);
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
        const diff = await workspace.diff(runId, params.path);
        return textResult(diff || "No diff.", { path: params.path ?? null });
      },
    },
  ];
}
