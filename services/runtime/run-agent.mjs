import process from "node:process";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

import { config as loadEnv } from "dotenv";

import { executeRun } from "./lib/execute-run.mjs";
import { createSecretsClient } from "./lib/secrets.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
loadEnv({ path: resolve(__dirname, "../../.env.local"), quiet: true });
loadEnv({ path: resolve(__dirname, ".env.local"), override: false, quiet: true });

function parseArgs(argv) {
  const args = { runtimeToken: "", runId: "", keep: false };
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === "--runtime-token") args.runtimeToken = argv[++i] ?? "";
    else if (token === "--run-id") args.runId = argv[++i] ?? "";
    else if (token === "--keep") args.keep = true;
  }
  if (!args.runtimeToken) {
    throw new Error("Missing --runtime-token");
  }
  return args;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const secrets = createSecretsClient({
    region: process.env.AWS_REGION || process.env.AWS_DEFAULT_REGION || "us-east-1",
  });

  const result = await executeRun({
    runtimeToken: args.runtimeToken,
    runId: args.runId,
    keep: args.keep,
    resolveSecretString: (secretId) => secrets.getSecretString(secretId),
  });

  process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
}

main().catch((error) => {
  process.stderr.write(`${error.stack || error.message}\n`);
  process.exitCode = 1;
});
