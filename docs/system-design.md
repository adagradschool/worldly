# System Design

## Overview

*Worldly* should be designed as a layered system that combines:

- a built-in GTD-inspired context-creation layer,
- a reasoning and calibration engine,
- staged state transitions with review-before-commit,
- and multi-surface access over one coherent account and state model.

The core design principle is:

the user interacts through *Worldly*, while artifacts remain the durable and transparent substrate of truth.

## High-Level Architecture

The system can be understood in six layers:

1. Clients and surfaces
2. Worldly application API
3. Reasoning engine
4. State and history layer
5. Provider adapter layer
6. Optional agent runtime layer

## 1. Clients and Surfaces

These are the interfaces through which the user interacts with the system.

Initial surfaces:

- web app
- mobile-friendly web interface
- terminal or chat-style interface

Possible later surfaces:

- OpenClaw-backed delivery surfaces
- native mobile app
- messaging surfaces

The product should preserve one coherent state model across all surfaces.

## 2. Worldly Application API

This layer owns the product's identity, orchestration, and application logic.

Responsibilities:

- user authentication and session management
- account creation and lifecycle
- provider connection management
- artifact retrieval and storage
- ritual execution requests
- staging and review of proposed changes
- commit and discard operations
- lenspack management
- retrieval and summarization orchestration

Important separation:

*Worldly* account auth must remain separate from inference provider auth.

`worldly` auth determines:

- user identity
- account ownership
- access to personal state
- access to surfaces and devices

Provider auth determines:

- which model provider this account uses
- what credentials or OAuth token should be used for inference

The first version should use one provider connection per account with a strong default and no per-ritual provider selection.

## 3. Reasoning Engine

This is the core intelligence layer.

It is responsible for:

- constructing a working world model from artifacts
- selecting relevant current context
- selectively retrieving historical context when needed
- running rituals
- applying lenspacks
- generating structured outputs
- producing proposed state updates
- generating human-readable review summaries

The reasoning engine should primarily reason over current canonical state.

History should be used selectively for workflows that are inherently longitudinal, such as:

- re-grounding when the system is stale or out of sync
- weekly review
- plan versus outcome review
- behavior-pattern analysis

This reduces cost, avoids narrative overfitting, and keeps common interactions fast and grounded.

## 4. State and History Layer

This layer stores both the user's durable artifacts and the semantic history of state transitions.

It should support:

- canonical artifacts
- staged change sets
- linear semantic commit history
- retrieval indexes

### Canonical Artifacts

The canonical artifacts represent the current accepted state of the user's personal system.

Initial artifacts:

- `inbox`
- `today`
- `done`
- `preferences`
- `journal`
- `projects.context`
- `projects.next_steps`

These can be stored in a human-inspectable format such as Markdown or structured documents with Markdown-compatible export.

### Staged Change Sets

Rituals should not directly mutate canonical state.

Instead, a ritual should produce a `StagedChangeSet` containing:

- proposed modifications to one or more artifacts
- a semantic summary of changes
- optional raw diffs
- metadata about the ritual run

The user then reviews and either:

- commits the change set
- or discards it

### Linear Semantic Commit History

Accepted change sets should become commits in a linear history.

There should be no exposed branching model.

Each commit should represent a semantic state transition, not just a file patch.

Suggested commit metadata:

- `id`
- `user_id`
- `parent_commit_id`
- `timestamp`
- `ritual_type`
- `user_intent`
- `artifacts_touched`
- `lenspacks_applied`
- `summary`
- `accepted_by_user`

This history should be queryable as a first-class source for reflection and meta-reasoning.

## 5. Provider Adapter Layer

This layer encapsulates inference-provider-specific concerns.

Responsibilities:

- invoking models
- handling provider-specific auth
- retrying and error normalization
- model selection and routing
- cost and usage tracking if needed later

The system should be designed so that provider integration is pluggable.

Initial possibilities:

- OpenAI Codex OAuth via an external runtime path such as OpenClaw
- direct API-key-backed providers
- future managed inference

