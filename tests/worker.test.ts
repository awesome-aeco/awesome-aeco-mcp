import { describe, expect, it } from "vitest";
import worker from "../src/worker.js";

describe("worker discovery endpoints", () => {
  it("serves robots.txt", async () => {
    const res = await worker.fetch(
      new Request("https://mcp.awesome-aeco.org/robots.txt"),
      {}
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toContain("text/plain");
    expect(await res.text()).toContain("Allow: /");
  });

  it("serves /.well-known/glama.json", async () => {
    const res = await worker.fetch(
      new Request("https://mcp.awesome-aeco.org/.well-known/glama.json"),
      {}
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as { maintainers: string[] };
    expect(body.maintainers).toEqual(["osama-ata"]);
  });

  it("serves /.well-known/mcp/server-card.json and /mcp/server-card", async () => {
    for (const path of [
      "/.well-known/mcp/server-card.json",
      "/mcp/server-card",
    ]) {
      const res = await worker.fetch(
        new Request(`https://mcp.awesome-aeco.org${path}`),
        {}
      );
      expect(res.status).toBe(200);
      const body = (await res.json()) as {
        serverInfo: { name: string };
        transport: { type: string; endpoint: string };
        authentication: { required: boolean };
      };
      expect(body.serverInfo.name).toBe("awesome-aeco-mcp");
      expect(body.transport).toEqual({
        type: "streamable-http",
        endpoint: "/mcp",
      });
      expect(body.authentication.required).toBe(false);
    }
  });

  it("returns 405 with Allow header on GET /mcp", async () => {
    const res = await worker.fetch(
      new Request("https://mcp.awesome-aeco.org/mcp"),
      {}
    );
    expect(res.status).toBe(405);
    expect(res.headers.get("Allow")).toBe("POST, OPTIONS");
  });
});
