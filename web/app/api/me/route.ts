import { NextResponse } from "next/server";

import { getConfig } from "@/lib/config";
import { requireSession } from "@/lib/auth";

export async function GET() {
  const config = getConfig();
  const { idToken } = await requireSession();
  const response = await fetch(`${config.apiBaseUrl}/me`, {
    headers: {
      Authorization: `Bearer ${idToken}`,
    },
    cache: "no-store",
  });

  return NextResponse.json(await response.json(), { status: response.status });
}
