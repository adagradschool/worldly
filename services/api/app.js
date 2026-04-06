"use strict";

const { getBearerToken, getClaims, json, parseJsonBody } = require("./lib/http");
const { normalizeProposalInput } = require("./lib/proposals");
const { normalizeRuntimeStatusInput } = require("./lib/runtime-runs");
const { normalizeRitualRunInput } = require("./lib/ritual-runs");

function notFound() {
  return json(404, { error: "not_found" });
}

function routeMatch(path, pattern) {
  const match = path.match(pattern);
  return match ? match[1] : null;
}

function createHandler(deps) {
  return async function handler(event) {
    try {
      const method = event.requestContext?.http?.method;
      const path = event.rawPath;
      const runtimeToken = getBearerToken(event);

      const runtimeBootstrapRunId = method === "GET" ? routeMatch(path, /^\/runtime\/runs\/([^/]+)\/bootstrap$/) : null;
      if (runtimeBootstrapRunId) {
        let runtimeClaims;
        try {
          runtimeClaims = deps.verifyRuntimeToken(runtimeToken);
        } catch (error) {
          if (error?.message === "invalid_runtime_token" || error?.message === "expired_runtime_token") {
            return json(401, { error: error.message });
          }
          throw error;
        }

        if (runtimeClaims.runId !== runtimeBootstrapRunId || runtimeClaims.scope !== "ritual:run") {
          return json(403, { error: "runtime_scope_mismatch" });
        }

        const bootstrap = await deps.getRuntimeBootstrap({
          userId: runtimeClaims.userId,
          runId: runtimeBootstrapRunId,
        });

        if (!bootstrap) {
          return notFound();
        }

        return json(200, {
          run: {
            id: bootstrap.id,
            userId: bootstrap.user_id,
            ritualType: bootstrap.ritual_type,
            surface: bootstrap.surface,
            entryMode: bootstrap.entry_mode,
            userIntent: bootstrap.user_intent,
            status: bootstrap.status,
            conversationArtifactId: bootstrap.conversation_artifact_id,
            startedAt: bootstrap.started_at,
          },
          baseSnapshot: bootstrap.base_snapshot_id
            ? {
                id: bootstrap.base_snapshot_id,
                objectKey: bootstrap.base_snapshot_object_key,
                sha256: bootstrap.base_snapshot_sha256,
              }
            : null,
        });
      }

      const runtimeRunId = (method === "POST" || method === "GET") ? routeMatch(path, /^\/runtime\/runs\/([^/]+)\/(events|status|proposal|accept|bootstrap)$/) : null;
      if (runtimeRunId) {
        let runtimeClaims;
        try {
          runtimeClaims = deps.verifyRuntimeToken(runtimeToken);
        } catch (error) {
          if (error?.message === "invalid_runtime_token" || error?.message === "expired_runtime_token") {
            return json(401, { error: error.message });
          }
          throw error;
        }

        if (runtimeClaims.runId !== runtimeRunId || runtimeClaims.scope !== "ritual:run") {
          return json(403, { error: "runtime_scope_mismatch" });
        }

        if (method === "GET" && path.endsWith("/events")) {
          const events = await deps.getRunEvents({ userId: runtimeClaims.userId, runId: runtimeRunId });
          return json(200, { runId: runtimeRunId, events });
        }

        if (path.endsWith("/events")) {
          const body = parseJsonBody(event);
          if (typeof body.eventType !== "string" || !body.eventType.trim()) {
            return json(400, { error: "invalid_event_type" });
          }

          const appended = await deps.appendRunEvent({
            userId: runtimeClaims.userId,
            runId: runtimeRunId,
            eventType: body.eventType.trim(),
            payload: typeof body.payload === "object" && body.payload !== null ? body.payload : {},
          });

          if (!appended) {
            return notFound();
          }

          return json(201, {
            id: appended.id,
            sequenceNum: appended.sequence_num,
            eventType: appended.event_type,
            payload: appended.payload_json,
            createdAt: appended.created_at,
          });
        }

        if (path.endsWith("/proposal")) {
          const proposalInput = normalizeProposalInput(parseJsonBody(event));
          const submitted = await deps.submitProposal({
            userId: runtimeClaims.userId,
            runId: runtimeRunId,
            ...proposalInput,
          });

          if (!submitted) {
            return notFound();
          }

          return json(201, submitted);
        }

        if (path.endsWith("/accept")) {
          const body = parseJsonBody(event);
          if (!body.changeSetId) return json(400, { error: "missing_change_set_id" });
          try {
            const result = await deps.acceptChangeSet({ userId: runtimeClaims.userId, changeSetId: body.changeSetId });
            if (!result) return notFound();
            return json(200, result);
          } catch (acceptError) {
            console.error("accept_error", acceptError?.message, acceptError?.stack);
            return json(500, { error: "accept_failed", detail: acceptError?.message });
          }
        }

        const statusInput = normalizeRuntimeStatusInput(parseJsonBody(event));
        const updated = await deps.updateRunStatus({
          userId: runtimeClaims.userId,
          runId: runtimeRunId,
          ...statusInput,
        });

        if (!updated) {
          return notFound();
        }

        return json(200, {
          id: updated.id,
          status: updated.status,
          summaryText: updated.summary_text,
          completedAt: updated.completed_at,
          updatedAt: updated.updated_at,
        });
      }

      if (method === "GET" && path === "/health") {
        return json(200, {
          ok: true,
          service: "worldly-crud",
          stage: deps.stage,
        });
      }

      const claims = getClaims(event);
      const isProtectedRoute =
        (method === "GET" && (path === "/me" || path === "/state/home" || path === "/state/projects" || path === "/state/history" || path === "/state/journal")) ||
        (method === "POST" && (path === "/ritual-runs" || path === "/state/restore" || path === "/state/artifact")) ||
        (method === "GET" && /^\/ritual-runs\/[^/]+$/.test(path)) ||
        (method === "GET" && /^\/ritual-runs\/[^/]+\/events$/.test(path)) ||
        (method === "POST" && /^\/staged-change-sets\/[^/]+\/(accept|reset)$/.test(path));

      if (isProtectedRoute && !claims?.sub) {
        return json(401, { error: "unauthorized" });
      }

      if (method === "GET" && path === "/me") {
        const user = await deps.ensureUser(claims);
        return json(200, {
          id: user.id,
          email: user.email,
          displayName: user.display_name,
          timezone: user.timezone,
          authProvider: "cognito",
          authSubject: claims.sub,
          emailVerified: claims.email_verified === "true" || claims.email_verified === true,
        });
      }

      if (method === "GET" && path === "/state/home") {
        const user = await deps.ensureUser(claims);
        const state = await deps.getHomeState({ userId: user.id });
        return json(200, state);
      }

      if (method === "GET" && path === "/state/projects") {
        const user = await deps.ensureUser(claims);
        const state = await deps.getProjectsState({ userId: user.id });
        return json(200, state);
      }

      if (method === "GET" && path === "/state/history") {
        const user = await deps.ensureUser(claims);
        const state = await deps.getHistoryState({ userId: user.id });
        return json(200, state);
      }

      if (method === "GET" && path === "/state/journal") {
        const user = await deps.ensureUser(claims);
        const state = await deps.getJournalState({ userId: user.id });
        return json(200, state);
      }

      if (method === "POST" && path === "/state/artifact") {
        const body = parseJsonBody(event);
        if (!body.slug || typeof body.content !== "string") return json(400, { error: "missing_slug_or_content" });
        const user = await deps.ensureUser(claims);
        const result = await deps.updateArtifact({ userId: user.id, slug: body.slug, content: body.content });
        if (!result) return notFound();
        return json(200, result);
      }

      if (method === "POST" && path === "/state/restore") {
        const body = parseJsonBody(event);
        if (!body.snapshotId) return json(400, { error: "missing_snapshot_id" });
        const user = await deps.ensureUser(claims);
        const result = await deps.restoreSnapshot({ userId: user.id, snapshotId: body.snapshotId });
        if (!result) return notFound();
        return json(200, result);
      }

      if (method === "POST" && path === "/ritual-runs") {
        const body = parseJsonBody(event);
        const user = await deps.ensureUser(claims);
        const runInput = normalizeRitualRunInput(body);
        const run = await deps.createRitualRun({
          userId: user.id,
          ...runInput,
        });
        const now = Math.floor(Date.now() / 1000);
        const runtimeToken = deps.createRuntimeToken({
          iss: "worldly-crud",
          sub: claims.sub,
          userId: user.id,
          email: claims.email ?? null,
          runId: run.id,
          scope: "ritual:run",
          iat: now,
          exp: now + 15 * 60,
        });

        return json(201, {
          runId: run.id,
          ritualType: run.ritual_type,
          status: run.status,
          runtimeToken,
          runtimeSessionId: run.id,
        });
      }

      if (method === "GET") {
        const eventsRunId = routeMatch(path, /^\/ritual-runs\/([^/]+)\/events$/);
        if (eventsRunId) {
          const user = await deps.ensureUser(claims);
          const events = await deps.getRunEvents({ userId: user.id, runId: eventsRunId });
          return json(200, {
            runId: eventsRunId,
            events: events.map((event) => ({
              id: event.id,
              sequenceNum: event.sequence_num,
              eventType: event.event_type,
              payload: event.payload_json,
              createdAt: event.created_at,
            })),
          });
        }

        const runId = routeMatch(path, /^\/ritual-runs\/([^/]+)$/);
        if (runId) {
          const user = await deps.ensureUser(claims);
          const run = await deps.getRitualRunById({ userId: user.id, runId });
          if (!run) {
            return notFound();
          }
          return json(200, {
            id: run.id,
            userId: run.user_id,
            ritualType: run.ritual_type,
            surface: run.surface,
            entryMode: run.entry_mode,
            userIntent: run.user_intent,
            status: run.status,
            startedAt: run.started_at,
            completedAt: run.completed_at,
            summaryText: run.summary_text,
          });
        }
      }

      if (method === "POST") {
        const acceptChangeSetId = routeMatch(path, /^\/staged-change-sets\/([^/]+)\/accept$/);
        if (acceptChangeSetId) {
          const user = await deps.ensureUser(claims);
          const result = await deps.acceptChangeSet({ userId: user.id, changeSetId: acceptChangeSetId });
          if (!result) {
            return notFound();
          }
          return json(200, {
            changeSetId: result.id,
            ritualRunId: result.ritual_run_id,
            status: result.status,
            commitId: result.commit_id ?? null,
            acceptedSnapshotId: result.accepted_snapshot_id ?? null,
            updatedAt: result.updated_at,
          });
        }

        const resetChangeSetId = routeMatch(path, /^\/staged-change-sets\/([^/]+)\/reset$/);
        if (resetChangeSetId) {
          const user = await deps.ensureUser(claims);
          const result = await deps.resetChangeSet({ userId: user.id, changeSetId: resetChangeSetId });
          if (!result) {
            return notFound();
          }
          return json(200, {
            changeSetId: result.id,
            ritualRunId: result.ritual_run_id,
            status: result.status,
            updatedAt: result.updated_at,
          });
        }
      }

      return notFound();
    } catch (error) {
      if (error?.message === "invalid_json") {
        return json(400, { error: "invalid_json" });
      }
      if (
        error?.message === "invalid_ritual_type" ||
        error?.message === "invalid_entry_mode" ||
        error?.message === "invalid_surface"
      ) {
        return json(400, { error: error.message });
      }
      if (error?.message === "invalid_change_set_status") {
        return json(409, { error: error.message });
      }
      if (error?.message === "invalid_runtime_status") {
        return json(400, { error: error.message });
      }
      if (
        error?.message === "invalid_proposal_body" ||
        error?.message === "invalid_proposal_files" ||
        error?.message === "invalid_proposal_changed_files"
      ) {
        return json(400, { error: error.message });
      }

      console.error("worldly-crud error", {
        message: error?.message,
        stack: error?.stack,
        name: error?.name,
      });
      return json(500, { error: "internal_error" });
    }
  };
}

module.exports = {
  createHandler,
};
