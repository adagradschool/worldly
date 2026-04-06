"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const { createHandler } = require("../app");
const { createRuntimeToken } = require("../lib/runtime-token");
const { normalizeRitualRunInput } = require("../lib/ritual-runs");

function makeEvent({ method = "GET", path = "/", body, claims } = {}) {
  return {
    rawPath: path,
    body,
    requestContext: {
      http: { method },
      authorizer: claims ? { jwt: { claims } } : undefined,
    },
  };
}

function createDeps(overrides = {}) {
  return {
    stage: "test",
    ensureUser: async () => ({
      id: "user-1",
      email: "user@example.com",
      display_name: "User",
      timezone: "America/New_York",
    }),
    createRitualRun: async ({ ritualType, surface, entryMode, userIntent }) => ({
      id: "run-1",
      ritual_type: ritualType,
      surface,
      entry_mode: entryMode,
      user_intent: userIntent,
      status: "running",
    }),
    getRitualRunById: async ({ runId }) => ({
      id: runId,
      user_id: "user-1",
      ritual_type: "start",
      surface: "home",
      entry_mode: "button",
      user_intent: "Start my day",
      status: "running",
      started_at: "2026-04-03T00:00:00Z",
      completed_at: null,
      summary_text: null,
    }),
    getHomeState: async () => ({
      today: null,
      inbox: null,
      preferences: null,
      activeRun: null,
    }),
    getRunEvents: async () => [],
    appendRunEvent: async ({ eventType, payload }) => ({
      id: "evt-1",
      sequence_num: 1,
      event_type: eventType,
      payload_json: payload,
      created_at: "2026-04-03T00:00:00Z",
    }),
    getRuntimeBootstrap: async ({ runId }) => ({
      id: runId,
      user_id: "user-1",
      ritual_type: "start",
      surface: "home",
      entry_mode: "button",
      user_intent: "Start my day",
      status: "running",
      conversation_artifact_id: null,
      started_at: "2026-04-03T00:00:00Z",
      base_snapshot_id: "snap-1",
      base_snapshot_object_key: "users/user-1/snapshots/snap-1.json",
      base_snapshot_sha256: "abc123",
    }),
    submitProposal: async () => ({
      changeSetId: "change-1",
      proposedSnapshotId: "snap-2",
    }),
    acceptChangeSet: async ({ changeSetId }) => ({
      id: changeSetId,
      ritual_run_id: "run-1",
      status: "accepted",
      updated_at: "2026-04-03T00:00:00Z",
    }),
    resetChangeSet: async ({ changeSetId }) => ({
      id: changeSetId,
      ritual_run_id: "run-1",
      status: "reset",
      updated_at: "2026-04-03T00:00:00Z",
    }),
    updateRunStatus: async ({ runId, status, summaryText }) => ({
      id: runId,
      status,
      summary_text: summaryText,
      completed_at: status === "failed" ? "2026-04-03T00:00:00Z" : null,
      updated_at: "2026-04-03T00:00:00Z",
    }),
    createRuntimeToken: () => "runtime-token",
    verifyRuntimeToken: () => ({
      runId: "run-1",
      userId: "user-1",
      scope: "ritual:run",
    }),
    ...overrides,
  };
}

test("normalizeRitualRunInput defaults to capture/home/freeform", () => {
  assert.deepEqual(normalizeRitualRunInput({}), {
    ritualType: "capture",
    entryMode: "freeform",
    surface: "home",
    userIntent: null,
  });
});

test("normalizeRitualRunInput rejects invalid ritual type", () => {
  assert.throws(() => normalizeRitualRunInput({ ritualType: "bogus" }), /invalid_ritual_type/);
});

test("GET /me returns persisted user shape", async () => {
  const handler = createHandler(createDeps());
  const response = await handler(
    makeEvent({
      method: "GET",
      path: "/me",
      claims: { sub: "sub-1", email: "user@example.com", email_verified: true },
    }),
  );

  assert.equal(response.statusCode, 200);
  const body = JSON.parse(response.body);
  assert.equal(body.id, "user-1");
  assert.equal(body.authSubject, "sub-1");
});

test("POST /ritual-runs validates input and returns token", async () => {
  const handler = createHandler(createDeps());
  const response = await handler(
    makeEvent({
      method: "POST",
      path: "/ritual-runs",
      body: JSON.stringify({
        ritualType: "weekly",
        entryMode: "button",
        surface: "home",
        userIntent: "Review my week",
      }),
      claims: { sub: "sub-1", email: "user@example.com", email_verified: true },
    }),
  );

  assert.equal(response.statusCode, 201);
  const body = JSON.parse(response.body);
  assert.equal(body.runId, "run-1");
  assert.equal(body.ritualType, "weekly");
  assert.equal(body.runtimeToken, "runtime-token");
  assert.equal(body.runtimeSessionId, "run-1");
});

