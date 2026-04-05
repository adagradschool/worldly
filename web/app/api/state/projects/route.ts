import { NextResponse } from "next/server";

import { requireSession } from "@/lib/auth";
import { getConfig } from "@/lib/config";

export async function GET() {
  const config = getConfig();
  const { idToken } = await requireSession();
  const response = await fetch(`${config.apiBaseUrl}/state/projects`, {
    headers: {
      Authorization: `Bearer ${idToken}`,
    },
    cache: "no-store",
  });
  return NextResponse.json(await response.json(), { status: response.status });
}
