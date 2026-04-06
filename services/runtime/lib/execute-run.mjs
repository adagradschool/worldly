import process from "node:process";

import { Agent } from "@mariozechner/pi-agent-core";

import { createOpenRouterModel, createSystemPrompt, getToolExecutionMode } from "./agent-config.mjs";
import { createCrudClient } from "./crud-client.mjs";
import { createObjectStore } from "./object-store.mjs";
import { createWorkspaceTools } from "./pi-tools.mjs";
import { buildPrompt } from "./ritual-prompts.mjs";
import { decodeRuntimeTokenUnsafe } from "./runtime-token.mjs";
import { hydrateSnapshotWorkspace } from "./snapshot-workspace.mjs";
import { WORLDLY_WORKSPACE_GUIDE } from "./workspace-guide.mjs";

function toInboxBullet(text) {
  const cleaned = String(text || "")
    .trim()
    .replace(/\s+/g, " ");
  if (!cleaned) {
    return null;
  }
  const withoutLeadingBullet = cleaned.replace(/^[-*]\s*/, "");
  return `- ${withoutLeadingBullet}`;
}

async function ensureCaptureFallback(workspace, userIntent) {
  const bullet = toInboxBullet(userIntent);
  if (!bullet) {
    return false;
  }

  let inbox = "";
  try {
    inbox = await workspace.readFile("inbox.md");
  } catch {
    inbox = "# Inbox\n\n";
  }

  const normalized = inbox.endsWith("\n") ? inbox : `${inbox}\n`;
  const next = normalized.trimEnd() ? `${normalized}${bullet}\n` : `${bullet}\n`;
  await workspace.writeFile("inbox.md", next);
  return true;
}

async function resolveOpenRouterApiKey(resolveSecretString) {
  const secretId = process.env.OPENROUTER_API_KEY_SECRET_ID;
  if (secretId) {
    const secretString = await resolveSecretString(secretId);
    process.env.OPENROUTER_API_KEY = secretString;
    return secretString;
  }

  if (process.env.OPENROUTER_API_KEY) {
    return process.env.OPENROUTER_API_KEY;
  }

  throw new Error("OPENROUTER_API_KEY or OPENROUTER_API_KEY_SECRET_ID must be set");
}

