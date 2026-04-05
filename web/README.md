# Worldly Web

Minimal Next.js frontend for the primary ritual loop.

Current scope:

- Cognito hosted login redirect
- auth callback with PKCE
- server-side proxy routes for CRUD and AgentCore invocation
- home surface with:
  - sign in
  - capture dock
  - `Start your day`
  - streamed ritual thread

## Required env

Use the root [.env.example](/Users/ada/fun/worldly/.env.example) values relevant to the web app:

```env
WORLDLY_APP_BASE_URL=http://localhost:3000
WORLDLY_API_BASE_URL=https://z3xphot9b7.execute-api.us-east-1.amazonaws.com
WORLDLY_COGNITO_CLIENT_ID=2j7egu9she7h7dt42l7mo8ma28
WORLDLY_COGNITO_BASE_URL=https://worldly-dev-654654240130-cdk.auth.us-east-1.amazoncognito.com
WORLDLY_AGENT_RUNTIME_ARN=arn:aws:bedrock-agentcore:us-east-1:654654240130:runtime/worldly_runtime_dev_managed-Ltzhxe2Dy3
WORLDLY_AGENT_RUNTIME_QUALIFIER=dev
AWS_REGION=us-east-1
```

## Run

```bash
cd web
npm install
npm run dev
```
