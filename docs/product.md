# Product Spec

## Product Name

*Worldly*

## One-Line Description

A warm but reality-based personal planning copilot that helps users stay grounded in their real context and make better plans from actual state rather than mood or avoidance.

## Product Thesis

People do not usually fail because they lack goals, ambition, or intelligence. They fail because their personal system loses contact with reality. Open loops accumulate, plans decay, energy changes, context gets lost, and the system becomes harder to trust and maintain.

*Worldly* is designed to help users continuously recover, maintain, and use that contact with reality.

It combines:

- a GTD-inspired context-creation layer,
- a reflective reasoning layer,
- structured rituals,
- and calibrated challenge.

The product should feel emotionally safe at the point of capture, reflection, and course correction, but intellectually honest once enough context is available to form a view.

## Product Wedge

The first wedge is not generic life coaching and not abstract bias-checking.

The first wedge is:

helping users maintain a trustworthy personal system and produce realistic plans from reconstructed current context.

Bias-checking, journaling, and mental models matter, but they matter inside this loop:

1. recover context,
2. reconstruct current state,
3. produce a realistic plan,
4. review the result,
5. commit the new state.

## Target User

### Primary ICP

Reflective, high-agency people who want a strong personal system, often have one in partial form, and struggle to keep it aligned with reality over time.

They tend to:

- keep notes, tasks, or journals inconsistently,
- care about self-awareness and better decision-making,
- dislike shame-based productivity systems,
- want low-friction ways to recover and regroup when their system slips,
- and value transparent, durable state over purely proprietary black boxes.

### Non-Goals for V1

The initial product is not optimized for:

- users who want a simple todo list,
- users who do not want to maintain any context at all,
- teams,
- therapy use cases,
- or fully autonomous life management.

## User Problem

When users lose contact with their planning or note-taking system, regaining a trustworthy picture of current reality becomes disproportionately hard.

The hard part is not entering tasks. The hard parts are:

- reconstructing what is still true,
- deciding what still matters,
- discarding stale obligations,
- reconciling emotional state with planned work,
- and producing a believable next plan.

Existing tools either:

- require manual clerical effort,
- lose context across time,
- provide shallow encouragement,
- or give generic advice with weak grounding.

## Product Principles

### 1. Warm Intake, Honest Synthesis

The system should reduce shame and friction at the point of capture and recovery.

It should not reduce standards. Once it has enough context, it should synthesize clearly and challenge weak reasoning when warranted.

### 2. The User Reviews State Transitions, Not Authors State by Hand

Users should interact primarily through *Worldly*, not by manually operating the artifact system.

The underlying state remains transparent and durable, but the AI should handle most of the clerical work.

### 3. Current State First, History on Demand

Default reasoning should focus on the current canonical state.

History should become first-class during inherently longitudinal workflows such as weekly review, recovery after system slippage, and plan-versus-outcome analysis.

### 4. Structured Context Beats Prompt Recall

The assistant should reason over explicit artifacts, not rely on the user to remember everything worth mentioning in the prompt.

### 5. Extensibility Through Lenses, Not Product Sprawl

New domains should come in as `lenspacks` over the same core context model.

### 6. The App Comes First, The Runtime Is Optional

The main product should work as a normal application.

Users should be able to sign in, capture notes, make plans, review changes, commit state, and use lenspacks without needing any agent runtime.

If a runtime is connected later, it should expand execution and automation capabilities without redefining the core product.

## Core Entities

The first version should support these core artifacts:

- `inbox`
- `today`
- `done`
- `preferences`
- `journal`
- `projects.context`
- `projects.next_steps`

The first version should also support these higher-level concepts:

- facts
- preferences
- commitments
- observations
- hypotheses
- decisions
- outcomes

## Primary Workflows

### 1. Quick Capture

User goal:
capture an open loop, note, thought, or obligation with minimal friction.

System behavior:

- accept natural language input,
- classify it,
- write it to the appropriate artifact,
- and optionally present a lightweight review before commit.

### 2. Re-Grounding

User goal:
recover a trustworthy view of current reality when the system feels stale, incomplete, or out of sync.

System behavior:

- inspect current artifacts,
- identify what is likely stale versus live,
- compress backlog aggressively,
- ask only high-signal clarification questions,
- reconstruct current commitments and constraints,
- and propose a refreshed state for review.

This is one important journey archetype, especially when the user's system has drifted out of sync with reality.

### 3. Planning

User goal:
turn current state into a realistic plan.

System behavior:

- read inbox, project state, preferences, journal context, and recent outcomes,
- account for energy and emotional context,
- apply relevant lenspacks,
- detect obvious overcommitment or avoidance,
- and produce a small set of concrete commitments.

Primary output:

- updated `today`,
- clarified next actions,
- and a summary of what was deprioritized or left unresolved.

### 4. Work Shutdown

User goal:
close a work block without losing momentum.

System behavior:

- capture what was finished,
- record what remains open,
- preserve resumption context,
- update project next steps,
- and propose changes for commit.

