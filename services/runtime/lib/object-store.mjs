import { GetObjectCommand, S3Client } from "@aws-sdk/client-s3";

async function streamToString(body) {
  const chunks = [];
  for await (const chunk of body) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks).toString("utf8");
}

export function createObjectStore({ region }) {
  const client = new S3Client({
    region: region || process.env.AWS_REGION || process.env.AWS_DEFAULT_REGION || "us-east-1",
  });

  return {
    async getJson({ bucket, key }) {
      const response = await client.send(
        new GetObjectCommand({
          Bucket: bucket,
          Key: key,
        }),
      );
      return JSON.parse(await streamToString(response.Body));
    },
  };
}
