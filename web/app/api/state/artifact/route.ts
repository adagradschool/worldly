import { NextRequest, NextResponse } from "next/server";

import { requireSession } from "@/lib/auth";
import { getConfig } from "@/lib/config";

export async function POST(request: NextRequest) {
  const config = getConfig();
  const { idToken } = await requireSession();
  const body = await request.json();
  const response = await fetch(`${config.apiBaseUrl}/state/artifact`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${idToken}`,
      "content-type": "application/json",
    },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  return NextResponse.json(await response.json(), { status: response.status });
}
