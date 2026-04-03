import process from "node:process";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

import { Agent } from "@mariozechner/pi-agent-core";
import { config as loadEnv } from "dotenv";

import { createOpenRouterModel, createSystemPrompt, getToolExecutionMode } from "./agent-config.mjs";
import { DraftWorkspace } from "./workspace.mjs";
import { buildPrompt } from "./ritual-prompts.mjs";
import { createWorkspaceTools } from "./tools.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
loadEnv({ path: resolve(__dirname, "../../.env.local") });
loadEnv({ path: resolve(__dirname, ".env.local"), override: false });

function parseArgs(argv) {
  const args = { prompt: "", runId: undefined, command: undefined };
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === "--prompt") args.prompt = argv[++i] ?? "";
    else if (token === "--run-id") args.runId = argv[++i];
    else if (token === "--command") args.command = argv[++i];
  }
  if (!args.prompt && !args.command) {
    throw new Error("Missing --prompt or --command");
  }
  return args;
}

async function main() {
  if (!process.env.OPENROUTER_API_KEY) {
    throw new Error("OPENROUTER_API_KEY is not set");
  }

  const args = parseArgs(process.argv.slice(2));
  const workspace = new DraftWorkspace(resolve(__dirname));
  const runId = args.runId ?? (await workspace.initRun());
  const tools = createWorkspaceTools(workspace, runId);
  const model = createOpenRouterModel();
  const finalPrompt = buildPrompt({ command: args.command, prompt: args.prompt });

  const agent = new Agent({
    initialState: {
      systemPrompt: createSystemPrompt(runId),
      model,
      thinkingLevel: "off",
      tools,
      messages: [],
    },
    toolExecution: getToolExecutionMode(),
  });

  let sawText = false;
  agent.subscribe((event) => {
    if (event.type === "message_update" && event.assistantMessageEvent.type === "text_delta") {
      process.stdout.write(event.assistantMessageEvent.delta);
      sawText = true;
    }
    if (event.type === "tool_execution_start") {
      process.stderr.write(`\n[tool:start] ${event.toolName}\n`);
    }
    if (event.type === "tool_execution_end") {
      process.stderr.write(`[tool:end] ${event.toolName}\n`);
    }
  });

  process.stderr.write(`run_id=${runId}\n`);
  await agent.prompt(finalPrompt);
  if (sawText) process.stdout.write("\n");

  const changed = await workspace.listDraftChanges(runId);
  const diff = await workspace.diff(runId);

  process.stderr.write("\n--- draft changes ---\n");
  process.stderr.write((changed.join("\n") || "No draft changes.") + "\n");
  process.stderr.write("\n--- diff ---\n");
  process.stderr.write((diff || "No diff.") + "\n");
}

main().catch((error) => {
  process.stderr.write(`${error.stack || error.message}\n`);
  process.exitCode = 1;
});
