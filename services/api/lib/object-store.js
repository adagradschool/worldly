"use strict";

const { GetObjectCommand, PutObjectCommand, S3Client } = require("@aws-sdk/client-s3");

async function streamToString(body) {
  const chunks = [];
  for await (const chunk of body) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks).toString("utf8");
}

function createObjectStore({ bucket, region }) {
  const client = new S3Client({
    region: region || process.env.AWS_REGION || process.env.AWS_DEFAULT_REGION || "us-east-1",
  });

  async function putJson(key, value) {
    await client.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        Body: JSON.stringify(value, null, 2),
        ContentType: "application/json; charset=utf-8",
      }),
    );
  }

  async function putText(key, value, contentType = "text/markdown; charset=utf-8") {
    await client.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        Body: value,
        ContentType: contentType,
      }),
    );
  }

  async function getJson(key) {
    const response = await client.send(
      new GetObjectCommand({
        Bucket: bucket,
        Key: key,
      }),
    );

    return JSON.parse(await streamToString(response.Body));
  }

  return {
    putJson,
    putText,
    getJson,
  };
}

module.exports = {
  createObjectStore,
};
