import { NextRequest, NextResponse } from "next/server";
import {
  CognitoIdentityProviderServiceException,
  LimitExceededException,
  UserNotFoundException,
} from "@aws-sdk/client-cognito-identity-provider";

import { resendConfirmationCode } from "@/lib/auth";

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

  if (!email) {
    return redirectTo(request, { mode: "confirm", error: "missing_email_for_resend" });
  }

  try {
    await resendConfirmationCode(email);
    return redirectTo(request, { mode: "confirm", email, notice: "confirmation_resent" });
  } catch (error) {
    if (
      error instanceof UserNotFoundException ||
      (error instanceof CognitoIdentityProviderServiceException &&
        error.name === "UserNotFoundException")
    ) {
      return redirectTo(request, { mode: "signup", email, error: "user_not_found_for_resend" });
    }

    if (
      error instanceof LimitExceededException ||
      (error instanceof CognitoIdentityProviderServiceException &&
        error.name === "LimitExceededException")
    ) {
      return redirectTo(request, { mode: "confirm", email, error: "resend_rate_limited" });
    }

    return redirectTo(request, { mode: "confirm", email, error: "resend_failed" });
  }
}
