const required = {
  apiBaseUrl: process.env.WORLDLY_API_BASE_URL,
  cognitoClientId: process.env.WORLDLY_COGNITO_CLIENT_ID,
  cognitoBaseUrl: process.env.WORLDLY_COGNITO_BASE_URL,
  runtimeArn: process.env.WORLDLY_AGENT_RUNTIME_ARN,
  runtimeQualifier: process.env.WORLDLY_AGENT_RUNTIME_QUALIFIER,
};

export function getConfig() {
  for (const [key, value] of Object.entries(required)) {
    if (!value) {
      throw new Error(`Missing required env: ${key}`);
    }
  }

  return {
    apiBaseUrl: required.apiBaseUrl!,
    cognitoClientId: required.cognitoClientId!,
    cognitoBaseUrl: required.cognitoBaseUrl!,
    runtimeArn: required.runtimeArn!,
    runtimeQualifier: required.runtimeQualifier!,
    appBaseUrl: process.env.WORLDLY_APP_BASE_URL ?? "http://localhost:3000",
  };
}
