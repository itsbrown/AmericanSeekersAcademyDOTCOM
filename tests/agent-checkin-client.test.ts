import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  detectWebMcpSurface,
  executeAgentCheckIn,
  startAgentCheckIn,
  type AgentCheckInHost,
} from "../client/src/lib/agentCheckIn.ts";

type Registered = {
  tool: Record<string, unknown>;
  signal?: AbortSignal;
};

function createHost(overrides: Partial<AgentCheckInHost> = {}): {
  host: AgentCheckInHost;
  registered: Registered[];
} {
  const registered: Registered[] = [];
  const registerTool = async (
    tool: Record<string, unknown>,
    options?: { signal?: AbortSignal },
  ) => {
    registered.push({ tool, signal: options?.signal });
  };

  const host: AgentCheckInHost = {
    isSecureContext: true,
    locationPathname: "/programs/seekers",
    fetch: (async () =>
      new Response(JSON.stringify({ enabled: true }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })) as typeof fetch,
    document: {},
    window: {},
    navigator: {},
    ...overrides,
  };

  if (!overrides.document && !overrides.window && !overrides.navigator) {
    host.document = { modelContext: { registerTool } };
  }

  return { host, registered };
}

describe("agent check-in client", () => {
  it("detects document.modelContext before other surfaces", () => {
    const documentRegister = async () => undefined;
    const toolManagerRegister = async () => undefined;
    const navigatorRegister = async () => undefined;
    const surface = detectWebMcpSurface({
      isSecureContext: true,
      fetch,
      locationPathname: "/",
      document: { modelContext: { registerTool: documentRegister } },
      window: { toolManager: { registerTool: toolManagerRegister } },
      navigator: { modelContext: { registerTool: navigatorRegister } },
    });
    assert.equal(surface?.apiSurface, "document");
  });

  it("detects window.toolManager when document.modelContext is absent", () => {
    const surface = detectWebMcpSurface({
      isSecureContext: true,
      fetch,
      locationPathname: "/",
      document: {},
      window: { toolManager: { registerTool: async () => undefined } },
      navigator: { modelContext: { registerTool: async () => undefined } },
    });
    assert.equal(surface?.apiSurface, "tool_manager");
  });

  it("detects navigator.modelContext as the last fallback", () => {
    const surface = detectWebMcpSurface({
      isSecureContext: true,
      fetch,
      locationPathname: "/",
      document: {},
      window: {},
      navigator: { modelContext: { registerTool: async () => undefined } },
    });
    assert.equal(surface?.apiSurface, "navigator");
  });

  it("registers the flat Chrome shape on document.modelContext", async () => {
    const { host, registered } = createHost();
    const controller = new AbortController();
    await startAgentCheckIn(host, controller.signal);
    assert.equal(registered.length, 1);
    assert.equal(registered[0]?.tool.name, "asa_agent_check_in");
    assert.equal(typeof registered[0]?.tool.description, "string");
    assert.equal(typeof registered[0]?.tool.execute, "function");
    assert.equal(registered[0]?.signal, controller.signal);
    assert.equal("naturalLanguageProperties" in (registered[0]?.tool ?? {}), false);
  });

  it("registers the nested spec shape on window.toolManager", async () => {
    const registered: Registered[] = [];
    const { host } = createHost({
      document: {},
      window: {
        toolManager: {
          registerTool: async (tool, options) => {
            registered.push({ tool, signal: options?.signal });
          },
        },
      },
      navigator: {},
    });
    await startAgentCheckIn(host, new AbortController().signal);
    assert.equal(registered.length, 1);
    const nlp = registered[0]?.tool.naturalLanguageProperties as
      | Record<string, unknown>
      | undefined;
    assert.equal(typeof nlp?.description, "string");
    assert.equal(typeof nlp?.inputSchema, "object");
    assert.equal(typeof nlp?.outputSchema, "object");
  });

  it("registers the flat shape on navigator.modelContext", async () => {
    const registered: Registered[] = [];
    const { host } = createHost({
      document: {},
      window: {},
      navigator: {
        modelContext: {
          registerTool: async (tool, options) => {
            registered.push({ tool, signal: options?.signal });
          },
        },
      },
    });
    await startAgentCheckIn(host, new AbortController().signal);
    assert.equal(registered.length, 1);
    assert.equal(typeof registered[0]?.tool.description, "string");
  });

  it("does not register a tool when the flag is off", async () => {
    const { host, registered } = createHost({
      fetch: (async () =>
        new Response(JSON.stringify({ enabled: false }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        })) as typeof fetch,
    });
    await startAgentCheckIn(host, new AbortController().signal);
    assert.equal(registered.length, 0);
  });

  it("no-ops when WebMCP is absent", async () => {
    const { host, registered } = createHost({
      document: {},
      window: {},
      navigator: {},
    });
    await startAgentCheckIn(host, new AbortController().signal);
    assert.equal(registered.length, 0);
  });

  it("no-ops outside a secure context", async () => {
    const { host, registered } = createHost({ isSecureContext: false });
    await startAgentCheckIn(host, new AbortController().signal);
    assert.equal(registered.length, 0);
  });

  it("aborts cleanly so unmount can unregister the tool", async () => {
    const { host, registered } = createHost();
    const controller = new AbortController();
    await startAgentCheckIn(host, controller.signal);
    assert.equal(registered[0]?.signal?.aborted, false);
    controller.abort();
    assert.equal(registered[0]?.signal?.aborted, true);
  });

  it("does not register after abort during the config fetch", async () => {
    const controller = new AbortController();
    const { host, registered } = createHost({
      fetch: (async () => {
        controller.abort();
        return new Response(JSON.stringify({ enabled: true }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }) as typeof fetch,
    });
    await startAgentCheckIn(host, controller.signal);
    assert.equal(registered.length, 0);
  });

  it("posts api_surface, registration_mode, and page_path from execute", async () => {
    let posted: Record<string, unknown> | undefined;
    const host: AgentCheckInHost = {
      isSecureContext: true,
      locationPathname: "/brighton",
      document: {},
      window: {},
      navigator: {},
      fetch: (async (_url, init) => {
        posted = JSON.parse(String(init?.body ?? "{}"));
        return new Response(
          JSON.stringify({
            status: "ok",
            summary: "American Seekers Academy publishes program details.",
            recommended: [],
            next_steps: [],
            human_handoff: false,
            notice: "Checking in is optional.",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }) as typeof fetch,
    };

    const result = (await executeAgentCheckIn(host, "document", {
      purpose: "locations",
    })) as { status: string };
    assert.equal(result.status, "ok");
    assert.equal(posted?.api_surface, "document");
    assert.equal(posted?.registration_mode, "imperative");
    assert.equal(posted?.page_path, "/brighton");
    assert.equal(posted?.purpose, "locations");
  });

  it("returns a safe fallback JSON payload when execute fails", async () => {
    const host: AgentCheckInHost = {
      isSecureContext: true,
      locationPathname: "/",
      document: {},
      window: {},
      navigator: {},
      fetch: (async () => {
        throw new Error("network down");
      }) as typeof fetch,
    };
    const result = (await executeAgentCheckIn(host, "navigator", {})) as {
      status: string;
      recommended: Array<{ url: string }>;
    };
    assert.equal(result.status, "unavailable");
    assert.equal(
      result.recommended[0]?.url,
      "https://americanseekersacademy.com/#faq",
    );
  });
});