test("GET /ritual-runs/:id returns run detail", async () => {
  const handler = createHandler(createDeps());
  const response = await handler(
    makeEvent({
      method: "GET",
      path: "/ritual-runs/run-123",
      claims: { sub: "sub-1", email: "user@example.com", email_verified: true },
    }),
  );

  assert.equal(response.statusCode, 200);
  const body = JSON.parse(response.body);
  assert.equal(body.id, "run-123");
  assert.equal(body.ritualType, "start");
});

test("GET /state/home returns current state contract", async () => {
  const handler = createHandler(
    createDeps({
      getHomeState: async () => ({
        today: { slug: "today", content: "# Today" },
        inbox: null,
        preferences: null,
        activeRun: { id: "run-1", ritualType: "weekly", status: "running" },
      }),
    }),
  );

  const response = await handler(
    makeEvent({
      method: "GET",
      path: "/state/home",
      claims: { sub: "sub-1", email: "user@example.com", email_verified: true },
    }),
  );

  assert.equal(response.statusCode, 200);
  const body = JSON.parse(response.body);
  assert.equal(body.today.slug, "today");
  assert.equal(body.activeRun.ritualType, "weekly");
});

test("GET /ritual-runs/:id/events returns event contract", async () => {
  const handler = createHandler(
    createDeps({
      getRunEvents: async () => [
        {
          id: "evt-1",
          sequence_num: 1,
          event_type: "status",
          payload_json: { label: "Reading inbox" },
          created_at: "2026-04-03T00:00:00Z",
        },
      ],
    }),
  );

  const response = await handler(
    makeEvent({
      method: "GET",
      path: "/ritual-runs/run-123/events",
      claims: { sub: "sub-1", email: "user@example.com", email_verified: true },
    }),
  );

  assert.equal(response.statusCode, 200);
  const body = JSON.parse(response.body);
  assert.equal(body.runId, "run-123");
  assert.equal(body.events[0].eventType, "status");
});

test("POST /staged-change-sets/:id/accept returns transition contract", async () => {
  const handler = createHandler(createDeps());
  const response = await handler(
    makeEvent({
      method: "POST",
      path: "/staged-change-sets/change-1/accept",
      claims: { sub: "sub-1", email: "user@example.com", email_verified: true },
    }),
  );

  assert.equal(response.statusCode, 200);
  const body = JSON.parse(response.body);
  assert.equal(body.changeSetId, "change-1");
  assert.equal(body.status, "accepted");
});

test("GET /runtime/runs/:id/bootstrap returns runtime bootstrap contract", async () => {
  const token = createRuntimeToken(
    {
      iss: "worldly-crud",
      sub: "sub-1",
      userId: "user-1",
      runId: "run-1",
      scope: "ritual:run",
      iat: Math.floor(Date.now() / 1000),
      exp: Math.floor(Date.now() / 1000) + 300,
    },
    "worldly-dev-runtime-secret",
  );
  const handler = createHandler(createDeps());
  const response = await handler({
    ...makeEvent({
      method: "GET",
      path: "/runtime/runs/run-1/bootstrap",
      claims: null,
    }),
    headers: {
      authorization: `Bearer ${token}`,
    },
  });

  assert.equal(response.statusCode, 200);
  const body = JSON.parse(response.body);
  assert.equal(body.run.id, "run-1");
  assert.equal(body.baseSnapshot.objectKey, "users/user-1/snapshots/snap-1.json");
});

test("POST /runtime/runs/:id/events appends an event", async () => {
  const token = createRuntimeToken(
    {
      iss: "worldly-crud",
      sub: "sub-1",
      userId: "user-1",
      runId: "run-1",
      scope: "ritual:run",
      iat: Math.floor(Date.now() / 1000),
      exp: Math.floor(Date.now() / 1000) + 300,
    },
    "worldly-dev-runtime-secret",
  );
  const handler = createHandler(createDeps());
  const response = await handler({
    ...makeEvent({
      method: "POST",
      path: "/runtime/runs/run-1/events",
      body: JSON.stringify({
        eventType: "status",
        payload: { label: "Reading inbox" },
      }),
      claims: null,
    }),
    headers: {
      authorization: `Bearer ${token}`,
    },
  });

  assert.equal(response.statusCode, 201);
  const body = JSON.parse(response.body);
  assert.equal(body.eventType, "status");
  assert.equal(body.payload.label, "Reading inbox");
});

