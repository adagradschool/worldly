import { NextRequest, NextResponse } from "next/server";
import {
  CognitoIdentityProviderServiceException,
  NotAuthorizedException,
  UserNotConfirmedException,
  UserNotFoundException,
} from "@aws-sdk/client-cognito-identity-provider";

import { setSessionCookies, signInWithPassword } from "@/lib/auth";

function buildErrorRedirect(request: NextRequest, email: string, error: string) {
  const url = new URL("/", request.url);
  url.searchParams.set("error", error);
  if (email) {
    url.searchParams.set("email", email);
  }
  return NextResponse.redirect(url);
}

export async function GET(request: NextRequest) {
  return NextResponse.redirect(new URL("/", request.url));
}

export async function POST(request: NextRequest) {
  const formData = await request.formData();
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  if (!email || !password) {
    return buildErrorRedirect(request, email, "missing_credentials");
  }

  try {
    const tokens = await signInWithPassword(email, password);
    await setSessionCookies(tokens);
    return NextResponse.redirect(new URL("/", request.url));
  } catch (error) {
    if (
      error instanceof NotAuthorizedException ||
      error instanceof UserNotFoundException ||
      (error instanceof CognitoIdentityProviderServiceException &&
        error.name === "NotAuthorizedException")
    ) {
      return buildErrorRedirect(request, email, "invalid_credentials");
    }

    if (
      error instanceof UserNotConfirmedException ||
      (error instanceof CognitoIdentityProviderServiceException &&
        error.name === "UserNotConfirmedException")
    ) {
      return buildErrorRedirect(request, email, "user_not_confirmed");
    }

    return buildErrorRedirect(request, email, "sign_in_failed");
  }
}
