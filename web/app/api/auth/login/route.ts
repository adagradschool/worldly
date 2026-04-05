import { cookies } from "next/headers";
import { NextResponse } from "next/server";

import { buildAuthorizeUrl, COOKIE_PKCE_VERIFIER, createPkcePair } from "@/lib/auth";

export async function GET() {
  const { verifier, challenge } = createPkcePair();
  const store = await cookies();
  store.set(COOKIE_PKCE_VERIFIER, verifier, {
    httpOnly: true,
    sameSite: "lax",
    secure: false,
    path: "/",
    maxAge: 60 * 10,
  });
  return NextResponse.redirect(buildAuthorizeUrl(challenge));
}