export async function executeRun({
  runtimeToken,
  runId,
  keep = false,
  userMessage = null,
  baseUrl = process.env.AGENT_RUNTIME_CRUD_BASE_URL || process.env.NEXT_PUBLIC_API_BASE_URL,
  bucket = process.env.SNAPSHOT_BUCKET_NAME,
  resolveSecretString,
  onEvent,
}) {
  if (!runtimeToken) throw new Error("Missing runtimeToken");
  if (!baseUrl) throw new Error("AGENT_RUNTIME_CRUD_BASE_URL or NEXT_PUBLIC_API_BASE_URL is not set");
  if (!bucket) throw new Error("SNAPSHOT_BUCKET_NAME is not set");
  if (typeof resolveSecretString !== "function") {
    throw new Error("resolveSecretString must be provided");
  }

  await resolveOpenRouterApiKey(resolveSecretString);

  const tokenPayload = decodeRuntimeTokenUnsafe(runtimeToken);
  const resolvedRunId = runId || tokenPayload.runId;
  const crud = createCrudClient({ baseUrl });
  const objectStore = createObjectStore({
    region: process.env.AWS_REGION || process.env.AWS_DEFAULT_REGION || "us-east-1",
  });

  async function emit(eventType, payload) {
    await crud.appendRunEvent({
      runtimeToken,
      runId: resolvedRunId,
      eventType,
      payload,
    });
    if (typeof onEvent === "function") {
      await onEvent({ eventType, payload });
    }
  }

  await emit("status", { label: "Hydrating accepted workspace" });

  const bootstrap = await crud.getRuntimeBootstrap({
    runtimeToken,
    runId: resolvedRunId,
  });

  const workspace = bootstrap.baseSnapshot
    ? await hydrateSnapshotWorkspace({
        bucket,
        objectStore,
        objectKey: bootstrap.baseSnapshot.objectKey,
        extraFiles: {
          "WORLDLY.md": WORLDLY_WORKSPACE_GUIDE,
        },
      })
    : null;

  if (!workspace) {
    throw new Error("base_snapshot_missing");
  }

  try {
    // Persist user follow-up message for conversation history (DB only, not SSE — frontend already shows it)
    if (userMessage && userMessage !== bootstrap.run.userIntent) {
      await crud.appendRunEvent({
        runtimeToken,
        runId: resolvedRunId,
        eventType: "user_message_sent",
        payload: { content: userMessage },
      });
    }

    await emit("status", { label: "Running pi ritual engine" });

    const tools = createWorkspaceTools(workspace, { emit });
    const model = createOpenRouterModel();

    const isFollowUp = userMessage && userMessage !== bootstrap.run.userIntent;
    let priorMessages = [];

    if (isFollowUp) {
      // Restore full agent message history from the last saved snapshot
      try {
        const eventsResponse = await crud.getRunEvents({ runtimeToken, runId: resolvedRunId });
        const events = eventsResponse?.events ?? [];
        const lastSnapshot = [...events].reverse().find((e) => e.event_type === "agent_messages_snapshot");
        const snapshotPayload = lastSnapshot?.payload_json ?? lastSnapshot?.payload;
        if (snapshotPayload?.messages) {
          priorMessages = snapshotPayload.messages;
          console.log("[runtime] restored agent messages snapshot", { count: priorMessages.length });
        }
      } catch (historyError) {
        console.error("[runtime] failed to restore history", historyError?.message);
      }
    }

    const finalPrompt = isFollowUp
      ? userMessage
      : buildPrompt({
          ritualType: bootstrap.run.ritualType,
          userIntent: userMessage ?? bootstrap.run.userIntent,
        });

    const agent = new Agent({
      initialState: {
        systemPrompt: createSystemPrompt(resolvedRunId),
        model,
        thinkingLevel: "off",
        tools,
        messages: priorMessages,
      },
      toolExecution: getToolExecutionMode(),
    });

    let assistantText = "";
    const toolsUsed = [];
    agent.subscribe((event) => {
      if (event.type === "message_update" && event.assistantMessageEvent.type === "text_delta") {
        assistantText += event.assistantMessageEvent.delta;
      }
      if (event.type === "tool_execution_start") {
        toolsUsed.push(event.toolName);
      }
    });

    console.log("[runtime] prompting agent", { ritualType: bootstrap.run.ritualType, isFollowUp, promptLength: finalPrompt.length, priorMessageCount: priorMessages.length });

    await agent.prompt(finalPrompt);

    // Save full agent message history for next turn
    try {
      await crud.appendRunEvent({
        runtimeToken,
        runId: resolvedRunId,
        eventType: "agent_messages_snapshot",
        payload: { messages: agent.state.messages },
      });
      console.log("[runtime] saved agent messages snapshot", { count: agent.state.messages.length });
    } catch (snapshotError) {
      console.error("[runtime] failed to save messages snapshot", snapshotError?.message);
    }

    console.log("[runtime] agent prompt complete", { assistantTextLength: assistantText.length, toolsUsed: [...toolsUsed] });

    // Fallback: if the model produced text but never called send_message, emit it
    if (assistantText.trim() && !toolsUsed.includes("send_message")) {
      console.log("[runtime] fallback: emitting assistantText as user_message", { length: assistantText.trim().length });
      await emit("user_message", { content: assistantText.trim() });
    }

    const changed = await workspace.listDraftChanges();
    console.log("[runtime] draft changes", { count: changed.length, files: changed });

    if (changed.length > 0) {
      const diff = await workspace.diff();
      // Build current file snapshot from disk (not the stale baseline)
      const currentFiles = {};
      for (const filePath of await workspace.listFiles()) {
        currentFiles[filePath] = await workspace.readFile(filePath);
      }
      const proposal = await crud.submitProposal({
        runtimeToken,
        runId: resolvedRunId,
        files: currentFiles,
        changedFiles: changed,
        summaryText: assistantText.trim() || "Draft proposal ready",
        review: {
          changedFiles: changed,
          diff: diff || null,
          toolsUsed,
        },
      });

      // Auto-accept the proposal — confirmation happens conversationally before edits
      console.log("[runtime] auto-accepting change set", proposal.changeSetId);
      await crud.acceptChangeSet({
        runtimeToken,
        runId: resolvedRunId,
        changeSetId: proposal.changeSetId,
      });

      await emit("changes_accepted", {
        changedFiles: changed,
        changeSetId: proposal.changeSetId,
      });

      return {
        runId: resolvedRunId,
        ritualType: bootstrap.run.ritualType,
        changedFiles: changed,
        diff,
        assistantText: assistantText.trim() || null,
        changeSetId: proposal.changeSetId,
        proposedSnapshotId: proposal.proposedSnapshotId,
        workspaceRoot: workspace.rootDir,
      };
    }

    // No workspace changes — conversational turn, keep run open
    await crud.updateRunStatus({
      runtimeToken,
      runId: resolvedRunId,
      status: "awaiting_input",
      summaryText: assistantText.trim() || "Waiting for user input",
    });

    return {
      runId: resolvedRunId,
      ritualType: bootstrap.run.ritualType,
      changedFiles: [],
      diff: null,
      assistantText: assistantText.trim() || null,
      workspaceRoot: workspace.rootDir,
    };
  } catch (error) {
    console.error("[runtime] execution failed", error?.message, error?.stack);
    try {
      await crud.updateRunStatus({
        runtimeToken,
        runId: resolvedRunId,
        status: "failed",
        summaryText: error?.message || "runtime_failed",
      });
      await emit("run_failed", { message: error?.message || "runtime_failed" });
    } catch (inner) {
      console.error("[runtime] failed to report failure", inner?.message);
    }
    throw error;
  } finally {
    if (!keep) {
      await workspace.cleanup();
    }
  }
}
