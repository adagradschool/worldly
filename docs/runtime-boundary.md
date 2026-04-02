# Runtime Boundary

## Purpose

*Worldly* should not depend on an agent runtime to deliver its core value.

The web app, auth, artifacts, commits, lenspacks, and planning flows are the product. An agent runtime is an optional execution layer that can be connected later.

## What Stays in Worldly

These concerns belong to the core application:

- account auth
- artifact storage
- staged changes
- commit history
- lenspacks
- planning and review UI
- reasoning orchestration
- retrieval over current state and history

These features should work whether or not a runtime is connected.

## What Moves Behind the Runtime Boundary

These concerns belong behind the optional runtime boundary:

- browser automation
- web research
- long-running background tasks
- messaging connectors
- external tool execution

These are useful, but they are not required for v1.

## API Shape

The app should speak to a runtime through a small contract:

- `getRuntimeStatus()`
- `dispatchTask(task)`
- `getTask(taskId)`

The runtime advertises capabilities rather than forcing the app to know the implementation details.

Example capabilities:

- `browse_web`
- `run_background_job`
- `send_message`
- `use_openclaw_surface`

## Product Behavior

If no runtime is connected:

- planning still works
- review still works
- journaling still works
- commits still work
- runtime-backed actions stay hidden or disabled

If a runtime is connected:

- the app can offer richer workflows without changing the core data model

## Why This Matters

This keeps the product architecture honest.

Without this split, the hosted runtime starts dictating the entire product design. With the split, *Worldly* can remain a normal application that optionally grows into a more agentic system later.
