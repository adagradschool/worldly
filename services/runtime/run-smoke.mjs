import process from "node:process";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

import { config as loadEnv } from "dotenv";

import { createCrudClient } from "./lib/crud-client.mjs";
import { createObjectStore } from "./lib/object-store.mjs";
import { decodeRuntimeTokenUnsafe } from "./lib/runtime-token.mjs";
import { hydrateSnapshotWorkspace } from "./lib/snapshot-workspace.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
loadEnv({ path: resolve(__dirname, "../../.env.local") });
loadEnv({ path: resolve(__dirname, ".env.local"), override: false });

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
  const baseUrl = process.env.AGENT_RUNTIME_CRUD_BASE_URL || process.env.NEXT_PUBLIC_API_BASE_URL;
  const bucket = process.env.SNAPSHOT_BUCKET_NAME;

  if (!baseUrl) throw new Error("AGENT_RUNTIME_CRUD_BASE_URL or NEXT_PUBLIC_API_BASE_URL is not set");
  if (!bucket) throw new Error("SNAPSHOT_BUCKET_NAME is not set");

  const tokenPayload = decodeRuntimeTokenUnsafe(args.runtimeToken);
  const runId = args.runId || tokenPayload.runId;
  const crud = createCrudClient({ baseUrl });
  const objectStore = createObjectStore({
    region: process.env.AWS_REGION || process.env.AWS_DEFAULT_REGION || "us-east-1",
  });

  await crud.appendRunEvent({
    runtimeToken: args.runtimeToken,
    runId,
    eventType: "status",
    payload: { label: "Hydrating accepted workspace" },
  });

  const bootstrap = await crud.getRuntimeBootstrap({
    runtimeToken: args.runtimeToken,
    runId,
  });

  const workspace = bootstrap.baseSnapshot
    ? await hydrateSnapshotWorkspace({
        bucket,
        objectStore,
        objectKey: bootstrap.baseSnapshot.objectKey,
      })
    : null;

  try {
    const files = workspace ? await workspace.listFiles() : [];
    await crud.appendRunEvent({
      runtimeToken: args.runtimeToken,
      runId,
      eventType: "message_delta",
      payload: {
        text: files.length
          ? `Hydrated ${files.length} files: ${files.join(", ")}`
          : "No base snapshot files to hydrate.",
      },
    });

    await crud.updateRunStatus({
      runtimeToken: args.runtimeToken,
      runId,
      status: "awaiting_review",
      summaryText: "Runtime smoke path completed",
    });

    process.stdout.write(
      JSON.stringify(
        {
          runId,
          ritualType: bootstrap.run.ritualType,
          baseSnapshotId: bootstrap.baseSnapshot?.id ?? null,
          files,
          workspaceRoot: workspace?.rootDir ?? null,
        },
        null,
        2,
      ) + "\n",
    );
  } finally {
    if (workspace && !args.keep) {
      await workspace.cleanup();
    }
  }
}

main().catch((error) => {
  process.stderr.write(`${error.stack || error.message}\n`);
  process.exitCode = 1;
});
