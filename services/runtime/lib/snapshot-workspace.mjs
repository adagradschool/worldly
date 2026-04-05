import { mkdtemp, mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { join, dirname, relative } from "node:path";
import { tmpdir } from "node:os";
import { spawn } from "node:child_process";

async function walkFiles(root, dir = root, output = []) {
  const entries = await readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = join(dir, entry.name);
    if (entry.isDirectory()) {
      await walkFiles(root, fullPath, output);
    } else if (entry.isFile()) {
      output.push(relative(root, fullPath));
    }
  }
  return output.sort();
}

async function safeRead(path) {
  try {
    return await readFile(path, "utf8");
  } catch {
    return "";
  }
}

function unifiedDiff(path, accepted, draft) {
  const before = accepted.split(/\r?\n/);
  const after = draft.split(/\r?\n/);
  const lines = [`--- ${path}`, `+++ ${path}`, "@@ draft workspace @@"];
  for (const line of before) {
    lines.push(`- ${line}`);
  }
  for (const line of after) {
    lines.push(`+ ${line}`);
  }
  return lines.join("\n");
}

export async function hydrateSnapshotWorkspace({ bucket, objectStore, objectKey, extraFiles = {} }) {
  const payload = await objectStore.getJson({ bucket, key: objectKey });
  const rootDir = await mkdtemp(join(tmpdir(), "worldly-runtime-"));
  const baselineFiles = { ...(payload.files ?? {}), ...extraFiles };

  for (const [path, content] of Object.entries(baselineFiles)) {
    const fullPath = join(rootDir, path);
    await mkdir(dirname(fullPath), { recursive: true });
    await writeFile(fullPath, content, "utf8");
  }

  return {
    rootDir,
    payload: { ...payload, files: baselineFiles },
    async readFile(relativePath) {
      return readFile(join(rootDir, relativePath), "utf8");
    },
    async writeFile(relativePath, content) {
      const fullPath = join(rootDir, relativePath);
      await mkdir(dirname(fullPath), { recursive: true });
      await writeFile(fullPath, content, "utf8");
    },
    async listFiles() {
      return walkFiles(rootDir);
    },
    async searchFiles(query) {
      const lower = query.toLowerCase();
      const results = [];
      for (const file of await walkFiles(rootDir)) {
        const text = await safeRead(join(rootDir, file));
        const lines = text.split(/\r?\n/);
        lines.forEach((line, index) => {
          if (line.toLowerCase().includes(lower)) {
            results.push({ path: file, lineNumber: index + 1, lineText: line });
          }
        });
      }
      return results;
    },
    async listDraftChanges() {
      const currentFiles = new Set(await walkFiles(rootDir));
      const baselinePaths = new Set(Object.keys(baselineFiles));
      const paths = [...new Set([...currentFiles, ...baselinePaths])].sort();
      const changed = [];
      for (const path of paths) {
        const accepted = baselineFiles[path] ?? "";
        const draft = await safeRead(join(rootDir, path));
        if (accepted !== draft) changed.push(path);
      }
      return changed;
    },
    async diff(relativePath) {
      const paths = relativePath ? [relativePath] : await this.listDraftChanges();
      const chunks = [];
      for (const path of paths) {
        const accepted = baselineFiles[path] ?? "";
        const draft = await safeRead(join(rootDir, path));
        if (accepted === draft) continue;
        chunks.push(unifiedDiff(path, accepted, draft));
      }
      return chunks.join("\n").trim();
    },
    async applyPatch(patchText) {
      const child = spawn("patch", ["-p0", "-u", "-r", "-", "--no-backup-if-mismatch"], {
        cwd: rootDir,
        stdio: ["pipe", "pipe", "pipe"],
      });

      let stdout = "";
      let stderr = "";
      child.stdout.setEncoding("utf8");
      child.stderr.setEncoding("utf8");
      child.stdout.on("data", (chunk) => {
        stdout += chunk;
      });
      child.stderr.on("data", (chunk) => {
        stderr += chunk;
      });
      child.stdin.end(patchText);

      const exitCode = await new Promise((resolveCode, reject) => {
        child.on("error", reject);
        child.on("close", resolveCode);
      });

      if (exitCode !== 0) {
        throw new Error(stderr.trim() || stdout.trim() || "patch failed");
      }

      return (stdout || stderr || "").trim();
    },
    async cleanup() {
      await rm(rootDir, { recursive: true, force: true });
    },
  };
}