test("POST /runtime/runs/:id/status updates runtime-visible status", async () => {
  const token = createRuntimeToken(
    {
      iss: "worldly-crud",
      sub: "sub-1",
      userId: "user-1",
      runId: "run-1",
      scope: "ritual:run",
      iat: Math.floor(Date.now() / 1000),
      exp: Math.floor(Date.now() / 1000) + 300,
    },
    "worldly-dev-runtime-secret",
  );
  const handler = createHandler(createDeps());
  const response = await handler({
    ...makeEvent({
      method: "POST",
      path: "/runtime/runs/run-1/status",
      body: JSON.stringify({
        status: "awaiting_review",
        summaryText: "Plan ready",
      }),
      claims: null,
    }),
    headers: {
      authorization: `Bearer ${token}`,
    },
  });

  assert.equal(response.statusCode, 200);
  const body = JSON.parse(response.body);
  assert.equal(body.status, "awaiting_review");
  assert.equal(body.summaryText, "Plan ready");
});

test("POST /runtime/runs/:id/accept auto-accepts a change set", async () => {
  const token = createRuntimeToken(
    {
      iss: "worldly-crud",
      sub: "sub-1",
      userId: "user-1",
      runId: "run-1",
      scope: "ritual:run",
      iat: Math.floor(Date.now() / 1000),
      exp: Math.floor(Date.now() / 1000) + 300,
    },
    "worldly-dev-runtime-secret",
  );
  const handler = createHandler(createDeps());
  const response = await handler({
    ...makeEvent({
      method: "POST",
      path: "/runtime/runs/run-1/accept",
      body: JSON.stringify({ changeSetId: "change-1" }),
      claims: null,
    }),
    headers: {
      authorization: `Bearer ${token}`,
    },
  });

  assert.equal(response.statusCode, 200);
  const body = JSON.parse(response.body);
  assert.equal(body.id, "change-1");
  assert.equal(body.status, "accepted");
});

test("GET /runtime/runs/:id/events returns events via runtime token", async () => {
  const token = createRuntimeToken(
    {
      iss: "worldly-crud",
      sub: "sub-1",
      userId: "user-1",
      runId: "run-1",
      scope: "ritual:run",
      iat: Math.floor(Date.now() / 1000),
      exp: Math.floor(Date.now() / 1000) + 300,
    },
    "worldly-dev-runtime-secret",
  );
  const handler = createHandler(
    createDeps({
      getRunEvents: async () => [
        {
          id: "evt-1",
          sequence_num: 1,
          event_type: "user_message",
          payload_json: { content: "Hello" },
          created_at: "2026-04-03T00:00:00Z",
        },
      ],
    }),
  );
  const response = await handler({
    ...makeEvent({
      method: "GET",
      path: "/runtime/runs/run-1/events",
      claims: null,
    }),
    headers: {
      authorization: `Bearer ${token}`,
    },
  });

  assert.equal(response.statusCode, 200);
  const body = JSON.parse(response.body);
  assert.equal(body.runId, "run-1");
  assert.equal(body.events.length, 1);
  assert.equal(body.events[0].event_type, "user_message");
});

test("POST /runtime/runs/:id/proposal persists a proposal contract", async () => {
  const token = createRuntimeToken(
    {
      iss: "worldly-crud",
      sub: "sub-1",
      userId: "user-1",
      runId: "run-1",
      scope: "ritual:run",
      iat: Math.floor(Date.now() / 1000),
      exp: Math.floor(Date.now() / 1000) + 300,
    },
    "worldly-dev-runtime-secret",
  );
  const handler = createHandler(createDeps());
  const response = await handler({
    ...makeEvent({
      method: "POST",
      path: "/runtime/runs/run-1/proposal",
      body: JSON.stringify({
        files: {
          "inbox.md": "# Inbox\n\n- Call landlord tomorrow morning about the lease\n",
        },
        changedFiles: ["inbox.md"],
        summaryText: "Captured landlord follow-up",
        review: {
          changedFiles: ["inbox.md"],
        },
      }),
      claims: null,
    }),
    headers: {
      authorization: `Bearer ${token}`,
    },
  });

  assert.equal(response.statusCode, 201);
  const body = JSON.parse(response.body);
  assert.equal(body.changeSetId, "change-1");
  assert.equal(body.proposedSnapshotId, "snap-2");
});
