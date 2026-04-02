import express from "express";
import { createClient } from "@supabase/supabase-js";
import {
  commitStagedChange,
  discardStagedChange,
  ensureSeedData,
  getDashboard,
  getStagedChange,
  stageCapture,
} from "./repo.js";
import { getRuntimeStatus } from "./runtime.js";

const app = express();
const supabaseUrl = process.env.SUPABASE_URL;
const supabaseAnonKey = process.env.SUPABASE_ANON_KEY;
const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

const supabaseAdmin =
  supabaseUrl && supabaseServiceRoleKey
    ? createClient(supabaseUrl, supabaseServiceRoleKey, {
        auth: { autoRefreshToken: false, persistSession: false },
      })
    : null;

app.use(express.json());

app.use(async (req, res, next) => {
  if (!supabaseAdmin || req.path === "/api/health") {
    next();
    return;
  }

  const authHeader = req.header("authorization");
  if (!authHeader?.startsWith("Bearer ")) {
    res.status(401).json({ error: "missing_auth", message: "Missing bearer token" });
    return;
  }

  const token = authHeader.slice("Bearer ".length);
  const { data, error } = await supabaseAdmin.auth.getUser(token);

  if (error || !data.user) {
    res.status(401).json({ error: "invalid_auth", message: "Invalid session token" });
    return;
  }

  req.user = data.user;
  next();
});

app.get("/api/health", async (_req, res) => {
  await ensureSeedData();
  res.json({ ok: true });
});

app.get("/api/dashboard", async (_req, res, next) => {
  try {
    await ensureSeedData();
    const [dashboard, runtime] = await Promise.all([getDashboard(), getRuntimeStatus()]);
    res.json({ ...dashboard, runtime });
  } catch (error) {
    next(error);
  }
});

app.get("/api/runtime-status", async (_req, res, next) => {
  try {
    res.json(await getRuntimeStatus());
  } catch (error) {
    next(error);
  }
});

app.get("/api/staged-change", async (_req, res, next) => {
  try {
    await ensureSeedData();
    res.json(await getStagedChange());
  } catch (error) {
    next(error);
  }
});

app.post("/api/stage-capture", async (req, res, next) => {
  try {
    await ensureSeedData();
    const { text = "", mode = "capture" } = req.body ?? {};
    res.json(await stageCapture(String(text), String(mode)));
  } catch (error) {
    next(error);
  }
});

app.post("/api/commit-staged-change", async (_req, res, next) => {
  try {
    await ensureSeedData();
    res.json(await commitStagedChange());
  } catch (error) {
    next(error);
  }
});

app.post("/api/discard-staged-change", async (_req, res, next) => {
  try {
    await ensureSeedData();
    res.json(await discardStagedChange());
  } catch (error) {
    next(error);
  }
});

app.use((error, _req, res, _next) => {
  console.error(error);
  res.status(500).json({
    error: "server_error",
    message: error instanceof Error ? error.message : "Unknown error",
  });
});

const port = 4175;

app.listen(port, () => {
  console.log(`worldly api listening on http://127.0.0.1:${port}`);
});
