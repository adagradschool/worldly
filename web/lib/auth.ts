import crypto from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { getConfig } from "./config";

export const COOKIE_ID_TOKEN = "worldly_id_token";
export const COOKIE_ACCESS_TOKEN = "worldly_access_token";
export const COOKIE_REFRESH_TOKEN = "worldly_refresh_token";
export const COOKIE_PKCE_VERIFIER = "worldly_pkce_verifier";

function base64UrlEncode(buffer: Buffer) {
  return buffer
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

export function createPkcePair() {
  const verifier = base64UrlEncode(crypto.randomBytes(32));
  const challenge = base64UrlEncode(crypto.createHash("sha256").update(verifier).digest());
  return { verifier, challenge };
}

export async function getSessionTokens() {
  const store = await cookies();
  const idToken = store.get(COOKIE_ID_TOKEN)?.value ?? null;
  const accessToken = store.get(COOKIE_ACCESS_TOKEN)?.value ?? null;
  return { idToken, accessToken };
}

export async function requireSession() {
  const { idToken, accessToken } = await getSessionTokens();
  if (!idToken || !accessToken) {
    redirect("/api/auth/login");
  }
  return { idToken, accessToken };
}

export function buildAuthorizeUrl(challenge: string) {
  const config = getConfig();
  const redirectUri = `${config.appBaseUrl}/auth/callback`;
  const url = new URL("/oauth2/authorize", config.cognitoBaseUrl);
  url.searchParams.set("client_id", config.cognitoClientId);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", "openid email profile");
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("code_challenge_method", "S256");
  url.searchParams.set("code_challenge", challenge);
  return url.toString();
}

export async function exchangeCodeForTokens(code: string, verifier: string) {
  const config = getConfig();
  const redirectUri = `${config.appBaseUrl}/auth/callback`;
  const tokenUrl = new URL("/oauth2/token", config.cognitoBaseUrl);

  const response = await fetch(tokenUrl, {
    method: "POST",
    headers: {
      "content-type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      client_id: config.cognitoClientId,
      code,
      redirect_uri: redirectUri,
      code_verifier: verifier,
    }),
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error(`token_exchange_failed:${response.status}`);
  }

  return response.json() as Promise<{
    access_token: string;
    id_token: string;
    refresh_token?: string;
    expires_in: number;
  }>;
}
