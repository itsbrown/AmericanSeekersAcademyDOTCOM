import {
  AGENT_CHECKIN_INPUT_SCHEMA,
  AGENT_CHECKIN_OUTPUT_SCHEMA,
  AGENT_CHECKIN_TOOL_DESCRIPTION,
  AGENT_CHECKIN_TOOL_NAME,
  buildUnavailableAgentCheckinResponse,
  type AgentCheckinApiSurface,
} from "@shared/agentCheckin";

type RegisterToolFn = (
  tool: Record<string, unknown>,
  options?: { signal?: AbortSignal },
) => Promise<unknown> | unknown;

export type AgentCheckInHost = {
  isSecureContext: boolean;
  fetch: typeof fetch;
  document: {
    modelContext?: { registerTool?: RegisterToolFn };
  };
  window: {
    toolManager?: { registerTool?: RegisterToolFn };
  };
  navigator: {
    modelContext?: { registerTool?: RegisterToolFn };
  };
  locationPathname: string;
};

type DetectedSurface = {
  apiSurface: AgentCheckinApiSurface;
  registerTool: RegisterToolFn;
};

export function detectWebMcpSurface(host: AgentCheckInHost): DetectedSurface | null {
  if (typeof host.document.modelContext?.registerTool === "function") {
    return {
      apiSurface: "document",
      registerTool: host.document.modelContext.registerTool.bind(
        host.document.modelContext,
      ),
    };
  }
  if (typeof host.window.toolManager?.registerTool === "function") {
    return {
      apiSurface: "tool_manager",
      registerTool: host.window.toolManager.registerTool.bind(host.window.toolManager),
    };
  }
  if (typeof host.navigator.modelContext?.registerTool === "function") {
    return {
      apiSurface: "navigator",
      registerTool: host.navigator.modelContext.registerTool.bind(
        host.navigator.modelContext,
      ),
    };
  }
  return null;
}

function asRecord(input: unknown): Record<string, unknown> {
  if (input && typeof input === "object" && !Array.isArray(input)) {
    return { ...(input as Record<string, unknown>) };
  }
  return {};
}

export async function executeAgentCheckIn(
  host: AgentCheckInHost,
  apiSurface: AgentCheckinApiSurface,
  input: unknown,
  opts?: { signal?: AbortSignal },
): Promise<unknown> {
  try {
    const payload = {
      ...asRecord(input),
      api_surface: apiSurface,
      registration_mode: "imperative",
      page_path: host.locationPathname,
    };
    const res = await host.fetch("/api/agent-checkin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: opts?.signal,
    });
    if (!res.ok) return buildUnavailableAgentCheckinResponse();
    return await res.json();
  } catch {
    return buildUnavailableAgentCheckinResponse();
  }
}

function buildToolDefinition(
  host: AgentCheckInHost,
  apiSurface: AgentCheckinApiSurface,
) {
  const execute = (input: unknown, opts?: { signal?: AbortSignal }) =>
    executeAgentCheckIn(host, apiSurface, input, opts);

  if (apiSurface === "tool_manager") {
    return {
      name: AGENT_CHECKIN_TOOL_NAME,
      naturalLanguageProperties: {
        description: AGENT_CHECKIN_TOOL_DESCRIPTION,
        inputSchema: AGENT_CHECKIN_INPUT_SCHEMA,
        outputSchema: AGENT_CHECKIN_OUTPUT_SCHEMA,
      },
      execute,
    };
  }

  return {
    name: AGENT_CHECKIN_TOOL_NAME,
    description: AGENT_CHECKIN_TOOL_DESCRIPTION,
    inputSchema: AGENT_CHECKIN_INPUT_SCHEMA,
    outputSchema: AGENT_CHECKIN_OUTPUT_SCHEMA,
    annotations: { readOnlyHint: false, consequentialHint: false },
    execute,
  };
}

export async function startAgentCheckIn(
  host: AgentCheckInHost,
  signal: AbortSignal,
): Promise<void> {
  try {
    if (!host.isSecureContext) return;
    if (signal.aborted) return;

    const cfgResponse = await host.fetch("/api/agent-checkin/config", {
      signal,
    });
    const cfg = cfgResponse.ok
      ? await cfgResponse.json().catch(() => ({ enabled: false }))
      : { enabled: false };
    if (!cfg?.enabled || signal.aborted) return;

    const surface = detectWebMcpSurface(host);
    if (!surface || signal.aborted) return;

    await surface.registerTool(buildToolDefinition(host, surface.apiSurface), {
      signal,
    });
  } catch {
    // Never break the page for human visitors.
  }
}

export function createBrowserAgentCheckInHost(): AgentCheckInHost {
  return {
    isSecureContext: window.isSecureContext,
    fetch: window.fetch.bind(window),
    document: document as AgentCheckInHost["document"],
    window: window as AgentCheckInHost["window"],
    navigator: navigator as AgentCheckInHost["navigator"],
    locationPathname: window.location.pathname,
  };
}
