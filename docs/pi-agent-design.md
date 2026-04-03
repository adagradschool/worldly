# Pi Agent Design

## Why This Matters

The biggest open architectural question in *Worldly* is not storage or frontend routing.

It is the agent boundary.

Specifically:

Should the agent interact with *Worldly* through a bespoke product API, or through a more
generic file/document workspace abstraction that better matches how frontier models are already
trained to operate?

Current view:

The agent boundary should look more like a draft Markdown workspace than a custom business API.

This likely needs prototyping before the system is fully implemented.

## Core Insight

Models are already strong at:

- reading files
- searching text
- editing documents
- applying patches
- reviewing diffs
- navigating a workspace

They are weaker at:

- learning a large custom tool ontology
- using many domain-specific APIs with narrow semantics

So the agent should probably not think in terms of:

- `stage_artifact_change`
- `set_review_summary`
- `list_projects_with_context`

unless there is no better abstraction.

Instead, it should think in terms of:

- `today.md`
- `inbox.md`
- `preferences.md`
- `projects/*/{context,next-steps}.md`
- `journal/*.md`
- draft changes
- diffs

## Proposed Runtime Shape

The runtime should expose a virtual draft workspace backed by Worldly state.

The model sees:

- a file tree
- readable Markdown files
- search
- edit operations
- diffs
- draft vs accepted state

The system owns underneath:

- Postgres metadata
- S3 object storage
- staged change sets
- semantic commits
- auth and ownership

This gives a strong split:

- model boundary: generic workspace
- system boundary: Worldly semantics

## Recommended Tool Bias

The runtime should bias toward generic tools such as:

- `list_files`
- `read_file`
- `search_files`
- `write_file`
- `apply_patch`
- `diff`
- `list_draft_changes`
- `accept_draft`
- `reset_draft`

These should be implemented over Worldly's draft state, not a real host filesystem.

The model should mostly operate through these primitives.

## Worldly-Specific Helpers

A small number of Worldly-specific helpers may still be useful where they add real leverage.

Likely candidates:

- `search_history`
- `get_recent_commits`
- `get_today_summary`
- `list_projects`

But these should remain few.

The design should avoid a large bespoke API surface.

## Draft Workspace Model

The likely internal model is:

1. Accepted state lives in DB + S3.
2. A ritual run receives a draft workspace view.
3. Reads map to current accepted versions or current draft versions.
4. Writes create draft versions, not accepted versions.
5. The system computes diffs and semantic review from draft vs accepted.
6. Acceptance promotes draft versions into committed current versions.

This preserves the product invariant:

The agent never directly mutates accepted state.

## Why This Is Better

### Better model priors

The model already knows how to work with file-like documents and diffs.

### Better product control

Worldly still owns:

- versioning
- commits
- review
- permissions
- storage

### Better debuggability

It is easier to inspect what the agent read and changed in a document workspace than to inspect
a large graph of custom tool invocations.

### Better portability

This abstraction works whether the backend is:

- Lambda
- a containerized worker
- AgentCore Runtime

## What To Avoid

Avoid:

- raw host shell access
- raw host filesystem access
- a giant custom domain API
- agent-owned long-term memory outside Worldly state
- letting the model invent product structure

## Main Open Questions

These are the areas that most need prototyping.

### 1. Workspace fidelity

How “real” does the virtual workspace need to look for the model to perform well?

Questions:

- Do we need full path-based file tools?
- Is `apply_patch` necessary, or are whole-file writes enough?
- Do models perform better if they can list/search a tree directly?

### 2. Draft isolation

How should draft state be represented internally?

Questions:

- draft rows in the DB
- immutable proposed versions in S3
- a synthetic merged view for reads

### 3. Diff generation

Should diffs be generated entirely by the backend, or can the agent assist in semantic diff
summaries while the backend computes raw patches?

Likely answer:

- backend computes exact diffs
- agent produces semantic review

### 4. Retrieval boundary

What is the best way to expose history?

Questions:

- as file-like summaries
- as a search helper
- as a dedicated history document index

### 5. Streaming model

How much of the agent’s activity should be surfaced during execution?

Need:

- useful progress
- not raw chain-of-thought
- not noisy low-level internals

## Prototyping Plan

Before fully committing the architecture, prototype the following:

1. A fake workspace containing:
   - `today.md`
   - `inbox.md`
   - `preferences.md`
   - one project folder
   - one journal entry

2. A minimal tool set:
   - `list_files`
   - `read_file`
   - `search_files`
   - `write_file`
   - `apply_patch`
   - `diff`

3. A few ritual tasks:
   - quick capture
   - start day
   - shutdown
   - weekly review

4. Measure:
   - how often the model edits the right docs
   - how much prompt scaffolding is needed
   - whether the model naturally produces legible small changes
   - whether the abstraction feels robust enough for production

## Current Recommendation

Treat this as the highest-leverage unknown to derisk early.

Current lean:

- Worldly should present the agent with a generic draft Markdown workspace
- Worldly should keep semantic state and acceptance logic below that boundary
- this should be validated with a focused prototype before deeper implementation
