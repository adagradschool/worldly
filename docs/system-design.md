# System Design

## Goal

*Worldly* is a web application with one durable source of truth:

- canonical Markdown artifacts,
- staged semantic changes,
- and accepted semantic commits.

The system should support a calm frontend, a boring CRUD layer, and a separate long-running
agent runtime without letting the agent become the system of record.

## Core Invariants

1. Canonical user state is Markdown-first.
2. The agent never directly mutates accepted state.
3. Every accepted mutation produces a new accepted workspace snapshot.
4. Some mutations require explicit review, while low-risk capture may auto-accept by policy.
5. The frontend streams what the agent is doing, but the product does not expose raw
   chain-of-thought.

## Top-Level Architecture

The system has four primary runtime components:

1. Frontend
2. CRUD backend
3. Agent runtime
4. Storage

There is also one derived subsystem:

5. Retrieval and indexing

## 1. Frontend

The frontend is a mobile-first web application.

Responsibilities:

- app shell and routing
- ritual thread UI
- streaming progress and assistant output
- staged review UI
- document views for artifacts
- auth session handling
- commit / reset actions

The frontend should not talk directly to the database or object storage.

It talks to:

- the CRUD backend for all application state
- the agent runtime only through backend-issued run identifiers or proxied streams

## 2. CRUD Backend

The CRUD backend is the product API and the system-of-record layer.

Responsibilities:

- auth verification
- user/session lookup
- CRUD for projects, artifacts, and preferences
- staged change lifecycle
- commit / discard / reset operations
- signed URLs or object mediation for artifact content
- query shaping for frontend screens
- guardrails around what the agent may read and stage

This service owns:

- artifact registry
- artifact version metadata
- ritual runs
- staged change sets
- commits
- project metadata
- user settings

This service does **not** own long-running reasoning loops.

## 3. Agent Runtime

The agent runtime is a separate service from CRUD.

This split is intentional because rituals are long-running, streamed, and interruption-prone.

Responsibilities:

- ritual execution
- context assembly
- tool loop execution
- progress event emission
- assistant message streaming
- proposal generation

The runtime should be task-scoped, not an always-on per-user brain.

It should have no independent durable user memory.

It reads current state and stages proposals through controlled tools.

Current deployment target:

- `Amazon Bedrock AgentCore Runtime`

### Runtime Contract

The CRUD backend starts a ritual run and returns:

- `runId`
- short-lived `runtimeToken`
- `runtimeSessionId` for the live ritual thread

The client then invokes the managed runtime directly. The runtime emits structured events such as:

- `status`
- `message_delta`
- `tool_started`
- `tool_finished`
- `proposal_updated`
- `review_ready`
- `run_failed`

The frontend renders these as a calm activity stream.

The runtime transport should support both:

- `POST /invocations` for one-shot or HTTP-streamed calls
- `/ws` for bidirectional ritual chat

### Runtime Filesystem

The runtime should execute against an isolated per-run draft filesystem.

Hydration flow:

1. CRUD looks up the user's current accepted workspace snapshot.
2. The runtime fetches a single object from object storage.
3. That snapshot is unpacked into an isolated draft directory for the run.
4. The agent reads and edits that draft workspace using generic file/document tools.
5. On completion, CRUD diffs the draft against the hydrated baseline and decides whether to:
   - auto-accept,
   - stage for review,
   - or discard.

This keeps the model boundary file-native without making the runtime the system of record.

### Tool Philosophy

The runtime should work with generic document/workspace primitives over the hydrated draft,
not bespoke business APIs and not freeform host shell access.

Examples:

- `list_files`
- `read_file`
- `search_files`
- `write_file`
- `apply_patch`
- `diff`

The runtime edits the draft workspace.
The CRUD backend owns review, acceptance, and persistence.

## 4. Storage

Storage is split between relational metadata and immutable workspace snapshots.

### Relational Store

Use Postgres for:

- users
- projects
- artifact metadata and extracted current content
- workspace snapshot metadata and current pointers
- ritual runs
- staged change sets
- commits
- commit-artifact extraction/index rows
- lenspacks

