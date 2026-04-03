# Worldly Infrastructure

This directory contains the AWS CDK app for Worldly.

Current scope:

- Cognito user pool
- web app client
- managed login domain
- outputs for frontend and backend auth integration
- Aurora PostgreSQL Serverless v2 with Data API enabled
- S3 snapshot bucket
- HTTP API + Lambda CRUD scaffold

## Stack

The current entrypoint is:

- `bin/infra.ts`

The current stack is:

- `lib/worldly-auth-stack.ts`
- `lib/worldly-db-stack.ts`
- `lib/worldly-api-stack.ts`

## Defaults

If you deploy without overrides, the stack creates a dev auth setup with:

- stage: `dev`
- callback URLs:
  - `http://localhost:3000/auth/callback`
  - `http://localhost:5173/auth/callback`
- logout URLs:
  - `http://localhost:3000`
  - `http://localhost:5173`
- Cognito domain prefix:
  - `worldly-dev-<account>-cdk`

The default domain prefix is intentionally different from the manually created dev Cognito
resources so the stack can be synthesized and deployed without colliding with them.

## Useful Commands

Install dependencies:

```bash
npm install
```

Build:

```bash
npm run build
```

Synthesize:

```bash
npm run synth
```

Diff:

```bash
npm run diff
```

Deploy:

```bash
npm run deploy
```

Watch the API stack with hotswap:

```bash
AWS_PROFILE=worldly-admin npm run watch:api
```

Run the local CRUD tests before pushing a Lambda change:

```bash
cd ../services/api
npm test
```

## Environment Overrides

You can override the defaults with:

```bash
WORLDLY_STAGE=dev
WORLDLY_CALLBACK_URLS=http://localhost:3000/auth/callback,http://localhost:5173/auth/callback
WORLDLY_LOGOUT_URLS=http://localhost:3000,http://localhost:5173
WORLDLY_COGNITO_DOMAIN_PREFIX=worldly-dev-654654240130
```

Or with CDK context:

```bash
npx cdk synth -c stage=dev -c domainPrefix=worldly-dev-654654240130
```

## Notes

- The manually created Cognito resources in `docs/cognito-dev.md` are not managed by this CDK
  app.
- `cdk watch` is configured to follow only the infra TypeScript files and the CRUD Lambda source
  under `services/api/`, so API iteration is tighter and docs/prototypes do not trigger deploys.
- Once we decide to cut over fully to IaC, we should either:
  - delete the ad hoc Cognito resources and deploy this stack cleanly, or
  - import/recreate the final production resources entirely from CDK.
