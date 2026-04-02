# Data Model

## Goal

The data model for *Worldly* should support four things at once:

- transparent personal state,
- low-friction AI interaction,
- staged review before commit,
- and longitudinal reflection over time.

That means the model cannot just be a pile of notes, and it cannot just be a set of normalized tables. It needs both:

- human-readable canonical artifacts,
- and structured operational records around them.

## Design Principles

### 1. Canonical User State Must Stay Inspectable

The user's accepted state should always be exportable and readable without proprietary tooling.

The primary canonical artifacts should therefore remain document-like:

- `inbox`
- `today`
- `done`
- `preferences`
- `journal`
- `projects.context`
- `projects.next_steps`

### 2. Structured Metadata Lives Beside Artifacts, Not Inside Them

The application still needs structured records for:

- accounts,
- provider connections,
- ritual runs,
- staged change sets,
- commits,
- lenspacks,
- and retrieval indexes.

These should live in the operational store, not be encoded ad hoc inside user-facing documents.

### 3. State Transitions Are First-Class

The product is not just storing notes. It is maintaining a personal system through typed state transitions.

So the model must represent:

- current state,
- proposed state,
- accepted state,
- and the semantic history that connects them.

### 4. Raw Evidence and Synthesized State Must Be Distinguishable

The system should not quietly collapse observations into conclusions.

At minimum, the model should distinguish:

- raw user input,
- extracted structured facts,
- synthesized artifact content,
- and accepted commits.

### 5. Canonical User Artifacts Should Be Markdown-First

User-facing artifacts should be canonical as Markdown or Markdown-compatible documents.

Structured JSON should be:

- operational
- derived
- UI-oriented
- or used as a secondary representation alongside canonical text

This keeps the system:

- human-readable
- easy to export
- git-friendly
- and aligned with Markdown-first runtimes such as OpenClaw

## Storage Split

Use three logical storage layers.

## 1. Canonical Artifact Store

Stores the current accepted user-facing artifacts.

Requirements:

- human-inspectable
- diffable
- easy to snapshot
- easy to export

Good options:

- object storage with versioned blobs
- filesystem-backed user workspace
- document columns with exported snapshots

For V1, the exact storage engine matters less than preserving simple export and versioning.

## 2. Operational Metadata Store

Stores structured application records.

This should be the main relational store.

Suggested engine:

- Postgres

Good fit for:

- users
- sessions
- provider connections
- artifact metadata
- ritual runs
- staged change sets
- commits
- lenspacks
- commit-artifact joins

## 3. Retrieval and Search Index

Stores derived search projections for the reasoning engine.

Good fit for:

- artifact chunks
- journal excerpts
- commit summaries
- lenspack sections
- embeddings or sparse indexes

This layer is derived, not canonical.

## Core Object Model

The system should treat these as first-class objects.

## User

Represents the *Worldly* account and ownership boundary.

Fields:

- `id`
- `email`
- `display_name`
- `timezone`
- `created_at`
- `updated_at`
- `default_provider_connection_id`
- `settings_json`

Notes:

- `settings_json` can hold UI and behavior preferences early on.
- `default_provider_connection_id` is nullable until a model is connected.

## ProviderConnection

Represents the account-level model provider.

Fields:

- `id`
- `user_id`
- `provider_type`
- `auth_method`
- `status`
- `external_account_label`
- `secret_ref`
- `metadata_json`
- `created_at`
- `updated_at`

Notes:

- `provider_type` might be `openai`, `anthropic`, `openrouter`, or `openclaw`.
- `auth_method` might be `oauth` or `api_key`.
- `secret_ref` should point to secure secret storage, not store raw tokens in the row.

## Artifact

Represents one canonical artifact namespace for a user.

Fields:

- `id`
- `user_id`
- `artifact_type`
- `slug`
- `title`
- `status`
- `current_version_id`
- `created_at`
- `updated_at`

Examples:

- `artifact_type = inbox`
- `artifact_type = today`
- `artifact_type = preferences`
- `artifact_type = journal_entry`
- `artifact_type = done_entry`
- `artifact_type = project_context`
- `artifact_type = project_next_steps`

Notes:

- Global artifacts such as `today`, `inbox`, and `preferences` should have one active row per user.
- Repeated artifacts such as `journal_entry` or `done_entry` may have many rows.
- `slug` gives a stable logical key such as `today`, `preferences`, or `projects/alpha/context`.
- `journal_entry` and `done_entry` should remain distinct artifact types because they serve different semantic roles.

## ArtifactVersion

Represents immutable content for an artifact at a point in time.

Fields:

