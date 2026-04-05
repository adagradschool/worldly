import { GetSecretValueCommand, SecretsManagerClient } from "@aws-sdk/client-secrets-manager";

export function createSecretsClient({ region }) {
  const client = new SecretsManagerClient({
    region: region || process.env.AWS_REGION || process.env.AWS_DEFAULT_REGION || "us-east-1",
  });

  return {
    async getSecretString(secretId) {
      const response = await client.send(
        new GetSecretValueCommand({
          SecretId: secretId,
        }),
      );
      if (typeof response.SecretString !== "string") {
        throw new Error(`secret_string_missing:${secretId}`);
      }
      return response.SecretString;
    },
  };
}