Even if a user connects Codex OAuth, that provider connection should remain attached to the *Worldly* account rather than replace *Worldly* account identity.

## 6. Optional Agent Runtime Layer

This layer is deliberately optional.

The main *Worldly* product should work without any external agent runtime. Core workflows such as capture, planning, review, journaling, commits, and lenspack application should all remain available with only the application API, the database, and model inference.

The runtime layer exists for capabilities that are genuinely execution-oriented:

- browsing and web research
- long-running background jobs
- messaging bridges
- automation against external tools
- secure tool execution

This creates a clean split:

- *Worldly* is the system of record and reasoning layer
- the runtime is a pluggable execution layer

That allows the product to ship as a normal web application first, while preserving the option to attach OpenClaw, Moltworker, or another runtime later.

The application API should talk to the runtime through a narrow interface:

- runtime status
- declared capabilities
- task dispatch
- task result retrieval

If no runtime is connected, the product should still function normally. Runtime-backed actions should simply be unavailable or deferred.

## Data Model

The system should have a small set of first-class objects.

### User

Represents the product account and ownership of state.

Fields:

- `id`
- `email` or equivalent identity handle
- `created_at`
- `settings`
- `default_provider_connection_id`

### ProviderConnection

Represents the account-level inference provider.

Fields:

- `id`
- `user_id`
- `provider_type`
- `auth_method`
- `status`
- `metadata`
- `created_at`
- `updated_at`

### Artifact

Represents a canonical artifact for a user.

Fields:

- `id`
- `user_id`
- `artifact_type`
- `path` or logical key
- `current_content`
- `updated_at`

### RitualRun

Represents one execution of a ritual before a commit decision.

Fields:

- `id`
- `user_id`
- `ritual_type`
- `user_intent`
- `started_at`
- `completed_at`
- `status`
- `lenspacks_applied`

### StagedChangeSet

Represents proposed updates generated during a ritual.

Fields:

- `id`
- `ritual_run_id`
- `user_id`
- `summary`
- `artifact_diffs`
- `status`
- `created_at`

### Commit

Represents one accepted state transition in the linear history.

Fields:

- `id`
- `user_id`
- `parent_commit_id`
- `ritual_run_id`
- `summary`
- `ritual_type`
- `artifacts_touched`
- `lenspacks_applied`
- `created_at`

### Lenspack

Represents a structured reasoning module.

Fields:

- `id`
- `name`
- `source`
- `description`
- `when_to_apply`
- `questions`
- `failure_modes`
- `biases_checked`
- `output_template`
- `version`

## Storage Strategy

Use two primary storage layers.

### 1. Canonical State Storage

Stores the user's accepted artifacts.

Requirements:

- durable
- diffable
- exportable
- human-inspectable

This could be implemented using:

- structured blobs in object storage,
- filesystem-backed storage in a user-scoped environment,
- or database-backed document storage

The exact storage mechanism matters less than preserving inspectability and easy snapshotting.

### 2. Relational Metadata Store

Stores operational metadata such as:

- accounts
- provider connections
- ritual runs
- staged change sets
- commit metadata
- lenspack metadata

A relational database such as Postgres is the pragmatic default.

## Retrieval and Context Assembly

Naive context stuffing will become expensive and noisy.

The reasoning layer should assemble context based on workflow type.

### Default Retrieval Strategy

For common workflows, retrieve:

- current canonical artifacts
- recent relevant journal entries
- recent relevant commits
- project-specific context if applicable
- applicable preferences

### History-Heavy Retrieval Strategy

For reflection-oriented workflows, additionally retrieve:

- semantic commit history over a larger time range
- plan-versus-outcome evidence
- recurring ritual summaries
- older relevant journal and done context

The history-aware path should be used deliberately, not by default.

## Write Model

The system should follow a staged write model with review-before-commit.

### Principle

Users should review state transitions, not manually author state.

### Flow

1. User initiates a ritual or capture flow
2. The reasoning engine produces proposed updates
3. The system writes a staged change set
4. The user reviews:
   - human-readable summary by default
   - raw diffs optionally
