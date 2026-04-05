import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";

import {
  COOKIE_ACCESS_TOKEN,
  COOKIE_ID_TOKEN,
  COOKIE_PKCE_VERIFIER,
  COOKIE_REFRESH_TOKEN,
  exchangeCodeForTokens,
} from "@/lib/auth";

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  if (!code) {
    return NextResponse.redirect(new URL("/", request.url));
  }

  const store = await cookies();
  const verifier = store.get(COOKIE_PKCE_VERIFIER)?.value;
  if (!verifier) {
    return NextResponse.redirect(new URL("/", request.url));
  }

  const tokens = await exchangeCodeForTokens(code, verifier);
  const response = NextResponse.redirect(new URL("/", request.url));

  response.cookies.set(COOKIE_ID_TOKEN, tokens.id_token, {
    httpOnly: true,
    sameSite: "lax",
    secure: false,
    path: "/",
    maxAge: tokens.expires_in,
  });
  response.cookies.set(COOKIE_ACCESS_TOKEN, tokens.access_token, {
    httpOnly: true,
    sameSite: "lax",
    secure: false,
    path: "/",
    maxAge: tokens.expires_in,
  });
  if (tokens.refresh_token) {
    response.cookies.set(COOKIE_REFRESH_TOKEN, tokens.refresh_token, {
      httpOnly: true,
      sameSite: "lax",
      secure: false,
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });
  }
  response.cookies.delete(COOKIE_PKCE_VERIFIER);
  return response;
}