### 5. Post-Work Shutdown

User goal:
close the day or post-work period with clarity.

System behavior:

- record what happened,
- reconcile plan versus reality,
- capture emotional or energy context,
- and append useful evidence to journal or done artifacts.

### 6. Weekly Review

User goal:
reflect across a longer time horizon.

System behavior:

- reason over semantic history plus current state,
- detect recurrent system-slippage patterns,
- surface plan-versus-outcome mismatches,
- identify where preferences or assumptions seem wrong,
- and suggest process changes.

## Interaction Model

The primary UX is conversational.

Users should mostly talk to *Worldly* in natural language. The artifacts remain visible and inspectable, but they are the state substrate, not the main interaction surface.

The system should feel:

- frictionless during input,
- structured during synthesis,
- and transparent during review.

An external runtime is optional.

Core workflows should remain available even when no runtime is connected.

## Write Model

*Worldly* should use a staged write model.

During a ritual, it can prepare broad updates across artifacts. After the ritual, it presents:

- a human-readable change summary,
- with optional raw diffs.

The user then:

- commits the proposed changes,
- or discards them.

The history model should be:

- linear,
- non-branching,
- and semantically typed.

Each accepted state transition should record metadata such as:

- ritual type,
- timestamp,
- user intent,
- artifacts touched,
- lenspacks applied,
- and semantic summary.

## Lenspacks

`Lenspacks` are structured reasoning modules that can be applied to user context.

Examples:

- cognitive bias review
- Munger-style inversion
- realistic daily planning
- founder decision hygiene
- relationship repair check-in
- energy-aware planning

Each lenspack may define:

- when to apply,
- questions to ask,
- failure modes to check,
- biases to inspect,
- output format,
- and recommendation style.

V1 should ship with a small set of first-party lenspacks rather than a marketplace.

## Response Contract

The assistant's responses should usually cover:

1. what appears true,
2. what is unclear,
3. what assumptions are active,
4. what distortions or biases may be present,
5. what options exist,
6. what it recommends,
7. and what should happen next.

Not every response must spell out all seven items explicitly, but the reasoning should be legible in those terms.

## Cross-Platform Surfaces

The product should support multiple surfaces because capture and planning happen away from the desk.

Priority surfaces:

- terminal
- mobile-friendly interface
- chat-style interface
- web review UI

The product should preserve one coherent state model across all surfaces.

## Architecture

### Layer 1: Context Creation

This is the GTD-inspired system built into *Worldly*:

- capture
- planning artifacts
- journals
- project context
- preferences
- done logs

### Layer 2: Reasoning and Calibration

This is the core intelligence:

- world model construction
- planning synthesis
- bias checks
- lenspack application
- re-grounding logic
- ritual execution
- semantic history analysis

### Layer 3: Runtime and Delivery

This handles presence and interfaces across surfaces.

A runtime such as OpenClaw may be a strong fit for this layer, while *Worldly* owns the context model, rituals, and reasoning.

## MVP Scope

V1 should do a small number of things well:

- ingest or create the GTD-inspired artifact structure,
- support natural-language quick capture,
- support re-grounding when the system is stale or out of sync,
- support planning,
- support work shutdown,
- support post-work shutdown,
- use staged review-before-commit,
- and ship with a few first-party lenspacks.

V1 does not need:

- team collaboration
- open plugin marketplace
- full book ingestion pipeline
- complex automation graph
- branching state model
- or broad domain coverage

## Success Metrics

The product is working if users show:

- faster recovery of trustworthy state
- more frequent capture
- higher ratio of believable plans to abandoned plans
- better plan-versus-outcome alignment
- lower clerical effort maintaining the system
- and repeated trust in the assistant's planning output

Qualitative signals also matter:

- “I can recover the system without shame.”
- “I feel more grounded.”
- “The plan feels realistic.”
- “It catches things I would have rationalized away.”

## Risks

### 1. Sycophancy

The assistant becomes warm but not useful.

### 2. Performative Contrarianism

The assistant becomes oppositional in a shallow way.

### 3. State Drift

The assistant writes clean-looking but semantically wrong state.

### 4. Reflection Without Execution

The system becomes insightful but not action-producing.

### 5. Capture Burden

The system still requires too much discipline from the user.

### 6. Product Sprawl

The product expands into too many life domains before the core loop is solid.

## Open Questions

- How much clarification should re-grounding flows ask before proposing a refreshed state?
- Which rituals deserve mandatory review versus lightweight review?
- How aggressively should the system prune stale commitments during re-grounding?
- What are the first three lenspacks that create the most value?
- Which surface should be primary for V1?

## Product Definition

*Worldly* is a warm, transparent, and reality-based personal planning copilot. It helps users maintain a trustworthy personal system, recover clear current context when needed, and plan from real state rather than aspiration or avoidance. It uses structured artifacts as durable state, conversational interaction as primary UX, staged commits for trust, and lenspacks for extensible reasoning.
