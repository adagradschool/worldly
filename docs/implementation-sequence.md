# Implementation Sequence

## Goal

Build *Worldly* in an order that derisks the hardest unknowns first and avoids assuming the full
backend stack exists before the core runtime model is proven.

Now that the `pi` boundary is proven, the next phases should optimize for stable seams and avoid
temporary local layers that would later be replaced.

## Sequence

## 1. Derisk the Pi Agent Boundary

### Summary

Prove that `pi` works well against a generic Markdown workspace abstraction instead of a bespoke
Worldly tool API.

### Purpose

This is the highest-risk technical assumption in the system.

If this abstraction is wrong, the rest of the architecture should change before more code is
written.

### Artifacts

- `docs/pi-agent-design.md`
- a real `pi` prototype harness
- sample workspace fixtures:
  - `today.md`
  - `inbox.md`
  - `preferences.md`
  - project docs
  - journal docs

### Definition of Done

- the agent can read, search, and edit a draft workspace
- ritual prompts like `capture`, `/start`, `/stop`, and `/weekly` work credibly
- generic file/document tools are validated as the right model boundary
- we know what prompt/context engineering is required to keep edits legible

## 2. Lock Auth and Identity

### Summary

Decide and validate the real account/auth boundary before building the durable backend contract.

### Purpose

Auth shapes:

- user id semantics
- ownership boundaries
- persistence layout
- runtime authorization

This is a stable seam and should be locked before the rest of the stack grows around it.

### Artifacts

- auth decision notes
- Cognito setup
- token verification path
- user/account mapping rules

### Definition of Done

- frontend auth flow is chosen
- one canonical `user_id` model is locked
- authenticated requests can be verified
- runtime actions can be scoped to a Worldly user safely

## 3. Build the Thin Real Backend Contract

### Summary

Build the smallest real product backend contract that everything else can target.

### Purpose

This gives persistence, runtime, and frontend one stable shape to build against and avoids a
throwaway local backend layer.

### Artifacts

- authenticated API routes
- run creation endpoint
- run event stream contract
- current-state query contract
- accept/reset contract

### Definition of Done

- the contract for `start run`, `stream run`, `get current state`, and `accept/reset` is fixed
- both frontend and runtime can target the same real interface
- the API shape is stable enough to build persistence and runtime behind it

## 4. Lock Real Persistence

### Summary

Implement the real snapshot persistence model:

- S3 workspace snapshots
- Postgres artifact extracts and metadata
- current snapshot pointers

### Purpose

This locks the durable state model early and avoids rewriting a local storage engine later.

### Artifacts

- snapshot object key strategy
- snapshot metadata tables
- artifact extract tables
- hydration/persist adapter
- diff and accept/reset logic

### Definition of Done

- accepted snapshots can be loaded from object storage
- draft snapshots can be persisted and discarded
- Postgres reflects current extracted state
- acceptance produces a new accepted snapshot deterministically
- reset/discard leaves accepted state untouched

## 5. Build the Agent Runtime

### Summary

Stand up the long-running ritual runtime against the real backend contract and real persistence.

### Purpose

This creates the durable execution boundary between CRUD and long-running reasoning without
introducing temporary infrastructure.

### Artifacts

- runtime service boundary
- structured event stream
- runtime filesystem hydration
- ritual execution loop

### Definition of Done

- a ritual run can start against a real hydrated draft workspace
- the runtime can stream progress and assistant output
- the runtime can ask follow-up questions mid-run
- the runtime can produce a reviewable draft state

## 6. Build the Primary Frontend Loop

### Summary

Implement the core product loop against the real backend contract.

### Purpose

This proves the UX on top of the same contract that production will use.

### Artifacts

- mobile-first `Home`
- ritual thread
- `View edits`
- weekly question-loop UI
- acceptance flow

### Definition of Done

- the user can start from `Home`
- a ritual can stream progress into the thread
- weekly can ask questions while background work continues
- a proposal can be reviewed and accepted
- the result updates visible canonical state

## 7. Ship `/start` End to End

### Summary

Make one ritual fully real on the actual stack.

### Purpose

`/start` exercises the most important mechanics:

- context assembly
- planning
- staged edits
- review
- acceptance

### Artifacts

- start-day prompt/behavior contract
- context assembly logic
- review summary generation
- today update policy

### Definition of Done

- the user can run `/start` from the real UI
- the runtime reads the correct workspace context
- the system stages or accepts the right mutations
- the user can review and accept the result

## 8. Ship Capture End to End

### Summary

Implement capture as its own first-class path, including auto-accept rules and journal routing.

### Purpose

Capture is a different product shape from review-heavy rituals.

It needs its own policy before the product is complete.

### Artifacts

- capture routing rules
- inbox vs journal policy
- auto-accept behavior
- conversational capture refinement

### Definition of Done

- quick capture can append to inbox without explicit review when appropriate
- reflective capture can create or update journal artifacts
- follow-up capture can refine the most recent captured item
- capture writes durable state through the same snapshot model

## 9. Ship `/stop` and `/weekly`

### Summary

Add the other two core rituals once `/start` and capture are solid.

### Purpose

These validate:

- done/history usage
- weekly question loops
- reflection and preference updates

### Artifacts

- shutdown ritual logic
- weekly review logic
- done/history queries
- preference update policy

### Definition of Done

- `/stop` can create done/journal/preference updates
- `/weekly` can ask questions, reason over history, and make grounded updates
- both rituals end in coherent accepted or staged state transitions

## 10. Add Secondary Surfaces

### Summary

Add the non-core browsing surfaces only after the ritual loop is real.

### Purpose

These surfaces are important, but they should sit on top of proven state and ritual flows.

### Artifacts

- projects
- history
- journal
- preferences

### Definition of Done

- users can browse current project, journal, and history artifacts
- current and past conversation artifacts are readable
- these surfaces reflect canonical persisted state

## 11. Harden Deployment and Operations

### Summary

Only after the product loop works, lock the hosted topology.

### Purpose

Infra should follow product reality, not lead it.

### Artifacts

- hosted frontend
- hosted runtime
- hosted CRUD API
- Cognito wiring
- S3/Postgres provisioning
- logs/metrics/error tracking

### Definition of Done

- the app can run end to end in the target cloud setup
- auth, CRUD, runtime, and storage all work together
- backups, logs, and basic operational visibility exist
