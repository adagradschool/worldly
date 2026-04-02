# Render OpenClaw

This repo now includes a Render Blueprint for hosting OpenClaw separately from the main `worldly` app.

## Files

- [`render.yaml`](/Users/ada/fun/worldly/render.yaml)
- [`deploy/openclaw-render/Dockerfile`](/Users/ada/fun/worldly/deploy/openclaw-render/Dockerfile)
- [`deploy/openclaw-render/proxy/go.mod`](/Users/ada/fun/worldly/deploy/openclaw-render/proxy/go.mod)
- [`deploy/openclaw-render/proxy/main.go`](/Users/ada/fun/worldly/deploy/openclaw-render/proxy/main.go)

## What It Deploys

The Render service is:

- one Docker web service
- based on the official `ghcr.io/openclaw/openclaw` image
- wrapped in Render's token-auth proxy
- backed by a persistent disk at `/data`

This follows Render's official OpenClaw deployment template.

## Important Constraints

- Render's docs say this uses paid resources.
- The smallest supported instance is `plan: pro`.
- A persistent disk is required.
- Some OpenClaw macOS-native capabilities will not work on Render.

Source:

- [Render docs: Deploy OpenClaw on Render](https://render.com/docs/deploy-openclaw)

## Deploy

1. Push this repo to GitHub.
2. In Render, choose `New > Blueprint`.
3. Connect the repo.
4. Render will read [`render.yaml`](/Users/ada/fun/worldly/render.yaml).
5. Keep `OPENCLAW_GATEWAY_TOKEN`.
6. Leave provider API keys empty if users will bring their own OAuth or account-linked provider auth.
7. Only set provider API keys if you want a shared fallback provider mode.
8. Deploy the blueprint.

After deploy:

- visit the generated `onrender.com` URL
- get `OPENCLAW_GATEWAY_TOKEN` from the Render Environment page
- paste it into the OpenClaw auth screen
- then connect provider auth per user inside the runtime flow

## Why It Is Separate

This blueprint is for the optional OpenClaw runtime, not the main `worldly` web app.

That keeps the architecture clean:

- `worldly` app = product, data, rituals, UI
- `openclaw` on Render = optional remote runtime

## Auth Model

There are two separate auth layers:

- `OPENCLAW_GATEWAY_TOKEN`
  - protects access to the hosted OpenClaw runtime
  - this is required
- provider auth
  - OpenAI/Codex OAuth, Anthropic keys, or other provider connections used for inference
  - this can be user-owned

The intended product direction is:

- shared gateway protection at the runtime boundary
- user-owned provider auth for inference
- shared provider API keys only as optional fallback
