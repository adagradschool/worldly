import { NextRequest } from "next/server";

import { requireSession } from "@/lib/auth";
import { getConfig } from "@/lib/config";

function encodeRuntimeArn(arn: string) {
  return encodeURIComponent(arn);
}

export async function POST(request: NextRequest) {
  const config = getConfig();
  const { accessToken } = await requireSession();
  const sessionId = request.headers.get("x-session-id") ?? "";
  const payload = await request.text();

  const url = `https://bedrock-agentcore.${process.env.AWS_REGION ?? "us-east-1"}.amazonaws.com/runtimes/${encodeRuntimeArn(config.runtimeArn)}/invocations?qualifier=${encodeURIComponent(config.runtimeQualifier)}`;
  const upstream = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: "text/event-stream",
      "Content-Type": "application/json",
      "X-Amzn-Trace-Id": `worldly-web-${Date.now()}`,
      ...(sessionId ? { "X-Amzn-Bedrock-AgentCore-Runtime-Session-Id": sessionId } : {}),
    },
    body: payload,
    cache: "no-store",
  });

  return new Response(upstream.body, {
    status: upstream.status,
    headers: {
      "content-type": upstream.headers.get("content-type") ?? "text/event-stream",
      "cache-control": "no-cache",
      connection: "keep-alive",
    },
  });
}
