#!/usr/bin/env node
import { App } from "aws-cdk-lib";

import { WorldlyApiStack } from "../lib/worldly-api-stack";
import { WorldlyAuthStack } from "../lib/worldly-auth-stack";
import { WorldlyDbStack } from "../lib/worldly-db-stack";
import { WorldlyRuntimeStack } from "../lib/worldly-runtime-stack";

function parseCsv(value: string | undefined, fallback: string[]) {
  if (!value) return fallback;
  return value
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);
}

const app = new App();

const stage = (app.node.tryGetContext("stage") as string | undefined) ?? process.env.WORLDLY_STAGE ?? "dev";
const callbackUrls = parseCsv(process.env.WORLDLY_CALLBACK_URLS, [
  "http://localhost:3000/auth/callback",
  "http://localhost:5173/auth/callback",
]);
const logoutUrls = parseCsv(process.env.WORLDLY_LOGOUT_URLS, [
  "http://localhost:3000",
  "http://localhost:5173",
]);
const domainPrefix =
  (app.node.tryGetContext("domainPrefix") as string | undefined) ?? process.env.WORLDLY_COGNITO_DOMAIN_PREFIX;
const allowedOrigins = parseCsv(process.env.WORLDLY_ALLOWED_ORIGINS, [
  "http://localhost:3000",
  "http://localhost:5173",
]);
const openRouterSecretName =
  (app.node.tryGetContext("openRouterSecretName") as string | undefined) ??
  process.env.WORLDLY_OPENROUTER_SECRET_NAME ??
  `worldly/${stage}/openrouter-api-key`;
const env = {
  account: process.env.CDK_DEFAULT_ACCOUNT,
  region: process.env.CDK_DEFAULT_REGION,
};

const authStack = new WorldlyAuthStack(app, `WorldlyAuth-${stage}`, {
  env,
  stage,
  callbackUrls,
  logoutUrls,
  domainPrefix,
});

const dbStack = new WorldlyDbStack(app, `WorldlyDb-${stage}`, {
  env,
  stage,
});

const apiStack = new WorldlyApiStack(app, `WorldlyApi-${stage}`, {
  env,
  stage,
  auth: authStack,
  db: dbStack,
  allowedOrigins,
});

new WorldlyRuntimeStack(app, `WorldlyRuntimeManaged-${stage}`, {
  env,
  stage,
  auth: authStack,
  db: dbStack,
  apiBaseUrl: apiStack.api.apiEndpoint,
  openRouterSecretName,
});
