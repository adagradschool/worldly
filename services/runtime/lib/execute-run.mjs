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
    await emit("status", { label: "Running pi ritual engine" });

    const tools = createWorkspaceTools(workspace);
    const model = createOpenRouterModel();
    const finalPrompt = buildPrompt({
      ritualType: bootstrap.run.ritualType,
      userIntent: userMessage ?? bootstrap.run.userIntent,
    });

    const agent = new Agent({
      initialState: {
        systemPrompt: createSystemPrompt(resolvedRunId),
        model,
        thinkingLevel: "off",
        tools,
        messages: [],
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

    await agent.prompt(finalPrompt);

    let changed = await workspace.listDraftChanges();
    if (changed.length === 0) {
      await emit("status", { label: "No draft change yet, retrying with explicit edit requirement" });

      await agent.prompt(
        [
          "You have not made any workspace edits yet.",
          "You must use tools to modify the workspace before you finish.",
          bootstrap.run.ritualType === "capture"
            ? "For capture, editing inbox.md is the acceptable default if nothing else is clearly better."
            : "Make the smallest concrete edit that satisfies the ritual.",
        ].join("\n"),
      );

      changed = await workspace.listDraftChanges();
    }

    if (changed.length === 0 && bootstrap.run.ritualType === "capture") {
      const applied = await ensureCaptureFallback(workspace, bootstrap.run.userIntent);
      if (applied) {
        changed = await workspace.listDraftChanges();
        toolsUsed.push("runtime_capture_fallback");
        if (!assistantText.trim()) {
          assistantText = "Captured the item in inbox.md.";
        }
      }
    }

    const diff = await workspace.diff();
    const proposal = await crud.submitProposal({
      runtimeToken,
      runId: resolvedRunId,
      files: workspace.payload.files,
      changedFiles: changed,
      summaryText: assistantText.trim() || "Draft proposal ready",
      review: {
        changedFiles: changed,
        diff: diff || null,
        toolsUsed,
      },
    });

    if (assistantText.trim()) {
      await emit("message_delta", { text: assistantText.trim() });
    }

    const proposalPayload = {
      changedFiles: changed,
      diff: diff || null,
      toolsUsed,
      assistantText: assistantText.trim() || null,
      changeSetId: proposal.changeSetId,
      proposedSnapshotId: proposal.proposedSnapshotId,
    };

    await emit("proposal_updated", proposalPayload);
    await crud.updateRunStatus({
      runtimeToken,
      runId: resolvedRunId,
      status: "awaiting_review",
      summaryText: assistantText.trim() || "Draft proposal ready",
    });
    if (typeof onEvent === "function") {
      await onEvent({
        eventType: "review_ready",
        payload: proposalPayload,
      });
    }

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
  } catch (error) {
    try {
      await crud.updateRunStatus({
        runtimeToken,
        runId: resolvedRunId,
        status: "failed",
        summaryText: error?.message || "runtime_failed",
      });
      await emit("run_failed", { message: error?.message || "runtime_failed" });
    } catch {}
    throw error;
  } finally {
    if (!keep) {
      await workspace.cleanup();
    }
  }
}