- `id`
- `artifact_id`
- `user_id`
- `content_format`
- `content_text`
- `content_json`
- `source_commit_id`
- `created_at`

Notes:

- Every accepted change should write new immutable versions.
- `content_text` is useful for markdown export and diff.
- `content_text` is the canonical representation for user-facing artifacts.
- `content_json` is useful when the UI needs structured rendering or machine-friendly derived state.
- When both exist, `content_json` should be treated as derived from or paired with canonical text rather than replacing it.

## Project

Represents a durable user project.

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

- A project usually owns two main artifacts:
- `project_context`
- `project_next_steps`

## RitualRun

Represents one execution of a ritual before commit.

Fields:

- `id`
- `user_id`
- `ritual_type`
- `route`
- `surface`
- `user_intent`
- `status`
- `started_at`
- `completed_at`
- `provider_connection_id`
- `input_capture_id`
- `summary_text`

Notes:

- `status` might be `running`, `staged`, `committed`, `discarded`, or `failed`.
- `surface` might be `web`, `mobile_web`, `terminal`, or `chat`.

## InputCapture

Represents the raw user input that kicked off a ritual or quick action.

Fields:

- `id`
- `user_id`
- `raw_text`
- `normalized_text`
- `surface`
- `created_at`

Notes:

- This is useful for provenance and debugging.
- It separates raw evidence from later interpretation.

## StagedChangeSet

Represents proposed changes produced by a ritual.

Fields:

- `id`
- `user_id`
- `ritual_run_id`
- `status`
- `summary_text`
- `review_mode_default`
- `created_at`
- `updated_at`

Notes:

- `status` might be `open`, `committed`, `discarded`, or `expired`.
- This object is the review boundary.

## StagedArtifactChange

Represents one proposed change within a staged set.

Fields:

- `id`
- `change_set_id`
- `artifact_id`
- `change_type`
- `before_version_id`
- `after_content_text`
- `after_content_json`
- `diff_text`
- `summary_text`

Change types:

- `append`
- `replace`
- `rewrite`
- `archive`
- `create`

Notes:

- This is where the model proposes state transitions at the artifact level.
- Keeping per-artifact rows makes review and selective future tooling possible.

## Commit

Represents one accepted semantic state transition in the linear history.

Fields:

- `id`
- `user_id`
- `parent_commit_id`
- `ritual_run_id`
- `change_set_id`
- `commit_type`
- `summary_text`
- `user_intent`
- `surface`
- `created_at`

Notes:

- There is no branching model.
- `parent_commit_id` points to the immediately previous accepted commit for that user.

## CommitArtifact

Join table between commits and affected artifacts.

Fields:

- `id`
- `commit_id`
- `artifact_id`
- `artifact_version_id`
- `change_type`

This supports:

- commit history by artifact
- artifact history by commit
- pattern analysis over what kinds of things keep changing

## Lenspack

Represents a reusable reasoning pack.

Fields:

- `id`
- `owner_user_id`
- `visibility`
- `slug`
- `name`
- `source_label`
- `description`
- `version`
- `content_json`
- `created_at`
- `updated_at`

Visibility:

- `private`
- `shared_link`
- `public`

Notes:

- `content_json` should hold structured fields like:
- `when_to_apply`
- `questions`
- `failure_modes`
- `biases_checked`
- `decision_rules`
- `output_template`

## RitualLenspack

Join table between ritual runs and applied lenspacks.

Fields:

- `id`
- `ritual_run_id`
- `lenspack_id`
- `applied_reason`

This lets the system later answer:

- which lenspacks are used most often
- which ones correlate with useful outcomes
- which ones are being overused

## Suggested Relational Schema

Use the following table set for V1:

- `users`
- `provider_connections`
- `projects`
- `artifacts`
- `artifact_versions`
- `input_captures`
- `ritual_runs`
- `staged_change_sets`
- `staged_artifact_changes`
- `commits`
- `commit_artifacts`
- `lenspacks`
- `ritual_lenspacks`

That is enough to support:

- auth and ownership
- canonical artifacts
- staged review
- commit history
- project-scoped context
- and reusable reasoning packs

## Artifact Strategy

The artifact model should not be uniform blobs only.

There are two categories.

## Singleton Artifacts

These usually exist once per user:

- `inbox`
- `today`
- `preferences`

Suggested shape:

- one `artifacts` row
- many `artifact_versions`

Decision:

- `today` is a singleton artifact, not a dated series
- each accepted update creates a new immutable `artifact_versions` row
- semantic time history for planning lives in `commits` and `ritual_runs`, not in separate dated `today` artifacts

## Collection Artifacts