5. The user commits or discards
6. If committed:
   - canonical artifacts are updated
   - a semantic commit is appended
   - indexes are refreshed

This provides:

- reversibility
- transparency
- trust in model-generated writes
- and a clear canonical state model

## Core Sequence Flows

### Quick Capture

1. User submits natural-language capture
2. API authenticates `worldly` account
3. Reasoning engine classifies the item
4. A small staged change set is created
5. User reviews lightly or accepts immediately
6. On commit, canonical artifact updates and commit history appends

### Re-Grounding

1. User initiates a re-grounding flow
2. System loads current canonical artifacts and selected history
3. Reasoning engine identifies likely live versus stale state
4. System asks only high-signal clarifying questions if needed
5. Reasoning engine proposes refreshed artifacts and summary
6. User reviews changes
7. User commits or discards

### Planning

1. User asks for a plan
2. System loads current artifacts plus relevant recent history
3. Applicable lenspacks are selected
4. Reasoning engine synthesizes a realistic plan
5. Proposed changes to `today`, project next steps, and supporting artifacts are staged
6. User reviews and commits

### Work Shutdown

1. User starts shutdown ritual
2. System loads current `today`, relevant project state, and recent context
3. Reasoning engine captures outcomes, open loops, and resumption notes
4. Staged updates are created
5. User reviews and commits

## Lenspack Architecture

Lenspacks should be structured, not freeform prompt snippets.

Each lenspack should define:

- activation criteria
- questions to ask
- assumptions to inspect
- biases to check
- failure modes
- output structure

Lenspacks should be composable with rituals.

Examples:

- planning lenspack
- bias-check lenspack
- energy-aware planning lenspack
- founder decision lenspack

V1 should support only a small number of first-party lenspacks.

## Deployment Options

There are two viable product shapes.

### Option A: Hosted Application

*Worldly* is a standard hosted product with per-user isolated state and provider connections.

Advantages:

- better onboarding
- simpler UX
- easier to ship and iterate

Tradeoffs:

- more infra responsibility
- more security responsibility
- provider integrations must be handled centrally

### Option B: User-Scoped Runtime

Each user runs or owns their own runtime, potentially with something like OpenClaw as a surface and provider connector layer.

Advantages:

- stronger user control
- easier fit for user-owned Codex OAuth
- lower inference responsibility if users bring their own provider auth

Tradeoffs:

- higher setup friction
- more complicated support surface
- weaker mainstream UX

## Recommended V1 Deployment

Build *Worldly* as a hosted application with:

- web-first interface
- mobile-friendly web experience
- Postgres for metadata
- durable artifact storage
- one account-level provider connection
- staged review-before-commit
- simple retrieval over current artifacts plus recent history

Keep the provider adapter pluggable so the product can later support:

- user-provided provider auth
- OpenClaw-backed runtime paths
- managed inference

## Operational Concerns

The system should be designed to handle:

- failed ritual runs
- incomplete staged changes
- retry-safe commit operations
- provider expiry or disconnect
- artifact snapshot backups
- index refresh after commit

Because the product uses model-generated writes, auditability matters.

The user should always be able to inspect:

- current canonical state
- recent staged changes
- commit summaries
- and historical accepted transitions

## Risks

### Semantic Drift

The model may write plausible but wrong state.

Mitigation:

- staged review-before-commit
- human-readable summaries
- raw diffs
- linear history
- snapshot backups

### Over-Retrieval

The system may pull too much history into simple workflows.

Mitigation:

- workflow-specific retrieval policies
- current-state-first reasoning

### Provider Coupling

Inference-provider assumptions may leak into core product design.

Mitigation:

- strict separation between *Worldly* auth and provider auth
- provider adapter abstraction

### Product Complexity

The system could become too abstract before the wedge is proven.

Mitigation:

- focus V1 on re-grounding, planning, and shutdown rituals

## Summary

The right system design for *Worldly* is a layered architecture with transparent artifacts, staged AI-authored state transitions, linear semantic history, and account-level provider connectivity. The product should reason mostly from current state, use history selectively for reflection, and preserve a simple user experience even while maintaining a rich internal world model.
