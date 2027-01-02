import { Client, InMemoryTransport } from "@modelcontextprotocol/client";
import { describe, expect, it } from "vitest";
import { CatalogClient } from "../src/catalog.js";
import { createAwesomeAecoServer } from "../src/server.js";
import { getCliHelpText } from "../src/stdio.js";
import worker from "../src/worker.js";
import { SAMPLE_CATALOG, SAMPLE_SAMPLES } from "./query.test.js";

function createMockFetch(): typeof fetch {
  return (async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.endsWith("SKILL.md")) {
      return new Response(`# Mock Skill\nLoaded from ${url}\n`, {
        status: 200,
        headers: { "Content-Type": "text/markdown" },
      });
    }
    if (url.endsWith("/samples.json")) {
      return new Response(JSON.stringify(SAMPLE_SAMPLES), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
    return new Response(JSON.stringify(SAMPLE_CATALOG), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }) as typeof fetch;
}

describe("MCP server tools (InMemoryTransport)", () => {
  it("lists all tools and executes them", async () => {
    const catalogClient = new CatalogClient({ fetchImpl: createMockFetch() });
    const server = createAwesomeAecoServer(catalogClient);
    const [clientTransport, serverTransport] =
      InMemoryTransport.createLinkedPair();

    await server.connect(serverTransport);

    const client = new Client({ name: "test-client", version: "1.0.0" });
    await client.connect(clientTransport);

    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual([
      "check_before_building",
      "draft_paper_submission",
      "draft_submission",
      "find_datasets",
      "find_sample_files",
      "find_skills",
      "get_leaderboard",
      "get_movers",
      "get_sample_file",
      "get_skill",
      "get_tool",
      "list_categories",
      "list_tags",
      "resolve_stack",
      "search_papers",
      "search_tools",
    ]);
    for (const tool of tools) {
      expect(tool.title).toBeTruthy();
      expect(tool.annotations?.title).toBeTruthy();
      expect(tool.annotations?.readOnlyHint).toBe(true);
      expect(tool.annotations?.destructiveHint).toBe(false);
    }

    const searchRes = await client.callTool({
      name: "search_tools",
      arguments: { tag: "IFC" },
    });
    const searchText = (searchRes.content as Array<{ text: string }>)[0].text;
    expect(searchText).toContain("IfcOpenShell");
    expect(searchText).not.toContain("OldBimTool");

    const toolRes = await client.callTool({
      name: "get_tool",
      arguments: { identifier: "idfkit-mcp" },
    });
    const toolText = (toolRes.content as Array<{ text: string }>)[0].text;
    expect(toolText).toContain("# idfkit-mcp");
    expect(toolText).toContain("MIT");

    const catRes = await client.callTool({
      name: "list_categories",
      arguments: {},
    });
    const catText = (catRes.content as Array<{ text: string }>)[0].text;
    expect(catText).toContain("BIM (Building Information Modeling)");

    const tagsRes = await client.callTool({
      name: "list_tags",
      arguments: {},
    });
    const tagsText = (tagsRes.content as Array<{ text: string }>)[0].text;
    expect(tagsText).toContain("IFC (2)");

    const moversRes = await client.callTool({
      name: "get_movers",
      arguments: {},
    });
    const moversText = (moversRes.content as Array<{ text: string }>)[0].text;
    expect(moversText).toContain("Fastest Growing");
    expect(moversText).toContain("IfcOpenShell");

    const checkRes = await client.callTool({
      name: "check_before_building",
      arguments: { goal: "parse IFC files", language: "C++" },
    });
    const checkText = (checkRes.content as Array<{ text: string }>)[0].text;
    expect(checkText).toContain("IfcOpenShell");
    expect(checkText).toContain("Archived Repositories");
    expect(checkText).toContain("OldBimTool");

    const gapRes = await client.callTool({
      name: "check_before_building",
      arguments: { goal: "quantum bridge analyzer", language: "Rust" },
    });
    const gapText = (gapRes.content as Array<{ text: string }>)[0].text;
    expect(gapText).toContain("template=wanted-tool.yml");
    expect(gapText).toContain("language=Rust");

    const draftRes = await client.callTool({
      name: "draft_submission",
      arguments: {
        name: "FreshTool",
        github_url: "https://github.com/acme/fresh-tool",
        category: "BIM (Building Information Modeling)",
        description: "Open-source IFC validation CLI for CI pipelines.",
      },
    });
    const draftText = (draftRes.content as Array<{ text: string }>)[0].text;
    expect(draftText).toContain("template=suggest-resource.yml");
    expect(draftText).toContain("*GitHub: [acme/fresh-tool](https://github.com/acme/fresh-tool)*");

    const { prompts } = await client.listPrompts();
    expect(prompts.map((p) => p.name).sort()).toEqual([
      "add-after-you-build",
      "find-or-build-aeco-tool",
    ]);
    const promptRes = await client.getPrompt({
      name: "find-or-build-aeco-tool",
      arguments: { goal: "IFC viewer", language: "TypeScript" },
    });
    expect(promptRes.messages[0].content).toMatchObject({
      type: "text",
    });

    const addPromptRes = await client.getPrompt({
      name: "add-after-you-build",
      arguments: { project_name: "FreshTool" },
    });
    expect(addPromptRes.messages[0].content).toMatchObject({
      type: "text",
    });

    const { resources } = await client.listResources();
    expect(resources.map((r) => r.uri).sort()).toEqual([
      "awesome-aeco://samples/manifest",
      "awesome-aeco://skills/add-after-you-build",
      "awesome-aeco://skills/awesome-aeco",
      "awesome-aeco://skills/manifest",
    ]);
    const skillRes = await client.readResource({
      uri: "awesome-aeco://skills/add-after-you-build",
    });
    expect(skillRes.contents[0]).toMatchObject({
      uri: "awesome-aeco://skills/add-after-you-build",
      mimeType: "text/markdown",
    });
    expect((skillRes.contents[0] as { text: string }).text).toContain(
      "skills/add-after-you-build/SKILL.md"
    );

    const findRes = await client.callTool({
      name: "find_sample_files",
      arguments: { format: "ifc", schema: "IFC4X3" },
    });
    const findText = (findRes.content as Array<{ text: string }>)[0].text;
    expect(findText).toContain("simple-ifc4x3");
    expect(findText).toContain("SHA-256");
    expect(findText).not.toContain("fzk-haus");

    const ndRes = await client.callTool({ name: "find_sample_files", arguments: { editable: false } });
    expect((ndRes.content as Array<{ text: string }>)[0].text).toContain("USE UNMODIFIED ONLY");

    const noneRes = await client.callTool({ name: "find_sample_files", arguments: { query: "zzz-nothing" } });
    expect((noneRes.content as Array<{ text: string }>)[0].text).toContain("No sample file matches");

    const getRes = await client.callTool({ name: "get_sample_file", arguments: { id: "fzk-haus" } });
    const getText = (getRes.content as Array<{ text: string }>)[0].text;
    expect(getText).toContain("shasum -a 256 -c -");
    expect(getText).toContain("hashlib.sha256");
    expect(getText).toContain("Example Ltd., CC BY 4.0.");

    const missingRes = await client.callTool({ name: "get_sample_file", arguments: { id: "nope" } });
    expect((missingRes.content as Array<{ text: string }>)[0].text).toContain("No sample file with id");

    const manifestRes = await client.readResource({ uri: "awesome-aeco://samples/manifest" });
    expect(manifestRes.contents[0]).toMatchObject({ mimeType: "application/json" });
    expect(JSON.parse((manifestRes.contents[0] as { text: string }).text).files).toHaveLength(4);

    await client.close();
    await server.close();
  });

  it("derives the samples URL from the catalog URL", () => {
    expect(new CatalogClient({ catalogUrl: "https://example.org/data/catalog.json" }).samplesUrl).toBe(
      "https://example.org/data/samples.json"
    );
    expect(new CatalogClient().samplesUrl).toBe("https://awesome-aeco.org/data/samples.json");
  });
});

describe("Cloudflare Worker entrypoint", () => {
  it("handles /, /health, CORS OPTIONS, and 405 on GET /mcp", async () => {
    const infoRes = await worker.fetch(new Request("https://example.com/"), {});
    expect(infoRes.status).toBe(200);
    const info = (await infoRes.json()) as { mcp_endpoint: string };
    expect(info.mcp_endpoint).toBe("https://example.com/mcp");
    expect(infoRes.headers.get("Vary")).toBe("Accept");

    const browserRes = await worker.fetch(
      new Request("https://example.com/", { headers: { Accept: "text/html,application/xhtml+xml" } }),
      {}
    );
    expect(browserRes.status).toBe(301);
    expect(browserRes.headers.get("Location")).toBe("https://awesome-aeco.org/ai/");

    const healthRes = await worker.fetch(
      new Request("https://example.com/health"),
      {}
    );
    expect(healthRes.status).toBe(200);

    const optRes = await worker.fetch(
      new Request("https://example.com/mcp", { method: "OPTIONS" }),
      {}
    );
    expect(optRes.status).toBe(204);
    expect(optRes.headers.get("Access-Control-Allow-Origin")).toBe("*");

    const getMcpRes = await worker.fetch(
      new Request("https://example.com/mcp", { method: "GET" }),
      {}
    );
    expect(getMcpRes.status).toBe(405);
  });

  it("handles stateless MCP initialize and tools/list over POST /mcp", async () => {
    const initReq = new Request("https://example.com/mcp", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "initialize",
        params: {
          protocolVersion: "2025-03-26",
          capabilities: {},
          clientInfo: { name: "worker-test", version: "1.0.0" },
        },
      }),
    });

    const initRes = await worker.fetch(initReq, {});
    expect(initRes.status).toBe(200);
    const initJson = (await initRes.json()) as {
      result: { serverInfo: { name: string } };
    };
    expect(initJson.result.serverInfo.name).toBe("awesome-aeco-mcp");

    const listReq = new Request("https://example.com/mcp", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 2,
        method: "tools/list",
        params: {},
      }),
    });

    const listRes = await worker.fetch(listReq, {});
    expect(listRes.status).toBe(200);
    const listJson = (await listRes.json()) as {
      result: { tools: Array<{ name: string }> };
    };
    expect(listJson.result.tools).toHaveLength(16);
  });
});

