import express from "express";
import {
  commitStagedChange,
  discardStagedChange,
  ensureSeedData,
  getDashboard,
  getStagedChange,
  stageCapture,
} from "./repo.js";

const app = express();

app.use(express.json());

app.get("/api/health", async (_req, res) => {
  await ensureSeedData();
  res.json({ ok: true });
});

app.get("/api/dashboard", async (_req, res, next) => {
  try {
    await ensureSeedData();
    res.json(await getDashboard());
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
