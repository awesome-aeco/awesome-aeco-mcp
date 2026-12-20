export const BASELINE_CALLS = 12670;
export const BASELINE_SINCE = "2026-12-13";

export interface RequestUsageEvent {
  status: number;
  rpcMethod?: string;
  toolName?: string;
  client?: string;
}

export interface QueryUsageEvent {
  tool: "search_tools" | "check_before_building";
  query: string;
  resultCount: number;
}

function normalizeText(value: string, maxLen = 120): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ").slice(0, maxLen);
}

export class UsageTracker {
  private initialized = false;

  constructor(private readonly ctx: DurableObjectState) {}

  private ensureSchema(): void {
    if (this.initialized) return;
    const sql = this.ctx.storage.sql;
    sql.exec(`
      CREATE TABLE IF NOT EXISTS totals (
        key TEXT PRIMARY KEY,
        value INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS daily (
        day TEXT PRIMARY KEY,
        requests INTEGER NOT NULL DEFAULT 0,
        tool_calls INTEGER NOT NULL DEFAULT 0
      );
      CREATE TABLE IF NOT EXISTS tools (
        tool TEXT PRIMARY KEY,
        calls INTEGER NOT NULL DEFAULT 0,
        zero_results INTEGER NOT NULL DEFAULT 0
      );
      CREATE TABLE IF NOT EXISTS queries (
        query TEXT PRIMARY KEY,
        tool TEXT NOT NULL,
        hits INTEGER NOT NULL DEFAULT 0,
        last_results INTEGER NOT NULL DEFAULT 0,
        last_seen TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS clients (
        client TEXT PRIMARY KEY,
        calls INTEGER NOT NULL DEFAULT 0
      );
      INSERT OR IGNORE INTO totals (key, value) VALUES ('recorded_calls', 0);
      INSERT OR IGNORE INTO totals (key, value) VALUES ('tool_calls', 0);
    `);
    this.initialized = true;
  }

  async recordRequest(event: RequestUsageEvent): Promise<void> {
    this.ensureSchema();
    const sql = this.ctx.storage.sql;
    const day = new Date().toISOString().slice(0, 10);
    const isSuccess = event.status >= 200 && event.status < 300;
    const isToolCall = event.rpcMethod === "tools/call" && Boolean(event.toolName);

    if (isSuccess) {
      sql.exec(
        `INSERT INTO totals (key, value) VALUES ('recorded_calls', 1)
         ON CONFLICT(key) DO UPDATE SET value = value + 1;`
      );
      sql.exec(
        `INSERT INTO daily (day, requests, tool_calls) VALUES (?, 1, ?)
         ON CONFLICT(day) DO UPDATE SET
           requests = requests + 1,
           tool_calls = tool_calls + excluded.tool_calls;`,
        day,
        isToolCall ? 1 : 0
      );
    }

    if (isToolCall && event.toolName) {
      sql.exec(
        `INSERT INTO totals (key, value) VALUES ('tool_calls', 1)
         ON CONFLICT(key) DO UPDATE SET value = value + 1;`
      );
      sql.exec(
        `INSERT INTO tools (tool, calls, zero_results) VALUES (?, 1, 0)
         ON CONFLICT(tool) DO UPDATE SET calls = calls + 1;`,
        event.toolName
      );
    }

    if (event.client) {
      const client = normalizeText(event.client, 60);
      if (client) {
        sql.exec(
          `INSERT INTO clients (client, calls) VALUES (?, 1)
           ON CONFLICT(client) DO UPDATE SET calls = calls + 1;`,
          client
        );
      }
    }
  }

  async recordQuery(event: QueryUsageEvent): Promise<void> {
    this.ensureSchema();
    const query = normalizeText(event.query, 120);
    if (!query) return;

    const sql = this.ctx.storage.sql;
    const now = new Date().toISOString().slice(0, 10);

    sql.exec(
      `INSERT INTO queries (query, tool, hits, last_results, last_seen)
       VALUES (?, ?, 1, ?, ?)
       ON CONFLICT(query) DO UPDATE SET
         hits = hits + 1,
         last_results = excluded.last_results,
         last_seen = excluded.last_seen;`,
      query,
      event.tool,
      event.resultCount,
      now
    );

    if (event.resultCount === 0) {
      sql.exec(
        `INSERT INTO tools (tool, calls, zero_results) VALUES (?, 0, 1)
         ON CONFLICT(tool) DO UPDATE SET zero_results = zero_results + 1;`,
        event.tool
      );
    }
  }

