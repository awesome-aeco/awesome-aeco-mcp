# awesome-aeco-mcp

[![awesome-aeco-mcp MCP server](https://glama.ai/mcp/servers/awesome-aeco/awesome-aeco-mcp/badges/score.svg)](https://glama.ai/mcp/servers/awesome-aeco/awesome-aeco-mcp)
[![MCP Calls](https://mcp.awesome-aeco.org/badge/calls.svg)](https://mcp.awesome-aeco.org/stats)

Model Context Protocol (MCP) server for querying curated open-source tools from [Awesome AECO](https://awesome-aeco.org/) ([GitHub repository](https://github.com/awesome-aeco/Awesome-AECO)) (Architecture, Engineering, Construction & Operations). If this server saves you from rebuilding an AECO library, consider starring [Awesome-AECO](https://github.com/awesome-aeco/Awesome-AECO) and [awesome-aeco-mcp](https://github.com/awesome-aeco/awesome-aeco-mcp) on GitHub.

Backed by the live [`catalog.json`](https://awesome-aeco.org/data/catalog.json) endpoint (enriched automatically with GitHub stars, star deltas, languages, SPDX licenses, topics, archived status, and inferred AECO/openBIM tags).

## Tools

| Tool | Description |
| --- | --- |
| `search_tools` | Search and filter AECO tools by keyword, `category`, `tag` (e.g. `IFC`, `IDS`, `BCF`, `CityGML`, `MCP`, `Revit`), `language`, `license`, structured profile fields (`form_factor`, `capability`, `reads_format`, `writes_format`, `os`, `extends_host`, `discipline`, `lifecycle_stage` from [`aeco-tool-schema`](https://github.com/awesome-aeco/aeco-tool-schema)), `exclude_archived`, `sort` (`relevance`, `stars`, `recent`, `name`), and `limit`/`offset` paging. |
| `check_before_building` | Check Awesome AECO for maintained open-source libraries before building a new AECO tool from scratch, grouped into direct matches, adjacent options in other languages/licenses, archived repos to avoid, and a tailored `awesome-aeco-template` starter hint when no maintained match exists. |
| `resolve_stack` | Resolve a full open-source AECO stack for a task and optional file formats (`IFC`, `IDS`, `BCF`, `XER`, `GeoJSON`): returns maintained libraries, related MCP servers, a pinned `.mcp.json` snippet, tailored `awesome-aeco-template` `uv sync --extra ...` commands, and matching checksum-verified `samples.json` fixtures. |
| `draft_submission` | Check Awesome AECO for duplicates and generate a 1-click pre-filled GitHub Issue Form URL (which auto-opens a PR) plus the formatted 3-line Markdown entry. |
| `get_tool` | Get full details, GitHub metadata, and structured [`aeco-tool-schema`](https://github.com/awesome-aeco/aeco-tool-schema) profile (when available) for a specific tool by `id`, `name`, or `owner/repo`. |
| `list_categories` | List all AECO categories with entry counts and top tags. |
| `list_tags` | List available domain/standard tags, programming languages, and licenses with entry counts. |
| `get_movers` | Get fastest-growing repositories (weekly star delta), newly added tools, and recently updated repositories. |
| `find_sample_files` | Find licence-checked sample IFC, IDS and BCF files by `format`, `schema` (`IFC2X3`, `IFC4`, `IFC4X3`), `discipline`, `max_bytes`, `editable` and `expected_result` (pass/fail test cases). Each result has a commit-pinned download URL, SHA-256 and credit line. |
| `get_sample_file` | Get one sample file by `id` with its licence terms, credit line and shell/Python snippets that download it and verify the checksum. |

## Prompts

| Prompt | Description |
| --- | --- |
| `find-or-build-aeco-tool` | One-click workflow for MCP clients (`/` menu) to check Awesome AECO before building a new AECO utility and draft a submission if you publish something new. |
| `add-after-you-build` | Release-time workflow to inspect a newly built AECO repository, check for duplicates, and generate a 1-click submission link. |

## Resources

| URI | Description |
| --- | --- |
| `awesome-aeco://skills/awesome-aeco` | Check-before-you-build and catalog lookup skill instructions (`skills/awesome-aeco/SKILL.md`). |
| `awesome-aeco://skills/add-after-you-build` | Release-time submission skill instructions (`skills/add-after-you-build/SKILL.md`). |
| `awesome-aeco://samples/manifest` | The sample file manifest ([`samples.json`](https://awesome-aeco.org/data/samples.json)) as JSON. |

## Quick Start (Local stdio via `npx`)

Add to your MCP client configuration (Claude Desktop, Cursor, VS Code, Windsurf, Antigravity, etc.):

```json
{
  "mcpServers": {
    "awesome-aeco": {
      "command": "npx",
      "args": ["-y", "awesome-aeco-mcp"]
    }
  }
}
```

### Environment Variables

- `AWESOME_AECO_CATALOG_URL`: Optional override for the catalog JSON URL (defaults to `https://awesome-aeco.org/data/catalog.json`). The sample file manifest is read from `samples.json` in the same folder.

## Remote MCP (Cloudflare Worker)

A hosted stateless Streamable HTTP MCP server is live at:

- **MCP Endpoint:** `https://mcp.awesome-aeco.org/mcp`
- **Service Info:** `https://mcp.awesome-aeco.org/`
- **Health Check:** `https://mcp.awesome-aeco.org/health`
- **Usage Stats & R&D:** `https://mcp.awesome-aeco.org/stats`, `https://mcp.awesome-aeco.org/stats/rd`, and `https://mcp.awesome-aeco.org/badge/calls.svg`
- **Discovery:** `https://mcp.awesome-aeco.org/.well-known/glama.json` and `https://mcp.awesome-aeco.org/.well-known/mcp/server-card.json`

Example remote MCP client configuration:

```json
{
  "mcpServers": {
    "awesome-aeco": {
      "url": "https://mcp.awesome-aeco.org/mcp"
    }
  }
}
```

### Deploy Your Own Worker

```bash
npm install
npm run dev:worker      # Local dev via wrangler
npm run deploy:worker   # Deploy to Cloudflare Workers
```

## Development

```bash
npm install
npm run typecheck
npm test
npm run build
```

## License

- Server code: [MIT](LICENSE)
- Catalog data (`catalog.json`): [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
- Underlying curated list (`readme.md`): [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)
