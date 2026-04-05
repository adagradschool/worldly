# Worldly Runtime

This is the separate runtime-side scaffold for Worldly.

Current scope:

- consume runtime-issued run tokens
- fetch runtime bootstrap from the CRUD API
- hydrate the accepted workspace snapshot from S3 into an isolated temp directory
- run `pi` against the hydrated draft workspace with generic file tools
- write progress events and status updates back through the CRUD runtime contract
- expose AgentCore-compatible runtime endpoints:
  - `GET /ping`
  - `POST /invocations`
  - `GET /ws` (WebSocket upgrade)

This is still intentionally narrow.

It proves the service boundary and the real `pi` execution loop before richer conversational
session state is wired.

## Env

Use:

```env
AGENT_RUNTIME_CRUD_BASE_URL=https://z3xphot9b7.execute-api.us-east-1.amazonaws.com
SNAPSHOT_BUCKET_NAME=worldly-dev-654654240130-snapshots
AWS_REGION=us-east-1
OPENROUTER_API_KEY_SECRET_ID=worldly/dev/openrouter-api-key
```

## Install

```bash
cd services/runtime
npm install
```

## Smoke Run

```bash
node run-smoke.mjs --runtime-token <token>
```

This will:

1. fetch runtime bootstrap
2. hydrate the accepted snapshot locally
3. append progress events
4. mark the run `awaiting_review`

## Pi Run

```bash
node run-agent.mjs --runtime-token <token>
```

This will:

1. fetch runtime bootstrap
2. hydrate the accepted snapshot locally
3. inject `WORLDLY.md`
4. run `pi` against generic file tools
5. send assistant text and diff information back as runtime events
6. move the run to `awaiting_review`

## AgentCore Notes

The runtime is now shaped for Bedrock AgentCore:

- `/ping` for health
- `/invocations` for HTTP invoke requests
- `/ws` for bidirectional ritual chat

The current HTTP and WebSocket paths already stream runtime events back to the caller, but the
full "continue the same ritual draft across many turns" session model is still an active area of
work.
