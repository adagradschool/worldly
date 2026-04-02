const noopRuntime = {
  kind: "none",
  connected: false,
  label: "No runtime connected",
  capabilities: [],
};

export async function getRuntimeStatus() {
  return noopRuntime;
}

export async function canRunCapability(capability) {
  const status = await getRuntimeStatus();
  return status.capabilities.includes(capability);
}
