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
3. Every meaningful mutation is first staged, then reviewed, then accepted.
4. Semantic history is first-class and distinct from raw artifact version history.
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

### Runtime Contract

The CRUD backend starts a ritual run and returns a run id.

The agent runtime then emits structured events such as:

- `status`
- `message_delta`
- `tool_started`
- `tool_finished`
- `proposal_updated`
- `review_ready`
- `run_failed`

The frontend renders these as a calm activity stream.

### Tool Philosophy

The runtime should not get freeform shell or filesystem access in v1.

It should get Worldly-native tools such as:

- `get_artifact`
- `list_projects`
- `search_history`
- `get_today_state`
- `stage_artifact_change`
- `stage_multiple_changes`
- `set_review_summary`

The runtime proposes changes.
The CRUD backend owns acceptance.

## 4. Storage

Storage is split between relational metadata and immutable artifact blobs.

### Relational Store

Use Postgres for:

- users
- projects
- artifacts
- artifact version metadata
- ritual runs
- staged change sets
- staged artifact changes
- commits
- commit-artifact joins
- lenspacks

### Object Storage

Use S3-compatible object storage for:

- immutable Markdown artifact versions
- optional rendered exports later

The system should use immutable object keys per artifact version, not mutable file paths plus
bucket versioning as the core abstraction.

That gives:

- explicit version pointers
- simpler rollback
- clearer diffs
- less vendor-specific behavior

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
3. Agent runtime loads the required context through tools.
4. Agent runtime streams user-facing progress.
5. Agent runtime stages proposed changes through CRUD-owned staging interfaces.
6. Frontend receives `review_ready`.
7. User accepts or keeps talking.

### Accept

1. Frontend calls accept on the staged change set.
2. CRUD backend writes new artifact versions to object storage.
3. CRUD backend updates current version pointers.
4. CRUD backend writes a semantic commit.
5. Frontend refreshes current state.

### Keep Talking

1. The ritual thread remains open.
2. The agent runtime refines the staged proposal.
3. The frontend updates the same pending review state.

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
