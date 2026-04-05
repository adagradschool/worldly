import http from "node:http";
import process from "node:process";

import { WebSocketServer } from "ws";

import { executeRun } from "./lib/execute-run.mjs";
import { createSecretsClient } from "./lib/secrets.mjs";

function sendJson(response, statusCode, payload) {
  response.writeHead(statusCode, {
    "content-type": "application/json; charset=utf-8",
  });
  response.end(JSON.stringify(payload));
}

function readJsonBody(request) {
  return new Promise((resolve, reject) => {
    let body = "";
    request.setEncoding("utf8");
    request.on("data", (chunk) => {
      body += chunk;
    });
    request.on("end", () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch {
        reject(new Error("invalid_json"));
      }
    });
    request.on("error", reject);
  });
}

function shouldStreamSse(request) {
  const accept = request.headers.accept || "";
  return typeof accept === "string" && accept.includes("text/event-stream");
}

function writeSse(response, event) {
  response.write(`data: ${JSON.stringify(event)}\n\n`);
}

async function handleRun({ payload, onEvent, resolveSecretString }) {
  if (!payload.runtimeToken) {
    throw new Error("missing_runtime_token");
  }

  return executeRun({
    runtimeToken: payload.runtimeToken,
    runId: payload.runId ?? "",
    userMessage: typeof payload.message === "string" ? payload.message : null,
    keep: Boolean(payload.keep),
    resolveSecretString,
    onEvent,
  });
}

const secrets = createSecretsClient({
  region: process.env.AWS_REGION || process.env.AWS_DEFAULT_REGION || "us-east-1",
});

const server = http.createServer(async (request, response) => {
  try {
    console.log("worldly-runtime request", {
      method: request.method,
      url: request.url,
      accept: request.headers.accept,
      contentType: request.headers["content-type"],
      sessionId: request.headers["x-amzn-bedrock-agentcore-runtime-session-id"],
    });

    if (request.method === "GET" && (request.url === "/ping" || request.url === "/health")) {
      return sendJson(response, 200, {
        status: "Healthy",
        time_of_last_update: Math.floor(Date.now() / 1000),
      });
    }

    if (request.method === "POST" && request.url === "/invocations") {
      const body = await readJsonBody(request);
      console.log("worldly-runtime invocation body", {
        keys: body && typeof body === "object" ? Object.keys(body) : [],
        hasRuntimeToken: Boolean(body?.runtimeToken),
        runId: body?.runId ?? null,
      });

      if (shouldStreamSse(request)) {
        response.writeHead(200, {
          "content-type": "text/event-stream",
          "cache-control": "no-cache",
          connection: "keep-alive",
        });

        const result = await handleRun({
          payload: body,
          resolveSecretString: (secretId) => secrets.getSecretString(secretId),
          onEvent: async (event) => {
            writeSse(response, event);
          },
        });

        writeSse(response, {
          eventType: "result",
          payload: result,
        });
        response.end();
        return;
      }

      const result = await handleRun({
        payload: body,
        resolveSecretString: (secretId) => secrets.getSecretString(secretId),
      });

      return sendJson(response, 200, result);
    }

    return sendJson(response, 404, { error: "not_found" });
  } catch (error) {
    if (error?.message === "invalid_json") {
      return sendJson(response, 400, { error: "invalid_json" });
    }
    if (error?.message === "missing_runtime_token") {
      return sendJson(response, 400, { error: "missing_runtime_token" });
    }

    console.error("worldly-runtime error", {
      message: error?.message,
      stack: error?.stack,
      name: error?.name,
      cause: error?.cause,
    });

    if (!response.headersSent) {
      return sendJson(response, 500, { error: "internal_error" });
    }

    writeSse(response, {
      eventType: "run_failed",
      payload: { message: error?.message || "internal_error" },
    });
    response.end();
  }
});

const wss = new WebSocketServer({ noServer: true });

wss.on("connection", (socket) => {
  socket.on("message", async (raw) => {
    try {
      const payload = JSON.parse(raw.toString("utf8"));
      const result = await handleRun({
        payload,
        resolveSecretString: (secretId) => secrets.getSecretString(secretId),
        onEvent: async (event) => {
          socket.send(JSON.stringify(event));
        },
      });

      socket.send(
        JSON.stringify({
          eventType: "result",
          payload: result,
        }),
      );
    } catch (error) {
      socket.send(
        JSON.stringify({
          eventType: "run_failed",
          payload: { message: error?.message || "internal_error" },
        }),
      );
    }
  });
});

server.on("upgrade", (request, socket, head) => {
  if (request.url !== "/ws") {
    socket.destroy();
    return;
  }

  wss.handleUpgrade(request, socket, head, (websocket) => {
    wss.emit("connection", websocket, request);
  });
});

const port = Number(process.env.PORT || "8080");
server.listen(port, "0.0.0.0", () => {
  console.log(`worldly-runtime listening on :${port}`);
});
