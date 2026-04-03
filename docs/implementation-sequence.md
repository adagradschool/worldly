# Implementation Sequence

## Goal

Build *Worldly* in an order that derisks the highest-uncertainty parts first and delays polish,
surface area, and infrastructure complexity until the core product loop is proven.

## Sequence

## 1. Derisk the Pi Agent Boundary

### Summary

Prototype the agent boundary as a draft Markdown workspace abstraction instead of a large
Worldly-specific tool API.

### Purpose

This is the biggest unknown in the system.

If this abstraction does not work well, the rest of the runtime design should change before more
implementation accumulates.

### Artifacts

- `docs/pi-agent-design.md`
- a prototype harness outside or inside the repo
- sample workspace fixtures:
  - `today.md`
  - `inbox.md`
  - `preferences.md`
  - one project folder
  - one journal artifact

### Definition of Done

- the agent can read, search, and edit a fake draft workspace
- the agent naturally makes small, legible document changes
- the prototype proves that generic document/file primitives are good enough
- we can clearly choose between:
  - draft workspace abstraction
  - or a more bespoke tool strategy

## 2. Lock Auth and Identity

### Summary

Decide and validate the account/auth boundary before building real backend flows.

### Purpose

Auth shapes:

- user id semantics
- ownership boundaries
- DB schema
- API contracts
- runtime authorization

### Artifacts

- auth decision notes
- Cognito setup
- token verification path
- user/account mapping rules

### Definition of Done

- frontend auth flow is chosen
- CRUD backend can verify authenticated users
- agent runtime can be scoped to a Worldly user safely
- one canonical `user_id` model is locked

## 3. Lock the Artifact + Staging Model

### Summary

Implement the minimal DB + S3 state machine for accepted versions, staged proposals, and
semantic commits.

### Purpose

This proves the storage model works before UI and agent orchestration add complexity.

### Artifacts

- DB schema
- object key strategy
- version write path
- staged change set model
- accept/reset flows

### Definition of Done

- accepted artifact versions can be created and read
- staged proposals can point to immutable proposed versions
- diffs between current and proposed state are generated cleanly
- acceptance promotes staged versions deterministically
- semantic commits are written and queryable
- reset/discard leaves accepted state untouched

## 4. Build the CRUD Backend Skeleton

### Summary

Build the boring product API around the now-validated auth and storage model.

### Purpose

This gives the frontend and runtime a clean system-of-record layer before agent complexity comes
in.

### Artifacts

- authenticated API routes
- artifact queries
- project queries
- staged change APIs
- commit/reset APIs

### Definition of Done

- the API can serve current state for home and document surfaces
- staged proposals can be created, inspected, accepted, and reset
- project and history queries work against real data

## 5. Build the Separate Agent Runtime Skeleton

### Summary

Stand up a separate long-running runtime for rituals with structured streaming.

### Purpose

This creates the execution boundary between CRUD and long-running reasoning.

### Artifacts

- ritual run creation flow
- runtime service boundary
- streaming event schema
- runtime-to-backend auth/authorization

### Definition of Done

- CRUD can create a ritual run
- runtime can attach to that run
- runtime can emit structured progress events
- frontend can subscribe to a run stream
- runtime can stage proposals through the backend

## 6. Build the Primary Frontend Loop

### Summary

Implement only the core product loop:

- `Home`
- ritual thread
- `View edits`

### Purpose

This is the main behavior of the product.

Everything else is secondary.

### Artifacts

- mobile-first home composer
- ritual thread screen
- staged edit screen
- streaming UI

### Definition of Done

- user can start from home
- a ritual can stream progress
- a proposal can become reviewable
- edits can be inspected
- acceptance can happen from the thread

## 7. Implement `/start` End to End

### Summary

Ship one full ritual from capture to accepted state.

### Purpose

`/start` exercises the most important product mechanics:

- context assembly
- planning
- staged edits
- review
- acceptance

### Artifacts

- start-day prompt/behavior contract
- context assembly logic
- plan generation logic
- review summary generation

### Definition of Done

- the user can start their day from the real UI
- the runtime reads current context correctly
- the system stages `today` and related project updates
- the user can review and accept the result

## 8. Render Live Daily State

### Summary

Implement the live `Today` rendering model that reflects accepted state.

### Purpose

This proves that plans are not just generated, but become stable visible state in the product.

### Artifacts

- `Today` surface
- preference-shaped section rendering
- current-state queries

### Definition of Done

- accepted plans render clearly
- `Today` reflects current canonical state
- desktop can use `Today` as persistent context

## 9. Implement `/stop` and `/weekly`

### Summary

Add the two next most important rituals after `/start`.

### Purpose

These validate:

- journaling/done flows
- history usage
- reflection and pattern review

### Artifacts

- shutdown ritual logic
- weekly review ritual logic
- done/journal/history queries

### Definition of Done

- `/stop` can create done/journal/preference updates
- `/weekly` can reason over current state plus recent history
- both rituals end in staged review and accepted commits

## 10. Add Secondary Surfaces

### Summary

Add the readable state surfaces around the main loop.

### Purpose

These surfaces improve transparency and browsing, but they are not needed to validate the core
product loop.

### Artifacts

- `Projects`
- `Project detail`
- `History`
- `Journal`
- `Preferences`

### Definition of Done

- users can inspect canonical documents and semantic history
- these surfaces are read-first and coherent with ritual-driven mutation

## 11. Deployment and Ops Hardening

### Summary

Only after the product loop works, harden the deployment story.

### Purpose

Avoid spending infrastructure effort before the core behavior is proven.

### Artifacts

- frontend deployment
- CRUD deployment
- runtime deployment
- observability
- backup and retention

### Definition of Done

- frontend, CRUD, runtime, DB, and object storage run in a stable environment
- auth works in deployed environments
- streaming works in deployed environments
- backups and logs exist

## Order Summary

1. Derisk the Pi agent boundary
2. Lock auth and identity
3. Lock the artifact + staging model
4. Build the CRUD backend skeleton
5. Build the separate agent runtime skeleton
6. Build the primary frontend loop
7. Implement `/start` end to end
8. Render live daily state
9. Implement `/stop` and `/weekly`
10. Add secondary surfaces
11. Deployment and ops hardening
