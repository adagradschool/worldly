# Pi Workspace Prototype

This prototype derisks the `pi` boundary before the real backend exists.

It uses the real `@mariozechner/pi-agent-core` runtime with a fake Markdown draft workspace and
generic document tools.

## What It Simulates

- accepted Markdown artifacts
- draft workspace per run
- generic file/document tools
- unified diffs against accepted state
- a real model loop through `pi` agent core

## Directory Layout

- `fixtures/accepted/` - accepted canonical state
- `drafts/<run_id>/` - draft workspace copies
- `workspace.mjs` - draft workspace engine
- `tools.mjs` - generic workspace tools
- `run-agent.mjs` - `pi` runner for a single ritual prompt
- `package.json` - isolated prototype dependencies

## Install

```bash
npm install --prefix prototypes/pi_workspace
```

## Run

The runner expects `OPENROUTER_API_KEY` in the environment.

Start a one-off run:

```bash
OPENROUTER_API_KEY=... \
node prototypes/pi_workspace/run-agent.mjs \
  --prompt "Start my day from current state. Keep it realistic."
```

Run a ritual-shaped prompt:

```bash
node prototypes/pi_workspace/run-agent.mjs --command start
node prototypes/pi_workspace/run-agent.mjs --command stop --prompt "Work is done. I had a hard day and want to log that."
node prototypes/pi_workspace/run-agent.mjs --command weekly
node prototypes/pi_workspace/run-agent.mjs --command capture --prompt "Call landlord on Friday morning about the lease."
```

Run the eval set:

```bash
node prototypes/pi_workspace/evals/run-evals.mjs
node prototypes/pi_workspace/evals/run-evals.mjs --suite stretch
node prototypes/pi_workspace/evals/run-evals.mjs --suite all
```

## Real pi Commands

There is also a real `pi` extension at `pi-extension/worldly-rituals.ts`.

It registers:

- `/capture`
- `/start`
- `/stop`
- `/weekly`

Example usage with a locally installed `pi`:

```bash
pi --extension ./prototypes/pi_workspace/pi-extension/worldly-rituals.ts
```

The extension injects ritual-shaped prompts derived from the real GTD system prompts in `~/gtd`.

Reuse an existing draft:

```bash
OPENROUTER_API_KEY=... \
node prototypes/pi_workspace/run-agent.mjs \
  --run-id run_abc12345 \
  --prompt "Add one hour of Worldly UX design to post-work."
```

Use a specific model id:

```bash
OPENROUTER_API_KEY=... \
PI_WORKSPACE_MODEL="qwen/qwen3.6-plus:free" \
node prototypes/pi_workspace/run-agent.mjs \
  --prompt "Inbox this: call landlord on Friday."
```

## Ritual Tasks To Test

Use this prototype to test whether the model can naturally operate on the workspace for:

- quick capture
- `/start`
- `/stop`
- `/weekly`

The point is not product polish.
The point is whether a generic Markdown draft workspace is strong enough as the model boundary.
