# Cognito Dev Setup

## Deliverable

The project now has a working Cognito dev setup in `us-east-1` for web auth.

Created resources:

- User pool: `worldly-dev`
- User pool id: `us-east-1_W4oI4VjTo`
- App client: `worldly-web-dev`
- App client id: `7d9nafgfglr3qqobgcglnp2o8b`
- Managed login domain: `worldly-dev-654654240130`

AWS account:

- Account id: `654654240130`
- Region: `us-east-1`

## Current Auth Shape

Configured now:

- email sign-in
- self sign-up enabled
- email auto-verification
- Cognito-managed email delivery
- OAuth code flow for web
- no client secret
- no MFA
- no social providers yet
- no passwordless email OTP yet

Password policy:

- minimum length `12`
- uppercase required
- lowercase required
- number required
- symbols not required

## Frontend Env Values

Use these in local frontend config:

```env
NEXT_PUBLIC_AWS_REGION=us-east-1
NEXT_PUBLIC_COGNITO_USER_POOL_ID=us-east-1_W4oI4VjTo
NEXT_PUBLIC_COGNITO_USER_POOL_CLIENT_ID=7d9nafgfglr3qqobgcglnp2o8b
```

## Hosted Login URLs

Managed login base:

```text
https://worldly-dev-654654240130.auth.us-east-1.amazoncognito.com
```

Authorize URL for local web app:

```text
https://worldly-dev-654654240130.auth.us-east-1.amazoncognito.com/oauth2/authorize?client_id=7d9nafgfglr3qqobgcglnp2o8b&response_type=code&scope=openid+email+profile&redirect_uri=http://localhost:3000/auth/callback
```

Local callbacks currently configured:

- `http://localhost:3000/auth/callback`
- `http://localhost:5173/auth/callback`

Local logout URLs currently configured:

- `http://localhost:3000`
- `http://localhost:5173`

## Backend Verification Values

Issuer:

```text
https://cognito-idp.us-east-1.amazonaws.com/us-east-1_W4oI4VjTo
```

JWKS:

```text
https://cognito-idp.us-east-1.amazonaws.com/us-east-1_W4oI4VjTo/.well-known/jwks.json
```

## Notes

- This is a dev setup, not production-hardened auth.
- These resources were created manually and are currently unmanaged by CDK.
- The new CDK app lives under `infra/` and should be the source of truth going forward.
- We should add real Vercel callback/logout URLs once the frontend project exists.
- We should decide whether V1 wants:
  - Cognito hosted login,
  - custom UI over Cognito APIs,
  - or passwordless email OTP.
- Social login can be added later without changing the core identity model.
