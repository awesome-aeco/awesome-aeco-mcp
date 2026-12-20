import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/server";
import { CatalogClient, DEFAULT_CATALOG_URL } from "./catalog.js";
import {
  createAwesomeAecoServer,
  SERVER_NAME,
  SERVER_VERSION,
} from "./server.js";

import {
  BASELINE_CALLS,
  BASELINE_SINCE,
  renderCallsBadgeSvg,
  UsageTracker,
} from "./usage-tracker.js";
import type { QueryUsageEvent } from "./server.js";

export { UsageTracker };

export interface Env {
  CATALOG_URL?: string;
  USAGE_TRACKER?: DurableObjectNamespace;
}

const DOCS_URL = "https://awesome-aeco.org/ai/";

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
  "Access-Control-Allow-Headers":
    "Content-Type, Accept, Mcp-Session-Id, Mcp-Protocol-Version",
  "Access-Control-Expose-Headers": "Mcp-Session-Id",
};

function withCors(response: Response): Response {
  const headers = new Headers(response.headers);
  for (const [key, value] of Object.entries(CORS_HEADERS)) {
    headers.set(key, value);
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

function createWorkerCatalogClient(catalogUrl: string): CatalogClient {
  return new CatalogClient({
    catalogUrl,
    // Keep cache per-request short and rely on Cloudflare edge caching
    cacheTtlMs: 0,
    fetchImpl: (input, init) =>
      fetch(input, {
        ...init,
        cf: {
          cacheTtl: 900,
          cacheEverything: true,
        },
      } as RequestInit),
  });
}

export default {
  async fetch(
    request: Request,
    env: Env,
    ctx?: ExecutionContext
  ): Promise<Response> {
    const url = new URL(request.url);
    const tracker = env.USAGE_TRACKER
      ? env.USAGE_TRACKER.get(env.USAGE_TRACKER.idFromName("global"))
      : undefined;

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    if (url.pathname === "/robots.txt" && request.method === "GET") {
      return new Response("User-agent: *\nAllow: /\n", {
        status: 200,
        headers: {
          "Content-Type": "text/plain; charset=utf-8",
          "Cache-Control": "public, max-age=3600",
        },
      });
    }

    if (url.pathname === "/.well-known/glama.json" && request.method === "GET") {
      return withCors(
        Response.json(
          {
            $schema: "https://glama.ai/mcp/schemas/server.json",
            maintainers: ["osama-ata"],
          },
          { headers: { "Cache-Control": "public, max-age=3600" } }
        )
      );
    }

    if (
      (url.pathname === "/.well-known/mcp/server-card.json" ||
        url.pathname === "/mcp/server-card") &&
      request.method === "GET"
    ) {
      return withCors(
        Response.json(
          {
            serverInfo: {
              name: SERVER_NAME,
              title: "Awesome AECO",
              version: SERVER_VERSION,
              description:
                "Remote Model Context Protocol (MCP) server for Awesome AECO.",
              websiteUrl: DOCS_URL,
            },
            transport: {
              type: "streamable-http",
              endpoint: "/mcp",
            },
            authentication: {
              required: false,
            },
          },
          { headers: { "Cache-Control": "public, max-age=3600" } }
        )
      );
    }

    if (url.pathname === "/stats" && request.method === "GET") {
      const stats = tracker
        ? await (await tracker.fetch("https://do/stats")).json()
        : {
            total_calls: BASELINE_CALLS,
            baseline_calls: BASELINE_CALLS,
            recorded_calls: 0,
            tool_calls: 0,
            since: BASELINE_SINCE,
            by_tool: [],
            daily: [],
          };
      return withCors(
        Response.json(stats, {
          headers: { "Cache-Control": "public, max-age=300" },
        })
      );
    }

    if (url.pathname === "/stats/rd" && request.method === "GET") {
      const rd = tracker
        ? await (await tracker.fetch("https://do/rd")).json()
        : { top_queries: [], unmet_demand_queries: [], clients: [] };
      return withCors(
        Response.json(rd, {
          headers: { "Cache-Control": "public, max-age=300" },
        })
      );
    }

    if (url.pathname === "/badge/calls.svg" && request.method === "GET") {
      const totalCalls = tracker
        ? (
            (await (await tracker.fetch("https://do/stats")).json()) as {
              total_calls: number;
            }
          ).total_calls
        : BASELINE_CALLS;
      return new Response(renderCallsBadgeSvg(totalCalls), {
        status: 200,
        headers: {
          "Content-Type": "image/svg+xml; charset=utf-8",
          "Cache-Control": "public, max-age=300",
        },
      });
    }

    if (url.pathname === "/health" && request.method === "GET") {
      return withCors(
        Response.json({
          status: "ok",
          name: SERVER_NAME,
          version: SERVER_VERSION,
        })
      );
    }

    if (url.pathname === "/" && request.method === "GET") {
      // Browsers and crawlers get the human docs page, so the subdomain doesn't index as a
      // thin JSON stub; API clients asking for JSON keep the machine-readable summary.
      const accept = request.headers.get("Accept") ?? "";
      if (accept.includes("text/html")) {
        return new Response(null, {
          status: 301,
          headers: { Location: DOCS_URL, Vary: "Accept", "Cache-Control": "public, max-age=3600" },
        });
      }
      return withCors(
        Response.json({
          name: SERVER_NAME,
          version: SERVER_VERSION,
          description:
            "Remote Model Context Protocol (MCP) server for Awesome AECO.",
          mcp_endpoint: `${url.origin}/mcp`,
          catalog_url: env.CATALOG_URL ?? DEFAULT_CATALOG_URL,
          docs: DOCS_URL,
          repository: "https://github.com/awesome-aeco/awesome-aeco-mcp",
        }, { headers: { Vary: "Accept" } })
      );
    }

    if (url.pathname === "/mcp") {
      if (request.method !== "POST") {
        return withCors(
          Response.json(
            {
              jsonrpc: "2.0",
              error: {
                code: -32000,
                message:
                  "Method not allowed. Send JSON-RPC requests via POST /mcp (stateless Streamable HTTP).",
              },
              id: null,
            },
            { status: 405, headers: { Allow: "POST, OPTIONS" } }
          )
        );
      }

      let rpcMethod: string | undefined;
      let toolName: string | undefined;
      let rpcClient: string | undefined;
      if (tracker) {
        const body = (await request
          .clone()
          .json()
          .catch(() => null)) as {
          method?: string;
          params?: { name?: string; clientInfo?: { name?: string } };
        } | null;
        rpcMethod = body?.method;
        if (rpcMethod === "tools/call") {
          toolName = body?.params?.name;
        }
        rpcClient =
          body?.params?.clientInfo?.name ||
          request.headers.get("User-Agent")?.split(/[\s/]/)[0] ||
          undefined;
      }

      const pendingQueries: QueryUsageEvent[] = [];
      const client = createWorkerCatalogClient(
        env.CATALOG_URL ?? DEFAULT_CATALOG_URL
      );
      const server = createAwesomeAecoServer(client, {
        onQuery: tracker ? (ev) => pendingQueries.push(ev) : undefined,
      });
      const transport = new WebStandardStreamableHTTPServerTransport({
        sessionIdGenerator: undefined,
        enableJsonResponse: true,
      });

      await server.connect(transport);
      try {
        const response = await transport.handleRequest(request);
        if (tracker && ctx) {
          ctx.waitUntil(
            Promise.all([
              tracker.fetch("https://do/record-request", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  status: response.status,
                  rpcMethod,
                  toolName,
                  client: rpcClient,
                }),
              }),
              ...pendingQueries.map((ev) =>
                tracker.fetch("https://do/record-query", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify(ev),
                })
              ),
            ]).catch(() => {})
          );
        }
        return withCors(response);
      } finally {
        await server.close();
      }
    }

    return withCors(
      Response.json(
        { error: "Not found", mcp_endpoint: `${url.origin}/mcp` },
        { status: 404 }
      )
    );
  },
};
