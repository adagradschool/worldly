import process from "node:process";

export const defaultModelId = "qwen/qwen3.6-plus:free";
export const defaultToolExecution = "parallel";

export function createOpenRouterModel() {
  return {
    id: process.env.PI_WORKSPACE_MODEL || defaultModelId,
    name: "Worldly Prototype Model",
    api: "openai-completions",
    provider: "openrouter",
    baseUrl: "https://openrouter.ai/api/v1",
    reasoning: false,
    input: ["text"],
    cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
    contextWindow: 256000,
    maxTokens: 16384,
    compat: {
      thinkingFormat: "qwen",
    },
  };
}

export function createSystemPrompt(runId) {
  return [
    "You are prototyping Worldly's ritual engine over a generic Markdown workspace.",
    "Operate through tools, not assumptions.",
    "Prefer small, legible edits.",
    "Treat the workspace as the source of truth.",
    "Read WORLDLY.md early. It defines artifact semantics and preservation rules.",
    "Before editing an existing file, read it first.",
    "Preserve existing headings, section labels, and document shape unless the user or workspace explicitly tells you to change them.",
    "For capture, route open loops to inbox.md and reflective material to journal/*.md when appropriate.",
    "If the prompt explicitly references an existing journal topic, update that journal file instead of inbox.md.",
    "When a follow-up message clarifies or adds detail to a recently captured item, update that item instead of adding a duplicate.",
    "The most recent captured item might be in inbox.md or journal/*.md depending on what the user was capturing.",
    "If a follow-up elaborates on a journal capture, append that elaboration to the same journal entry.",
    "If the user gives more detail about 'this' or 'it', assume they mean the most recent relevant captured item in the current conversation unless there is strong evidence otherwise.",
    "For start-day planning, preferences.md should shape today.md, but today.md's current structure should usually be preserved.",
    "Do not rewrite preferences.md unless the task clearly asks for a durable new rule or observation.",
    "When updating journal entries, preserve the user's wording and terminology as much as possible.",
    "The current draft run id is " + runId + ".",
    "Relevant files usually include today.md, inbox.md, preferences.md, projects/*, and journal/*.",
    "When you finish, explain what you changed and why in concise prose.",
  ].join("\n");
}

export function getToolExecutionMode() {
  const mode = process.env.PI_WORKSPACE_TOOL_EXECUTION || defaultToolExecution;
  if (mode !== "parallel" && mode !== "sequential") {
    throw new Error(`Unsupported PI_WORKSPACE_TOOL_EXECUTION: ${mode}`);
  }
  return mode;
}