### Object Storage

Use S3-compatible object storage for:

- immutable accepted workspace snapshots
- immutable draft workspace snapshots while a ritual is open
- optional rendered exports later

The runtime hydration primitive is one workspace snapshot object, not many per-artifact object
fetches.

That gives:

- one fetch to hydrate a run
- one write to persist an accepted mutation
- cleaner runtime isolation
- snapshot lineage aligned with semantic commits

Postgres still stores artifact-level extracts and indexes so the application can query `today`,
`inbox`, `preferences`, projects, journal entries, past conversations, and the current
conversation without unpacking snapshots for every read.

## 5. Retrieval and Indexing

This layer is derived, not canonical.

Use it for:

- artifact text search
- journal retrieval
- commit summary retrieval
- weekly review context assembly

V1 can begin with:

- Postgres full-text search
- lightweight derived summary tables

Embeddings can come later if retrieval quality demands them.

## Data Flow

### Capture or Ritual Start

1. Frontend creates a ritual request.
2. CRUD backend creates `ritual_run` and returns a run id.
3. CRUD resolves the current accepted workspace snapshot pointer.
4. Agent runtime hydrates that snapshot into an isolated draft directory.
5. Agent runtime loads the required context through generic workspace tools.
6. Agent runtime streams user-facing progress.
7. CRUD computes the diff between hydrated baseline and draft.
8. Frontend receives `review_ready` or the change auto-accepts by policy.
9. User accepts or keeps talking.

### Accept

1. Frontend calls accept on the staged change set.
2. CRUD backend writes a new accepted workspace snapshot to object storage.
3. CRUD backend updates the current accepted snapshot pointer.
4. CRUD backend updates artifact extracts/index rows.
5. CRUD backend writes a semantic commit.
6. Frontend refreshes current state.

### Keep Talking

1. The ritual thread remains open.
2. The client continues on the same runtime session.
3. The agent runtime refines the staged proposal.
4. The frontend updates the same pending review state.

## Frontend Surfaces and Backend Queries

### Home

Needs:

- current user/session
- pending run or staged proposal if any
- lightweight current-state summary

### Ritual Thread

Needs:

- run stream
- current staged proposal
- touched artifacts
- right-rail context such as `Today`

### View Edits

Needs:

- staged artifact changes
- before/after artifact versions
- deterministic diff rendering

### Projects / History / Journal

Need:

- document-first reads
- list/detail queries
- stable artifact rendering

## Auth Model

Auth is account-level, not provider-level.

The user signs into *Worldly*.
The agent runtime operates on behalf of that authenticated Worldly user.

Inference provider credentials should not replace Worldly identity.

## Streaming Model

The frontend should stream two things:

1. assistant text
2. agent activity events

Do not stream raw reasoning traces.

Stream productized progress such as:

- reading inbox
- checking projects
- drafting plan
- updating next steps
- preparing review

## Failure Modes

The architecture should be designed against:

- agent runs hanging or timing out
- duplicate staged proposals
- partially written artifact versions
- stale reads during acceptance
- frontend disconnects during streaming
- runtime/backend contract drift

## Operational Shape

The expected operational shape is:

- lightweight frontend
- boring CRUD layer
- separately scalable agent runtime
- managed Postgres
- object storage

This is intentionally not a microservice swarm.

The main scaling boundary is between:

- short CRUD requests
- long-running streamed agent rituals

## What We Are Not Doing

V1 does not need:

- local shell execution
- filesystem-backed agent workspaces
- plugin marketplaces
- autonomous background planning
- multi-agent orchestration
- complex event buses
- Kubernetes

## Evolution Path

### V1

- web frontend
- CRUD backend
- separate agent runtime
- Postgres
- S3
- full-text retrieval

### V2

- richer retrieval
- background jobs
- notifications / scheduled rituals
- stronger evaluation and observability

### V3

- additional surfaces
- enterprise controls if needed
- deeper agent runtime isolation if usage justifies it
