"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const {
  buildInitialWorkspacePlan,
  createWorkspaceBootstrapService,
  sha256Hex,
} = require("../lib/workspace-bootstrap");

test("buildInitialWorkspacePlan creates default singleton files", () => {
  let idCounter = 0;
  const plan = buildInitialWorkspacePlan({
    userId: "user-123",
    generateId: () => `id-${++idCounter}`,
  });

  assert.equal(plan.snapshot.id, "id-1");
  assert.equal(plan.commit.id, "id-2");
  assert.deepEqual(
    plan.artifacts.map((artifact) => artifact.slug),
    ["today", "inbox", "preferences"],
  );
  assert.deepEqual(plan.snapshot.payload.files, {
    "today.md": "# Today\n\n",
    "inbox.md": "# Inbox\n\n",
    "preferences.md": "# Preferences\n\n",
  });
  assert.equal(plan.snapshot.snapshotSha256, sha256Hex(JSON.stringify(plan.snapshot.payload)));
});

test("ensureDefaultWorkspace is a no-op when user already has an accepted snapshot", async () => {
  const executedSql = [];
  const objectStoreCalls = [];
  const db = {
    dbParameter: (name, value) => ({ name, value }),
    executeStatement: async (sql) => {
      executedSql.push(sql);
      return {
        columnMetadata: [{ name: "current_accepted_snapshot_id" }],
        records: [[{ stringValue: "snap-1" }]],
      };
    },
    firstRecordAsObject: (response) => ({
      current_accepted_snapshot_id: response.records[0][0].stringValue,
    }),
    withTransaction: async () => {
      throw new Error("should_not_start_transaction");
    },
  };
  const service = createWorkspaceBootstrapService(db, {
    putJson: async (...args) => objectStoreCalls.push(["putJson", ...args]),
    putText: async (...args) => objectStoreCalls.push(["putText", ...args]),
  });

  const result = await service.ensureDefaultWorkspace({ userId: "user-1" });

  assert.deepEqual(result, {
    currentAcceptedSnapshotId: "snap-1",
    bootstrapped: false,
  });
  assert.equal(executedSql.length, 1);
  assert.deepEqual(objectStoreCalls, []);
});
