function base64UrlDecode(value) {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padding = normalized.length % 4 === 0 ? "" : "=".repeat(4 - (normalized.length % 4));
  return Buffer.from(`${normalized}${padding}`, "base64").toString("utf8");
}

export function decodeRuntimeTokenUnsafe(token) {
  const segments = token.split(".");
  if (segments.length !== 3) {
    throw new Error("invalid_runtime_token");
  }

  return JSON.parse(base64UrlDecode(segments[1]));
}
