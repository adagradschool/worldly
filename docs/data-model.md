# Data Model

## Goal

The data model for *Worldly* should support four things at once:

- canonical Markdown artifacts,
- staged semantic review,
- accepted semantic commits,
- and agent-assisted rituals over small but durable personal state.

This means the model cannot be only documents and cannot be only normalized rows.

It needs:

- immutable workspace snapshots,
- relational workflow state,
- and a clear boundary between accepted state and proposed state.

## Design Principles

### 1. Markdown Is Canonical

User-visible artifacts should be canonical as Markdown.

The product may render them beautifully, but the source of truth should remain document-like and
inspectable.

### 2. Workspace History and Semantic History Are Different

Raw workspace snapshots answer:

- what changed in the filesystem-backed workspace

Semantic commits answer:

- why it changed
- what ritual caused it
- what the user accepted

The model must store both.

### 3. Staging Is First-Class

The agent does not write directly into accepted state.

Every meaningful change should flow through:

1. proposed state
2. review
3. accepted state

### 4. The Agent Is Not the System of Record

The runtime may read and stage changes, but durable ownership of state lives in the CRUD layer,
database, and artifact store.

### 5. Raw Input, Current State, and Reflection Must Stay Distinct

The model should distinguish:

- raw user capture
- current accepted documents
- staged proposals
- accepted commits

## Storage Split

Use three logical stores.

## 1. Relational Store

Use Postgres for:

- users
- projects
- artifact metadata and extracted current content
- workspace snapshot metadata and current pointers
- ritual runs
- staged changes
- commits
- lenspacks
- retrieval metadata

## 2. Object Store

Use S3-compatible object storage for:

- immutable accepted workspace snapshots
- immutable draft workspace snapshots while a ritual is open

Important:

- use immutable object keys per snapshot
- treat the workspace snapshot as the runtime hydration primitive
- do not make bucket versioning the core application abstraction

## 3. Retrieval Store

Use derived indexes for:

- artifact search
- journal retrieval
- commit summary retrieval

V1 can begin with Postgres full-text search plus derived projections.

## Core Objects

## User

Represents the Worldly account and ownership boundary.

Fields:

- `id`
- `email`
- `display_name`
- `timezone`
- `settings_json`
- `created_at`
- `updated_at`

Notes:

- identity is product-level, not provider-level
- `settings_json` can hold rendering and ritual preferences

## Artifact

Represents a logical document for a user.

Fields:

- `id`
- `user_id`
- `project_id` nullable
- `artifact_type`
- `slug`
- `title`
- `status`
- `current_version_id`
- `created_at`
- `updated_at`

Examples:

- `inbox`
- `today`
- `preferences`
- `journal_entry`
- `done_entry`
- `conversation_thread`
- `project_context`
- `project_next_steps`

Notes:

- singleton artifacts such as `today`, `inbox`, and `preferences` usually have one active row
  per user
- repeated artifacts such as `journal_entry` and `done_entry` may have many rows
- the current ritual thread and past conversations are also artifacts, not just transient runtime
  objects

## ArtifactVersion

Represents one immutable version of an artifact.

Fields:

- `id`
- `artifact_id`
- `user_id`
- `object_key`
- `content_sha256`
- `content_format`
- `content_text`
- `content_json` nullable
- `source_commit_id` nullable
- `created_at`

Notes:

- `object_key` points to the immutable blob in object storage
- `content_text` remains useful for indexing and diff computation
- `content_json` is optional and derived, never the sole canonical form

## WorkspaceSnapshot

Represents one immutable filesystem snapshot for a user.

Fields:

- `id`
- `user_id`
- `object_key`
- `snapshot_sha256`
- `kind` (`accepted` or `draft`)
- `base_snapshot_id` nullable
- `source_commit_id` nullable
- `created_at`

Notes:

- this is the object the runtime hydrates into an isolated draft directory
- accepted snapshots represent canonical accepted state
- draft snapshots may exist while a ritual is still open
- CRUD derives artifact-level extracts from the snapshot into relational rows

## Project

Represents a durable project.

Fields:

- `id`
- `user_id`
- `slug`
- `name`
- `status`
- `created_at`
- `updated_at`
- `archived_at`

