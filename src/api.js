async function request(path, options) {
  const response = await fetch(path, {
    headers: {
      "Content-Type": "application/json",
    },
    ...options,
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(error.message || `Request failed: ${response.status}`);
  }

  return response.json();
}

export const api = {
  getDashboard() {
    return request("/api/dashboard");
  },
  getStagedChange() {
    return request("/api/staged-change");
  },
  stageCapture(text, mode) {
    return request("/api/stage-capture", {
      method: "POST",
      body: JSON.stringify({ text, mode }),
    });
  },
  commitStagedChange() {
    return request("/api/commit-staged-change", {
      method: "POST",
      body: JSON.stringify({}),
    });
  },
  discardStagedChange() {
    return request("/api/discard-staged-change", {
      method: "POST",
      body: JSON.stringify({}),
    });
  },
};
