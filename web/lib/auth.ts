import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import {
  ConfirmSignUpCommand,
  CognitoIdentityProviderClient,
  InitiateAuthCommand,
  ResendConfirmationCodeCommand,
  SignUpCommand,
  type AuthenticationResultType,
} from "@aws-sdk/client-cognito-identity-provider";

import { getConfig } from "./config";

export const COOKIE_ID_TOKEN = "worldly_id_token";
export const COOKIE_ACCESS_TOKEN = "worldly_access_token";
export const COOKIE_REFRESH_TOKEN = "worldly_refresh_token";

export async function getSessionTokens() {
  const store = await cookies();
  const idToken = store.get(COOKIE_ID_TOKEN)?.value ?? null;
  const accessToken = store.get(COOKIE_ACCESS_TOKEN)?.value ?? null;
  return { idToken, accessToken };
}

export async function requireSession() {
  const { idToken, accessToken } = await getSessionTokens();
  if (!idToken || !accessToken) {
    redirect("/");
  }
  return { idToken, accessToken };
}

function createCognitoClient() {
  const config = getConfig();
  return new CognitoIdentityProviderClient({
    region: config.awsRegion,
  });
}

export async function signInWithPassword(email: string, password: string) {
  const config = getConfig();
  const client = createCognitoClient();

  const response = await client.send(
    new InitiateAuthCommand({
      AuthFlow: "USER_PASSWORD_AUTH",
      ClientId: config.cognitoClientId,
      AuthParameters: {
        USERNAME: email,
        PASSWORD: password,
      },
    }),
  );

  if (!response.AuthenticationResult?.IdToken || !response.AuthenticationResult.AccessToken) {
    throw new Error("missing_authentication_result");
  }

  return response.AuthenticationResult;
}

export async function signUpWithPassword(email: string, password: string) {
  const config = getConfig();
  const client = createCognitoClient();

  return client.send(
    new SignUpCommand({
      ClientId: config.cognitoClientId,
      Username: email,
      Password: password,
      UserAttributes: [{ Name: "email", Value: email }],
    }),
  );
}

export async function confirmSignUp(email: string, code: string) {
  const config = getConfig();
  const client = createCognitoClient();

  return client.send(
    new ConfirmSignUpCommand({
      ClientId: config.cognitoClientId,
      Username: email,
      ConfirmationCode: code,
    }),
  );
}

export async function resendConfirmationCode(email: string) {
  const config = getConfig();
  const client = createCognitoClient();

  return client.send(
    new ResendConfirmationCodeCommand({
      ClientId: config.cognitoClientId,
      Username: email,
    }),
  );
}

export async function setSessionCookies(tokens: AuthenticationResultType) {
  const store = await cookies();
  const secure = process.env.NODE_ENV === "production";
  const maxAge = tokens.ExpiresIn ?? 60 * 60;

  store.set(COOKIE_ID_TOKEN, tokens.IdToken!, {
    httpOnly: true,
    sameSite: "lax",
    secure,
    path: "/",
    maxAge,
  });
  store.set(COOKIE_ACCESS_TOKEN, tokens.AccessToken!, {
    httpOnly: true,
    sameSite: "lax",
    secure,
    path: "/",
    maxAge,
  });

  if (tokens.RefreshToken) {
    store.set(COOKIE_REFRESH_TOKEN, tokens.RefreshToken, {
      httpOnly: true,
      sameSite: "lax",
      secure,
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });
  }
}
