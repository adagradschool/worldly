# Tech Stack

## Current Proposal

### Frontend

- `Vercel`
- mobile-first web app

Reason:

- fast iteration
- cheap to start
- easy preview deploys

### Auth

- `Amazon Cognito`

Use cases:

- email-based sign-in
- passwordless email OTP if desired
- social login

### CRUD Backend

- `AWS Lambda`
- likely behind API Gateway or an equivalent HTTP front door

Responsibilities:

- auth verification
- CRUD
- staging
- commits
- artifact/document queries

### Agent Runtime

- separate from CRUD
- `Amazon Bedrock AgentCore Runtime`

Responsibilities:

- long-running ritual execution
- streaming progress
- bidirectional ritual chat
- tool use
- proposal generation

Why:

- scales to zero
- supports HTTP streaming and WebSocket sessions
- fits intermittent ritual execution better than always-on containers

### Database

- `PostgreSQL`

Current dev path:

- `Aurora PostgreSQL Serverless v2`
- `Data API` access from the CRUD Lambda

Why:

- keeps the CRUD Lambda out of a VPC for now
- supports a very small thin backend slice
- gives us a managed Postgres-compatible base we can evolve from

### Object Storage

- `S3`

Use:

- immutable accepted workspace snapshots
- immutable draft workspace snapshots while a ritual is open
- immutable Markdown artifact version blobs

### Retrieval

- Postgres full-text search first
- embeddings later only if needed

## Stack Principles

1. Keep the frontend cheap and easy to ship.
2. Keep CRUD boring.
3. Keep long-running agent work separate from CRUD.
4. Keep canonical state in Markdown and Postgres metadata, not in runtime memory.
5. Prefer managed infrastructure until product pressure proves otherwise.

## Two-Way Door vs One-Way Door

### Two-Way Door

- frontend hosting choice
- Lambda vs small API container for CRUD
- self-hosted runtime later if AgentCore becomes constraining

### Stickier Decisions

- auth and user identity model
- canonical artifact model
- staged review / commit semantics
- DB schema and artifact version strategy
