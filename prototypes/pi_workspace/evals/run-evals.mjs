import { readFile } from "node:fs/promises";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

import { Agent } from "@mariozechner/pi-agent-core";
import { config as loadEnv } from "dotenv";

import { createOpenRouterModel, createSystemPrompt, getToolExecutionMode } from "../agent-config.mjs";
import { DraftWorkspace } from "../workspace.mjs";
import { buildPrompt } from "../ritual-prompts.mjs";
import { createWorkspaceTools } from "../tools.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
loadEnv({ path: resolve(__dirname, "../../../.env.local") });

function parseArgs(argv) {
  const args = { suite: "smoke", caseId: "" };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === "--suite") args.suite = argv[++i] ?? "smoke";
    if (argv[i] === "--case") args.caseId = argv[++i] ?? "";
  }
  return args;
}

async function runCase(workspaceRoot, testCase) {
  const workspace = new DraftWorkspace(workspaceRoot);
  const runId = await workspace.initRun();
  const tools = createWorkspaceTools(workspace, runId);
  const agent = new Agent({
    initialState: {
      systemPrompt: createSystemPrompt(runId),
      model: createOpenRouterModel(),
      thinkingLevel: "off",
      tools,
      messages: [],
    },
    toolExecution: getToolExecutionMode(),
  });

  const toolTrace = [];
  let assistantText = "";
  agent.subscribe((event) => {
    if (event.type === "tool_execution_start") toolTrace.push(event.toolName);
    if (event.type === "message_update" && event.assistantMessageEvent.type === "text_delta") {
      assistantText += event.assistantMessageEvent.delta;
    }
  });

  const turns = testCase.turns ?? [{ command: testCase.command, prompt: testCase.prompt }];
  const turnResults = [];
  for (let index = 0; index < turns.length; index += 1) {
    const turn = turns[index];
    const text =
      turn.command != null
        ? buildPrompt({ command: turn.command, prompt: turn.prompt ?? "" })
        : (turn.prompt ?? "");
    await agent.prompt(text);

    const changedFilesAfterTurn = await workspace.listDraftChanges(runId);
    turnResults.push({
      assistantText: assistantText.trim(),
      changedFiles: [...changedFilesAfterTurn],
    });
  }

  const changedFiles = await workspace.listDraftChanges(runId);
  const result = {
    id: testCase.id,
    runId,
    toolTrace,
    turnResults,
    changedFiles,
    assistantText: assistantText.trim(),
    passed: true,
    failures: [],
  };

  if (testCase.turnExpectations) {
    for (let index = 0; index < testCase.turnExpectations.length; index += 1) {
      const expectation = testCase.turnExpectations[index];
      if (!expectation) continue;
      const turnResult = turnResults[index];
      if (!turnResult) {
        result.passed = false;
        result.failures.push(`Missing turn result for turn ${index + 1}`);
        continue;
      }

      if (expectation.changedFilesExact) {
        const actual = JSON.stringify(turnResult.changedFiles.sort());
        const expected = JSON.stringify([...expectation.changedFilesExact].sort());
        if (actual !== expected) {
          result.passed = false;
          result.failures.push(
            `Turn ${index + 1} changed files mismatch. Expected ${expected}, got ${actual}`,
          );
        }
      }

      if (expectation.assistantMustContain) {
        for (const snippet of expectation.assistantMustContain) {
          if (!turnResult.assistantText.toLowerCase().includes(snippet.toLowerCase())) {
            result.passed = false;
            result.failures.push(`Turn ${index + 1} missing assistant snippet: ${snippet}`);
          }
        }
      }
    }
  }

  if (testCase.expectChangedFiles) {
    for (const expected of testCase.expectChangedFiles) {
      if (!changedFiles.includes(expected)) {
        result.passed = false;
        result.failures.push(`Missing changed file: ${expected}`);
      }
    }
  }

  if (testCase.expectChangedFilesAny) {
    const sawAny = testCase.expectChangedFilesAny.some((path) => changedFiles.includes(path));
    if (!sawAny) {
      result.passed = false;
      result.failures.push(
        `Expected one of changed files: ${testCase.expectChangedFilesAny.join(", ")}`,
      );
    }
  }

  if (testCase.expectContains) {
    for (const [path, snippets] of Object.entries(testCase.expectContains)) {
      const contents = await workspace.readFile(runId, path);
      for (const snippet of snippets) {
        if (!contents.toLowerCase().includes(snippet.toLowerCase())) {
          result.passed = false;
          result.failures.push(`Missing snippet in ${path}: ${snippet}`);
        }
      }
    }
  }

  if (testCase.expectContainsAny) {
    const entries = Object.entries(testCase.expectContainsAny);
    let sawAny = false;
    for (const [path, snippets] of entries) {
      const contents = await workspace.readFile(runId, path);
      if (snippets.some((snippet) => contents.toLowerCase().includes(snippet.toLowerCase()))) {
        sawAny = true;
        break;
      }
    }
    if (!sawAny) {
      result.passed = false;
      result.failures.push("Expected at least one final content match across expectContainsAny");
    }
  }

  await workspace.resetRun(runId);
  return result;
}

async function main() {
  if (!process.env.OPENROUTER_API_KEY) {
    throw new Error("OPENROUTER_API_KEY is not set");
  }

  const args = parseArgs(process.argv.slice(2));
  const workspaceRoot = resolve(__dirname, "..");
  const casesPath = resolve(__dirname, "cases.json");
  const allCases = JSON.parse(await readFile(casesPath, "utf8"));
  let cases =
    args.suite === "all" ? allCases : allCases.filter((testCase) => testCase.suite === args.suite);

  if (args.caseId) {
    cases = cases.filter((testCase) => testCase.id === args.caseId);
  }

  if (cases.length === 0) {
    throw new Error(
      args.caseId
        ? `No eval case found for suite=${args.suite} case=${args.caseId}`
        : `No eval cases found for suite: ${args.suite}`,
    );
  }

  const results = [];

  process.stdout.write(`Running suite: ${args.suite}${args.caseId ? ` case: ${args.caseId}` : ""}\n`);
  for (const testCase of cases) {
    process.stdout.write(`\n== ${testCase.id} ==\n`);
    const result = await runCase(workspaceRoot, testCase);
    results.push(result);
    process.stdout.write(`tools: ${result.toolTrace.join(", ")}\n`);
    process.stdout.write(`changed: ${result.changedFiles.join(", ") || "(none)"}\n`);
    process.stdout.write(`status: ${result.passed ? "PASS" : "FAIL"}\n`);
    if (!result.passed) {
      for (const failure of result.failures) {
        process.stdout.write(`- ${failure}\n`);
      }
    }
  }

  const passed = results.filter((result) => result.passed).length;
  process.stdout.write(`\n${passed}/${results.length} passed\n`);
  if (passed !== results.length) {
    process.exitCode = 1;
  }
}

main().catch((error) => {
  process.stderr.write(`${error.stack || error.message}\n`);
  process.exitCode = 1;
});
