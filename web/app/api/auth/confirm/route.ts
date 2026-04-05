import { NextRequest, NextResponse } from "next/server";
import {
  CodeMismatchException,
  CognitoIdentityProviderServiceException,
  ExpiredCodeException,
} from "@aws-sdk/client-cognito-identity-provider";

import { confirmSignUp } from "@/lib/auth";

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
  const code = String(formData.get("code") ?? "").trim();

  if (!email || !code) {
    return redirectTo(request, { mode: "confirm", email, error: "missing_confirmation_fields" });
  }

  try {
    await confirmSignUp(email, code);
    return redirectTo(request, { email, notice: "confirmed" });
  } catch (error) {
    if (
      error instanceof CodeMismatchException ||
      (error instanceof CognitoIdentityProviderServiceException &&
        error.name === "CodeMismatchException")
    ) {
      return redirectTo(request, { mode: "confirm", email, error: "invalid_confirmation_code" });
    }

    if (
      error instanceof ExpiredCodeException ||
      (error instanceof CognitoIdentityProviderServiceException &&
        error.name === "ExpiredCodeException")
    ) {
      return redirectTo(request, { mode: "confirm", email, error: "expired_confirmation_code" });
    }

    return redirectTo(request, { mode: "confirm", email, error: "confirmation_failed" });
  }
}
