import { randomBytes } from "node:crypto";
import { readFile, rm, writeFile, mkdir, readdir, cp } from "node:fs/promises";
import { dirname, join, relative } from "node:path";
import { spawn } from "node:child_process";

export class DraftWorkspace {
  constructor(rootDir) {
    this.rootDir = rootDir;
    this.acceptedRoot = join(rootDir, "fixtures", "accepted");
    this.draftsRoot = join(rootDir, "drafts");
  }

  async initRun(runId) {
    const id = runId ?? `run_${randomBytes(4).toString("hex")}`;
    const draftRoot = join(this.draftsRoot, id);
    await cp(this.acceptedRoot, draftRoot, { recursive: true, errorOnExist: true, force: false });
    return id;
  }

  async resetRun(runId) {
    await rm(this.getDraftRoot(runId), { recursive: true, force: true });
  }

  getDraftRoot(runId) {
    return join(this.draftsRoot, runId);
  }

  async listFiles(runId) {
    return await listRelativeFiles(this.getDraftRoot(runId));
  }

  async readFile(runId, relativePath) {
    return await readFile(this.resolveDraftPath(runId, relativePath), "utf8");
  }

  async writeFile(runId, relativePath, content) {
    const path = this.resolveDraftPath(runId, relativePath);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, content, "utf8");
  }

  async searchFiles(runId, query) {
    const lower = query.toLowerCase();
    const results = [];
    for (const file of await this.listFiles(runId)) {
      const text = await this.readFile(runId, file);
      const lines = text.split(/\r?\n/);
      lines.forEach((line, index) => {
        if (line.toLowerCase().includes(lower)) {
          results.push({ path: file, lineNumber: index + 1, lineText: line });
        }
      });
    }
    return results;
  }

  async listDraftChanges(runId) {
    const acceptedFiles = new Set(await listRelativeFiles(this.acceptedRoot));
    const draftFiles = new Set(await listRelativeFiles(this.getDraftRoot(runId)));
    const paths = [...new Set([...acceptedFiles, ...draftFiles])].sort();
    const changed = [];
    for (const path of paths) {
      const accepted = await safeRead(join(this.acceptedRoot, path));
      const draft = await safeRead(join(this.getDraftRoot(runId), path));
      if (accepted !== draft) changed.push(path);
    }
    return changed;
  }

  async diff(runId, relativePath) {
    const paths = relativePath ? [relativePath] : await this.listDraftChanges(runId);
    const chunks = [];
    for (const path of paths) {
      const accepted = await safeRead(join(this.acceptedRoot, path));
      const draft = await safeRead(join(this.getDraftRoot(runId), path));
      if (accepted === draft) continue;
      chunks.push(unifiedDiff(path, accepted, draft));
    }
    return chunks.join("\n").trim();
  }

  async applyPatch(runId, patchText) {
    const draftRoot = this.getDraftRoot(runId);
    const child = spawn("patch", ["-p0", "-u", "-r", "-", "--no-backup-if-mismatch"], {
      cwd: draftRoot,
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
  }

  resolveDraftPath(runId, relativePath) {
    return join(this.getDraftRoot(runId), relativePath);
  }
}

async function safeRead(path) {
  try {
    return await readFile(path, "utf8");
  } catch {
    return "";
  }
}

async function listRelativeFiles(root) {
  const files = [];
  await walk(root, files);
  return files.sort();

  async function walk(dir, output) {
    const entries = await readdir(dir, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = join(dir, entry.name);
      if (entry.isDirectory()) {
        await walk(fullPath, output);
      } else if (entry.isFile()) {
        output.push(relative(root, fullPath));
      }
    }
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
