function buildUrl(baseUrl, path) {
  return `${baseUrl.replace(/\/+$/, "")}${path}`;
}

async function requestJson(url, options = {}) {
  const response = await fetch(url, options);
  const text = await response.text();
  const body = text ? JSON.parse(text) : null;

  if (!response.ok) {
    const error = new Error(body?.error || body?.message || `request_failed:${response.status}`);
    error.status = response.status;
    error.body = body;
    throw error;
  }

  return body;
}

export function createCrudClient({ baseUrl }) {
  return {
    getRuntimeBootstrap({ runtimeToken, runId }) {
      return requestJson(buildUrl(baseUrl, `/runtime/runs/${runId}/bootstrap`), {
        headers: {
          authorization: `Bearer ${runtimeToken}`,
        },
      });
    },

    appendRunEvent({ runtimeToken, runId, eventType, payload }) {
      return requestJson(buildUrl(baseUrl, `/runtime/runs/${runId}/events`), {
        method: "POST",
        headers: {
          authorization: `Bearer ${runtimeToken}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({ eventType, payload }),
      });
    },

    updateRunStatus({ runtimeToken, runId, status, summaryText }) {
      return requestJson(buildUrl(baseUrl, `/runtime/runs/${runId}/status`), {
        method: "POST",
        headers: {
          authorization: `Bearer ${runtimeToken}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({ status, summaryText }),
      });
    },

    getRunEvents({ runtimeToken, runId }) {
      return requestJson(buildUrl(baseUrl, `/runtime/runs/${runId}/events`), {
        headers: {
          authorization: `Bearer ${runtimeToken}`,
        },
      });
    },

    submitProposal({ runtimeToken, runId, files, changedFiles, summaryText, review }) {
      return requestJson(buildUrl(baseUrl, `/runtime/runs/${runId}/proposal`), {
        method: "POST",
        headers: {
          authorization: `Bearer ${runtimeToken}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({ files, changedFiles, summaryText, review }),
      });
    },

    acceptChangeSet({ runtimeToken, runId, changeSetId }) {
      return requestJson(buildUrl(baseUrl, `/runtime/runs/${runId}/accept`), {
        method: "POST",
        headers: {
          authorization: `Bearer ${runtimeToken}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({ changeSetId }),
      });
    },
  };
}