These are naturally append-only or repeated:

- `journal_entry`
- `done_entry`
- `project_context`
- `project_next_steps`

Suggested shape:

- one `artifacts` row per logical document
- many versions as needed

For example:

- `projects/alpha/context`
- `projects/alpha/next_steps`
- `journal/2026-04-01-evening`

## Journal Versus Done

`journal` and `done` should be modeled as separate artifact families.

`journal` is user-driven evidence:

- reflective
- subjective
- often emotional or interpretive
- valuable for understanding mood, energy, and self-observation

`done` is a preserved system artifact:

- outcome-oriented
- narrower
- append-only
- valuable for understanding what actually happened

They should not be collapsed into one shared event stream, because that would blur:

- reflection versus outcome
- subjective evidence versus preserved record
- what the user felt versus what the system accepted as completed

## Canonical Paths

Every artifact should have a stable logical key.

Examples:

- `inbox`
- `today`
- `preferences`
- `journal/2026-04-01-am`
- `done/2026-04-01`
- `projects/worldly/context`
- `projects/worldly/next_steps`

These keys matter because they let the system:

- export documents predictably
- map artifact history cleanly
- and preserve user trust

## Commit Model

Commits should be semantic, not file-system-centric.

A commit should answer:

- what ritual happened
- why the user ran it
- what changed
- what artifacts were touched
- which lenspacks were applied

Suggested commit types:

- `quick_capture`
- `planning`
- `work_shutdown`
- `post_work_shutdown`
- `weekly_review`
- `decision_review`
- `re_grounding`
- `manual_edit`

The important thing is that the type describes the meaning of the transition, not just that a document changed.

## Evidence Model

The reasoning engine should not operate directly on final artifact text alone.

It should have access to three layers of evidence:

## 1. Raw Capture

What the user actually typed or said.

Examples:

- a quick note
- a planning request
- a shutdown reflection

Stored in:

- `input_captures`

## 2. Canonical State

What the accepted personal system currently says.

Examples:

- `today`
- `preferences`
- `project context`

Stored in:

- `artifacts`
- `artifact_versions`

## 3. History

What changed over time and why.

Examples:

- recent commits
- plan versus outcome drift
- repeated shutdown patterns

Stored in:

- `commits`
- `commit_artifacts`
- `ritual_runs`

That separation helps prevent silent laundering of uncertainty.

## Retrieval Projection Model

The retrieval layer should not index whole documents only.

It should index chunks derived from:

- current artifact versions
- recent journal entries
- recent done entries
- project context
- commit summaries
- lenspack sections

Suggested fields in the retrieval projection:

- `id`
- `user_id`
- `source_type`
- `source_id`
- `artifact_type`
- `text_chunk`
- `created_at`
- `embedding_vector`
- `metadata_json`

This layer should be rebuildable from canonical data.

## Suggested JSON Shapes

The document store and UI may benefit from consistent internal shapes even before the final storage format is locked.

### Today

```json
{
  "summary": "Two real work items today. One home task is a maybe.",
  "items": [
    { "text": "Finish review feature", "kind": "main" },
    { "text": "Write tomorrow note", "kind": "later" },
    { "text": "Call the bank", "kind": "optional" },
    { "text": "No side-project work tonight", "kind": "not_today" }
  ],
  "why": [
    "Matches recent energy patterns",
    "Keeps main work moving"
  ]
}
```

### Journal Entry

```json
{
  "timestamp": "2026-04-01T20:15:00-04:00",
  "mood": "tired",
  "energy": "low",
  "observations": [
    "Meetings drained focus",
    "Still tempted to add more work tonight"
  ],
  "free_text": "Good progress today, but I am overestimating evening capacity again."
}
```

### Lenspack

```json
{
  "name": "Founder sanity check",
  "when_to_apply": [
    "planning",
    "decision_review"
  ],
  "questions": [
    "What would this look like if it were easy?",
    "What am I pretending not to know?"
  ],
  "failure_modes": [
    "Overplanning after a visible win",
    "Confusing motion with progress"
  ]
}
```

## V1 Recommendation

For V1, keep the model conservative.

Build:

- Postgres for operational records
- Markdown-first artifact storage for canonical state
- immutable artifact versions
- staged artifact changes
- linear commits
- raw input captures
- simple retrieval projections

Do not build yet:

- per-field operational transforms
- branches or alternate timelines
- elaborate ACL systems
- team-shared state
- complex workflow builders

## Open Questions

1. Do we want user-authored manual edits to create the same typed commits as ritual-driven edits?
2. Should project-specific notes live only as artifacts, or also have extracted structured entities for commitments and decisions?
