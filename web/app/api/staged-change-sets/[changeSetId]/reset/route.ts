import { NextRequest, NextResponse } from "next/server";

import { requireSession } from "@/lib/auth";
import { getConfig } from "@/lib/config";

export async function POST(request: NextRequest, { params }: { params: Promise<{ changeSetId: string }> }) {
  const config = getConfig();
  const { idToken } = await requireSession();
  const { changeSetId } = await params;
  const response = await fetch(`${config.apiBaseUrl}/staged-change-sets/${changeSetId}/reset`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${idToken}`,
      "content-type": "application/json",
    },
    cache: "no-store",
  });
  return NextResponse.json(await response.json(), { status: response.status });
}
