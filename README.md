# Worldly

This repo now contains the first working vertical slice of Worldly:

- docs and wireframes
- AWS infra via CDK
- Cognito auth
- CRUD API on Lambda + API Gateway
- Aurora + S3 snapshot persistence
- managed AgentCore runtime running `pi`
- a minimal Next.js web app scaffold under [web](/Users/ada/fun/worldly/web)

Primary docs:

- [Product](/Users/ada/fun/worldly/docs/product.md)
- [Thesis](/Users/ada/fun/worldly/docs/thesis.md)
- [System Design](/Users/ada/fun/worldly/docs/system-design.md)
- [Data Model](/Users/ada/fun/worldly/docs/data-model.md)
- [Tech Stack](/Users/ada/fun/worldly/docs/tech-stack.md)
- [Pi Agent Design](/Users/ada/fun/worldly/docs/pi-agent-design.md)
- [Mobile Wireframes](/Users/ada/fun/worldly/docs/wireframes.html)
- [Desktop Wireframes](/Users/ada/fun/worldly/docs/wireframes-desktop.html)

Implementation roots:

- [infra](/Users/ada/fun/worldly/infra)
- [services/api](/Users/ada/fun/worldly/services/api)
- [services/runtime](/Users/ada/fun/worldly/services/runtime)
- [web](/Users/ada/fun/worldly/web)