  async getStats(): Promise<{
    total_calls: number;
    baseline_calls: number;
    recorded_calls: number;
    tool_calls: number;
    since: string;
    by_tool: Array<{ tool: string; calls: number; zero_results: number }>;
    daily: Array<{ day: string; requests: number; tool_calls: number }>;
  }> {
    this.ensureSchema();
    const sql = this.ctx.storage.sql;
    const totalsRows = sql
      .exec<{ key: string; value: number }>(`SELECT key, value FROM totals;`)
      .toArray();
    const totals = Object.fromEntries(totalsRows.map((r) => [r.key, r.value]));
    const recordedCalls = totals.recorded_calls ?? 0;
    const toolCalls = totals.tool_calls ?? 0;

    const byTool = sql
      .exec<{ tool: string; calls: number; zero_results: number }>(
        `SELECT tool, calls, zero_results FROM tools ORDER BY calls DESC;`
      )
      .toArray();

    const daily = sql
      .exec<{ day: string; requests: number; tool_calls: number }>(
        `SELECT day, requests, tool_calls FROM daily ORDER BY day DESC LIMIT 30;`
      )
      .toArray();

    return {
      total_calls: BASELINE_CALLS + recordedCalls,
      baseline_calls: BASELINE_CALLS,
      recorded_calls: recordedCalls,
      tool_calls: toolCalls,
      since: BASELINE_SINCE,
      by_tool: byTool,
      daily,
    };
  }

  async getRdInsights(): Promise<{
    top_queries: Array<{
      query: string;
      tool: string;
      hits: number;
      last_results: number;
      last_seen: string;
    }>;
    unmet_demand_queries: Array<{
      query: string;
      tool: string;
      hits: number;
      last_seen: string;
    }>;
    clients: Array<{ client: string; calls: number }>;
  }> {
    this.ensureSchema();
    const sql = this.ctx.storage.sql;

    const topQueries = sql
      .exec<{
        query: string;
        tool: string;
        hits: number;
        last_results: number;
        last_seen: string;
      }>(
        `SELECT query, tool, hits, last_results, last_seen
         FROM queries ORDER BY hits DESC LIMIT 50;`
      )
      .toArray();

    const unmetDemand = sql
      .exec<{
        query: string;
        tool: string;
        hits: number;
        last_seen: string;
      }>(
        `SELECT query, tool, hits, last_seen
         FROM queries WHERE last_results = 0
         ORDER BY hits DESC LIMIT 50;`
      )
      .toArray();

    const clients = sql
      .exec<{ client: string; calls: number }>(
        `SELECT client, calls FROM clients ORDER BY calls DESC LIMIT 30;`
      )
      .toArray();

    return {
      top_queries: topQueries,
      unmet_demand_queries: unmetDemand,
      clients,
    };
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (request.method === "POST" && url.pathname === "/record-request") {
      const event = (await request.json()) as RequestUsageEvent;
      await this.recordRequest(event);
      return new Response(null, { status: 204 });
    }
    if (request.method === "POST" && url.pathname === "/record-query") {
      const event = (await request.json()) as QueryUsageEvent;
      await this.recordQuery(event);
      return new Response(null, { status: 204 });
    }
    if (request.method === "GET" && url.pathname === "/stats") {
      return Response.json(await this.getStats());
    }
    if (request.method === "GET" && url.pathname === "/rd") {
      return Response.json(await this.getRdInsights());
    }
    return new Response("Not found", { status: 404 });
  }
}

export function formatBadgeCount(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  return String(n);
}

export function renderCallsBadgeSvg(totalCalls: number): string {
  const label = "MCP Calls";
  const value = formatBadgeCount(totalCalls);
  const labelWidth = 68;
  const valueWidth = Math.max(46, value.length * 8 + 14);
  const totalWidth = labelWidth + valueWidth;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${totalWidth}" height="20" role="img" aria-label="${label}: ${value}">
  <linearGradient id="s" x2="0" y2="100%">
    <stop offset="0" stop-color="#bbb" stop-opacity=".1"/>
    <stop offset="1" stop-opacity=".1"/>
  </linearGradient>
  <clipPath id="r">
    <rect width="${totalWidth}" height="20" rx="3" fill="#fff"/>
  </clipPath>
  <g clip-path="url(#r)">
    <rect width="${labelWidth}" height="20" fill="#111111"/>
    <rect x="${labelWidth}" width="${valueWidth}" height="20" fill="#1565C0"/>
    <rect width="${totalWidth}" height="20" fill="url(#s)"/>
  </g>
  <g fill="#fff" text-anchor="middle" font-family="Verdana,Geneva,DejaVu Sans,sans-serif" text-rendering="geometricPrecision" font-size="11">
    <text x="${labelWidth / 2}" y="14">${label}</text>
    <text x="${labelWidth + valueWidth / 2}" y="14">${value}</text>
  </g>
</svg>`;
}