Notes:

- projects usually own `context` and `next_steps` artifacts

## InputCapture

Represents raw user input that kicked off a ritual or quick capture.

Fields:

- `id`
- `user_id`
- `raw_text`
- `normalized_text`
- `surface`
- `created_at`

## RitualRun

Represents one bounded ritual execution.

Fields:

- `id`
- `user_id`
- `ritual_type`
- `surface`
- `entry_mode`
- `user_intent`
- `status`
- `input_capture_id`
- `started_at`
- `completed_at`
- `summary_text`

Suggested statuses:

- `running`
- `awaiting_review`
- `accepted`
- `reset`
- `failed`

Notes:

- this is the stable workflow object the frontend can resume or inspect
- a ritual run may reference and update a `conversation_thread` artifact that stores the visible
  transcript for the current or past conversation

## AgentRunEvent

Represents streamed runtime events for a ritual.

Fields:

- `id`
- `ritual_run_id`
- `sequence_num`
- `event_type`
- `payload_json`
- `created_at`

Examples:

- `status`
- `message_delta`
- `tool_started`
- `tool_finished`
- `proposal_updated`
- `review_ready`

Notes:

- this is operational and append-only
- retention can be shorter than canonical state retention

## StagedChangeSet

Represents the current proposed state for a ritual.

Fields:

- `id`
- `user_id`
- `ritual_run_id`
- `status`
- `summary_text`
- `review_json`
- `created_at`
- `updated_at`

Suggested statuses:

- `open`
- `accepted`
- `reset`
- `expired`

Notes:

- `review_json` should hold semantic review content for the UI
- this is the review boundary

## StagedArtifactChange

Represents one proposed artifact mutation inside a staged set.

Fields:

- `id`
- `change_set_id`
- `artifact_id`
- `change_type`
- `before_version_id`
- `proposed_version_id`
- `diff_text`
- `summary_text`
- `review_json`
- `created_at`

Suggested change types:

- `create`
- `replace`
- `append`
- `rewrite`
- `archive`

Notes:

- `proposed_version_id` points to an immutable artifact version already written to object storage
- this makes review and acceptance pointer-based rather than patch-based

## Commit

Represents one accepted semantic transition.

Fields:

- `id`
- `user_id`
- `parent_commit_id`
- `ritual_run_id`
- `change_set_id`
- `commit_type`
- `summary_text`
- `user_intent`
- `created_at`

Notes:

- history is linear
- there is no exposed branching model

## CommitArtifact

Join between commits and the artifact versions they accepted.

Fields:

- `id`
- `commit_id`
- `artifact_id`
- `artifact_version_id`
- `change_type`

## Lenspack

Represents a reusable reasoning module.

Fields:

- `id`
- `owner_user_id` nullable
- `visibility`
- `slug`
- `name`
- `description`
- `version`
- `content_json`
- `created_at`
- `updated_at`

## RitualLenspack

Join between ritual runs and applied lenspacks.

Fields:

- `id`
- `ritual_run_id`
- `lenspack_id`
- `applied_reason`

## Suggested Relational Tables

V1 should likely include:

- `users`
- `projects`
- `artifacts`
- `artifact_versions`
- `input_captures`
- `ritual_runs`
- `agent_run_events`
- `staged_change_sets`
- `staged_artifact_changes`
- `commits`
- `commit_artifacts`
- `lenspacks`
- `ritual_lenspacks`

## Artifact Strategy

## Singleton Artifacts

Usually one active document per user:

- `today`
- `inbox`
- `preferences`

## Collection Artifacts

Repeated documents:

- `journal_entry`
- `done_entry`
- project-scoped documents

## Acceptance Flow

When a user accepts a staged proposal:

1. staged artifact changes already point at immutable proposed versions
2. CRUD backend creates a semantic commit
3. affected artifacts update `current_version_id`
4. commit-artifact rows are written
5. staged change set is marked accepted

This keeps acceptance simple and deterministic.

## Why This Model Fits Worldly

It preserves:

- Markdown-first state
- agent-assisted mutation
- semantic review
- linear accepted history
- cheap per-user state

without making the runtime or UI the owner of truth.
