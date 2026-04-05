import { NextRequest, NextResponse } from "next/server";
import {
  CognitoIdentityProviderServiceException,
  InvalidPasswordException,
  UsernameExistsException,
} from "@aws-sdk/client-cognito-identity-provider";

import { signUpWithPassword } from "@/lib/auth";

function redirectTo(request: NextRequest, params: Record<string, string>) {
  const url = new URL("/", request.url);
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value);
  }
  return NextResponse.redirect(url);
}

export async function POST(request: NextRequest) {
  const formData = await request.formData();
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const confirmPassword = String(formData.get("confirmPassword") ?? "");

  if (!email || !password || !confirmPassword) {
    return redirectTo(request, { mode: "signup", email, error: "missing_signup_fields" });
  }

  if (password !== confirmPassword) {
    return redirectTo(request, { mode: "signup", email, error: "password_mismatch" });
  }

  try {
    await signUpWithPassword(email, password);
    return redirectTo(request, { mode: "confirm", email, notice: "signup_created" });
  } catch (error) {
    if (
      error instanceof UsernameExistsException ||
      (error instanceof CognitoIdentityProviderServiceException &&
        error.name === "UsernameExistsException")
    ) {
      return redirectTo(request, { mode: "signup", email, error: "user_exists" });
    }

    if (
      error instanceof InvalidPasswordException ||
      (error instanceof CognitoIdentityProviderServiceException &&
        error.name === "InvalidPasswordException")
    ) {
      return redirectTo(request, { mode: "signup", email, error: "weak_password" });
    }

    return redirectTo(request, { mode: "signup", email, error: "signup_failed" });
  }
}
