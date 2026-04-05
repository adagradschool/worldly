# Auth Integration

## Deployed Stack

The deployed CDK auth stack is:

- stack: `WorldlyAuth-dev`
- region: `us-east-1`

The deployed CDK database stack is:

- stack: `WorldlyDb-dev`
- cluster identifier: `worldly-dev-db`
- database name: `worldly`
- cluster ARN:
  `arn:aws:rds:us-east-1:654654240130:cluster:worldly-dev-db`
- secret ARN:
  `arn:aws:secretsmanager:us-east-1:654654240130:secret:WorldlyDbdevWorldlyDatabase-v1bEewbtPqkf-Jpx16h`

Deployed outputs:

- user pool id: `us-east-1_3FkBqIvME`
- user pool client id: `2j7egu9she7h7dt42l7mo8ma28`
- managed login domain: `worldly-dev-654654240130-cdk`
- managed login base URL:
  `https://worldly-dev-654654240130-cdk.auth.us-east-1.amazoncognito.com`
- CRUD API URL:
  `https://z3xphot9b7.execute-api.us-east-1.amazonaws.com`
- JWT issuer:
  `https://cognito-idp.us-east-1.amazonaws.com/us-east-1_3FkBqIvME`
- JWKS URL:
  `https://cognito-idp.us-east-1.amazonaws.com/us-east-1_3FkBqIvME/.well-known/jwks.json`
- Database:
  - `Aurora PostgreSQL Serverless v2`
  - `Data API` enabled
  - cluster ARN and secret ARN are exported by the DB stack and injected into the CRUD Lambda

## Frontend Integration

Use these env values:

```env
NEXT_PUBLIC_API_BASE_URL=https://z3xphot9b7.execute-api.us-east-1.amazonaws.com
NEXT_PUBLIC_AWS_REGION=us-east-1
NEXT_PUBLIC_COGNITO_USER_POOL_ID=us-east-1_3FkBqIvME
NEXT_PUBLIC_COGNITO_USER_POOL_CLIENT_ID=2j7egu9she7h7dt42l7mo8ma28
```

Hosted login authorize URL for local frontend:

```text
https://worldly-dev-654654240130-cdk.auth.us-east-1.amazoncognito.com/oauth2/authorize?client_id=2j7egu9she7h7dt42l7mo8ma28&response_type=code&scope=openid+email+profile&redirect_uri=http%3A%2F%2Flocalhost%3A3000%2Fauth%2Fcallback
```

Current callback URLs:

- `http://localhost:3000/auth/callback`
- `http://localhost:5173/auth/callback`

Current logout URLs:

- `http://localhost:3000`
- `http://localhost:5173`

## Backend Integration

JWT verification config:

- issuer:
  `https://cognito-idp.us-east-1.amazonaws.com/us-east-1_3FkBqIvME`
- JWKS:
  `https://cognito-idp.us-east-1.amazonaws.com/us-east-1_3FkBqIvME/.well-known/jwks.json`
- expected client id / audience:
  `2j7egu9she7h7dt42l7mo8ma28`

Claims we should rely on:

- `sub` as external stable subject
- `email` as user-visible address
- `email_verified` for any verification-sensitive flows

Do not use email as the durable identity key.

## Minimal Backend Contract

Live now:

### `GET /me`

Purpose:

- verify the JWT
- upsert the internal user record from Cognito claims
- return the canonical Worldly user payload

Current behavior:

```json
{
  "id": "internal-worldly-user-uuid",
  "email": "user@example.com",
  "displayName": "user@example.com",
  "timezone": "America/New_York",
  "authProvider": "cognito",
  "authSubject": "cognito-sub"
}
```

Notes:

- JWT auth is enforced by API Gateway + Cognito JWT authorizer
- the backend upserts `users` and `user_auth_identities`
- first successful auth also bootstraps the default workspace and accepted snapshot

### `POST /ritual-runs`

Purpose:

- require authenticated user
- create a run scoped to internal `user_id`
- return the run id and runtime authorization token

Response shape:

```json
{
  "runId": "ritual-run-uuid",
  "ritualType": "start",
  "status": "running",
  "runtimeToken": "short-lived-signed-token"
}
```

Notes:

- the run is persisted in `ritual_runs`
- `base_snapshot_id` is copied from the user's current accepted snapshot
- the returned runtime token is what the separate runtime uses for write operations
- `runtimeSessionId` is the stable session key the client should reuse for the live ritual thread

### `GET /state/home`

Purpose:

- return the lightweight home-state contract for the authenticated user

Current behavior:

- returns current `today`, `inbox`, `preferences`
- returns the latest active ritual run if present

### Runtime Write Contract

The runtime now writes through these bearer-token endpoints:

- `POST /runtime/runs/:runId/events`
- `POST /runtime/runs/:runId/status`

These routes:

- do not use the Cognito JWT authorizer
- verify the short-lived runtime token in Lambda
- ensure the token `runId` matches the path `runId`
- scope all writes to the `userId` embedded in the runtime token

## Internal Identity Model

Keep this split:

- `users.id` = internal UUID
- `user_auth_identities.provider` = `cognito`
- `user_auth_identities.subject` = Cognito `sub`

That gives us:

- provider independence later
- stable internal ownership keys
- room for account linking if needed

## Runtime Invocation Shape

The intended frontend runtime flow is:

1. authenticate with Cognito
2. call `POST /ritual-runs`
3. take the returned `runtimeToken` and `runtimeSessionId`
4. invoke the Bedrock AgentCore runtime with:
   - Cognito token for inbound auth
   - `runtimeSessionId`
   - payload containing the `runtimeToken`
5. stream ritual events through AgentCore HTTP streaming or WebSocket

The runtime still writes proposals and status back through the CRUD runtime contract.

## Immediate Next Steps

1. Wire frontend hosted-login and callback handling.
2. Wire frontend runtime invocation against AgentCore streaming.
3. Keep improving session continuity across multi-turn rituals.

## Notes

- The earlier manually created Cognito resources in `docs/cognito-dev.md` are no longer the
  preferred target.
- The CDK stack above should now be treated as the canonical auth setup for development.