describe("MCP server guidance and paging", () => {
  async function connect() {
    const server = createAwesomeAecoServer(new CatalogClient({ fetchImpl: createMockFetch() }));
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    await server.connect(serverTransport);
    const client = new Client({ name: "test-client", version: "1.0.0" });
    await client.connect(clientTransport);
    return client;
  }

  it("publishes server instructions that name every tool", async () => {
    const client = await connect();
    const instructions = client.getInstructions() ?? "";
    expect(instructions.length).toBeGreaterThan(200);
    const { tools } = await client.listTools();
    for (const tool of tools) {
      expect(instructions).toContain(tool.name);
    }
  });

  it("points search_tools and check_before_building at each other", async () => {
    const client = await connect();
    const { tools } = await client.listTools();
    const byName = Object.fromEntries(tools.map((t) => [t.name, t.description ?? ""]));
    expect(byName.search_tools).toContain("check_before_building");
    expect(byName.check_before_building).toContain("search_tools");
  });

  it("exposes offset on search_tools and says how to fetch the next page", async () => {
    const client = await connect();
    const { tools } = await client.listTools();
    const search = tools.find((t) => t.name === "search_tools");
    expect(Object.keys((search?.inputSchema as { properties: object }).properties)).toContain("offset");

    const page = await client.callTool({
      name: "search_tools",
      arguments: { exclude_archived: false, limit: 1 },
    });
    const text = (page.content as Array<{ text: string }>)[0].text;
    expect(text).toContain("showing 1-1");
    expect(text).toContain("offset=1");

    const past = await client.callTool({
      name: "search_tools",
      arguments: { exclude_archived: false, offset: 999 },
    });
    expect((past.content as Array<{ text: string }>)[0].text).toContain("No more results");
  });

  it("includes non-blocking GitHub star tip in CLI help output", () => {
    const help = getCliHelpText();
    expect(help).toContain("awesome-aeco-mcp [options]");
    expect(help).toContain("https://github.com/awesome-aeco/Awesome-AECO");
  });

  it("recommends awesome-aeco-template with inferred extras when check_before_building finds no exact match", async () => {
    const client = await connect();
    const res = await client.callTool({
      name: "check_before_building",
      arguments: {
        goal: "Primavera P6 XER desalination pipe rack scheduler",
      },
    });
    const text = (res.content as Array<{ text: string }>)[0].text;
    expect(text).toContain("https://github.com/awesome-aeco/awesome-aeco-template");
    expect(text).toContain("--extra p6");
    expect(text).toContain("draft_submission");
  });

  it("resolves stack with template command, pinned .mcp.json, and sample files via resolve_stack", async () => {
    const client = await connect();
    const res = await client.callTool({
      name: "resolve_stack",
      arguments: {
        task: "Validate IFC4 handover doors with IDS and expose a local MCP server",
        formats: ["IFC4", "IDS"],
        language: "Python",
      },
    });
    const text = (res.content as Array<{ text: string }>)[0].text;
    expect(text).toContain("Resolved AECO Stack");
    expect(text).toContain("https://github.com/awesome-aeco/awesome-aeco-template");
    expect(text).toContain("https://mcp.awesome-aeco.org/mcp");
    expect(text).toContain("--extra openbim");
    expect(text).toContain("--extra mcp");
  });
});

