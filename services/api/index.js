"use strict";

const { createHandler } = require("./app");
const { createDataApi } = require("./lib/data-api");
const { createChangeSetsService } = require("./lib/change-sets");
const { createEventsService } = require("./lib/events");
const { createObjectStore } = require("./lib/object-store");
const { createProposalsService } = require("./lib/proposals");
const { createRuntimeRunsService } = require("./lib/runtime-runs");
const { createRitualRunsService } = require("./lib/ritual-runs");
const { createStateService } = require("./lib/state");
const { createRuntimeToken, verifyRuntimeToken } = require("./lib/runtime-token");
const { createUsersService } = require("./lib/users");
const { createWorkspaceBootstrapService } = require("./lib/workspace-bootstrap");

const db = createDataApi({
  resourceArn: process.env.DATABASE_CLUSTER_ARN,
  secretArn: process.env.DATABASE_SECRET_ARN,
  database: process.env.DATABASE_NAME || "worldly",
  region: process.env.AWS_REGION || process.env.AWS_DEFAULT_REGION || "us-east-1",
});

const objectStore = createObjectStore({
  bucket: process.env.SNAPSHOT_BUCKET_NAME,
  region: process.env.AWS_REGION || process.env.AWS_DEFAULT_REGION || "us-east-1",
});

const workspaceBootstrap = createWorkspaceBootstrapService(db, objectStore);
const users = createUsersService(db, workspaceBootstrap);
const ritualRuns = createRitualRunsService(db);
const state = createStateService(db);
const events = createEventsService(db);
const changeSets = createChangeSetsService(db);
const runtimeRuns = createRuntimeRunsService(db);
const proposals = createProposalsService(db, objectStore);

exports.handler = createHandler({
  stage: process.env.WORLDLY_STAGE ?? "unknown",
  ensureUser: users.ensureUser,
  createRitualRun: ritualRuns.createRitualRun,
  getRitualRunById: ritualRuns.getRitualRunById,
  getHomeState: state.getHomeState,
  getProjectsState: state.getProjectsState,
  getHistoryState: state.getHistoryState,
  getJournalState: state.getJournalState,
  restoreSnapshot: state.restoreSnapshot,
  updateArtifact: state.updateArtifact,
  getRunEvents: events.getRunEvents,
  appendRunEvent: events.appendRunEvent,
  getRuntimeBootstrap: runtimeRuns.getRuntimeBootstrap,
  submitProposal: proposals.submitProposal,
  acceptChangeSet: changeSets.acceptChangeSet,
  resetChangeSet: changeSets.resetChangeSet,
  updateRunStatus: runtimeRuns.updateRunStatus,
  createRuntimeToken: (payload) =>
    createRuntimeToken(payload, process.env.WORLDLY_RUNTIME_TOKEN_SECRET ?? "worldly-dev-runtime-secret"),
  verifyRuntimeToken: (token) =>
    verifyRuntimeToken(token, process.env.WORLDLY_RUNTIME_TOKEN_SECRET ?? "worldly-dev-runtime-secret"),
});
