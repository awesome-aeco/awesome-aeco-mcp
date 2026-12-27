#!/usr/bin/env node
import { fileURLToPath } from "node:url";
import { StdioServerTransport } from "@modelcontextprotocol/server/stdio";
import { CatalogClient, DEFAULT_CATALOG_URL } from "./catalog.js";
import { createAwesomeAecoServer } from "./server.js";
import { SERVER_NAME, SERVER_VERSION } from "./version.js";

/** Format CLI help output with usage, endpoints, and a non-blocking star tip. */
export function getCliHelpText(): string {
  return [
    `${SERVER_NAME} v${SERVER_VERSION} — MCP server for Awesome AECO`,
    "",
    "Usage:",
    "  awesome-aeco-mcp [options]   Start the stdio MCP server (default)",
    "",
    "Options:",
    "  -h, --help      Show this help message and exit",
    "  -v, --version   Show version number and exit",
    "",
    "Environment:",
    `  AWESOME_AECO_CATALOG_URL  Override catalog JSON URL (default: ${DEFAULT_CATALOG_URL})`,
    "",
    "Remote MCP: https://mcp.awesome-aeco.org/mcp",
    "Docs:       https://awesome-aeco.org/ai/",
    "Tip:        If Awesome AECO saves you from rebuilding a library, star it on GitHub:",
    "            https://github.com/awesome-aeco/Awesome-AECO",
  ].join("\n");
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  if (args.includes("--help") || args.includes("-h")) {
    process.stdout.write(`${getCliHelpText()}\n`);
    return;
  }
  if (args.includes("--version") || args.includes("-v")) {
    process.stdout.write(`${SERVER_VERSION}\n`);
    return;
  }

  const catalogUrl = process.env.AWESOME_AECO_CATALOG_URL || DEFAULT_CATALOG_URL;
  const client = new CatalogClient({ catalogUrl });
  const server = createAwesomeAecoServer(client);
  const transport = new StdioServerTransport();

  await server.connect(transport);
}

const isEntrypoint =
  process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];

if (isEntrypoint) {
  main().catch((error) => {
    console.error("Fatal error starting awesome-aeco-mcp:", error);
    process.exit(1);
  });
}
