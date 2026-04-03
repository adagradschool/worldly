"use strict";

function json(statusCode, body) {
  return {
    statusCode,
    headers: {
      "content-type": "application/json",
    },
    body: JSON.stringify(body),
  };
}

function getClaims(event) {
  return event?.requestContext?.authorizer?.jwt?.claims ?? null;
}

function getBearerToken(event) {
  const header =
    event?.headers?.authorization ??
    event?.headers?.Authorization ??
    event?.headers?.AUTHORIZATION ??
    null;

  if (!header) {
    return null;
  }

  const [scheme, token] = String(header).split(/\s+/, 2);
  if (!scheme || !token || scheme.toLowerCase() !== "bearer") {
    return null;
  }
  return token;
}

function parseJsonBody(event) {
  if (!event.body) return {};
  try {
    return JSON.parse(event.body);
  } catch {
    throw new Error("invalid_json");
  }
}

module.exports = {
  getBearerToken,
  getClaims,
  json,
  parseJsonBody,
};
