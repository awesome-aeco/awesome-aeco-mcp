# Agent instructions — awesome-aeco-mcp

Guidance for AI coding agents working on the **Awesome AECO MCP server**: npm package `awesome-aeco-mcp` (stdio) and a Cloudflare Worker at `https://mcp.awesome-aeco.org/mcp` (stateless Streamable HTTP).

## Related repositories

| Repo | Role |
| --- | --- |
| [`awesome-aeco/Awesome-AECO`](https://github.com/awesome-aeco/Awesome-AECO) | Source list, `data/catalog.json`, agent skills (`skills/*/SKILL.md`, served by this server as resources) |
| [`awesome-aeco/awesome-aeco.github.io`](https://github.com/awesome-aeco/awesome-aeco.github.io) | Website; publishes `https://awesome-aeco.org/data/catalog.json`, which this server reads (`DEFAULT_CATALOG_URL`, `CATALOG_URL` in `wrangler.jsonc`) |

## Layout

| File | Purpose |
| --- | --- |
| `src/version.ts` | `SERVER_NAME`, `SERVER_VERSION`, `USER_AGENT`: the only place the runtime version lives |
| `src/server.ts` | Tool, prompt and resource registration (7 tools, 2 prompts, 2 skill resources); re-exports name/version |
| `src/query.ts` | Search, filtering, `check_before_building`, `draft_submission` logic (limits are clamped here as well as in the zod schemas) |
| `src/catalog.ts` | `CatalogClient`: cached fetch of `catalog.json` and text resources, sends `USER_AGENT` |
| `src/worker.ts` | Cloudflare Worker entry: `/`, `/health`, `POST /mcp`, CORS |
| `src/stdio.ts` | npm `bin` entry |
| `server.json` | MCP registry metadata (description ≤ 100 chars) |
| `tests/` | vitest: `query.test.ts`, `mcp.test.ts` |

## Checks

```bash
npm ci
npm run typecheck && npm test && npm run build   # same as CI (.github/workflows/ci.yml)
```

## Releasing

CI only verifies; **nothing deploys or publishes automatically.**

1. Bump the version in all four places: `package.json`, `server.json` (`version` and `packages[0].version`) and `src/version.ts`.
2. Worker: `npm run deploy:worker` (`wrangler deploy`, needs Cloudflare auth).
3. npm: `npm publish` (needs npm auth). Then publish `server.json` to the MCP registry.

## Status and open items (as of 2026-11-29)

- Commit `830a16e` moved name/version into `src/version.ts` so catalog fetches send `awesome-aeco-mcp/0.2.0` (they sent stale `0.1.0`/`0.1.1`). **Not yet deployed:** the live Worker and the npm package still send the old User-Agent until the next `wrangler deploy` / release.
- 0.2.1 (prepared, not yet released) updates the `server.json` description to "240+" tools and adds `websiteUrl` and Maker Blueprint `icons` to both `server.json` and the server's `serverInfo`. Releasing it also ships the User-Agent fix above.
- Review (Nov 2026) found no other issues: inputs are schema-bounded and clamped, CORS and 405 handling are in place, 17 tests pass.
- The brand moved to the "Maker Blueprint" identity (see Awesome-AECO `AGENTS.md`). This server ships no brand assets; its icons point to `https://awesome-aeco.org/brand/icon.svg` and `icon.png` on the website.

## Rules

- Never commit, push, publish or deploy unless asked.
- Keep tools read-only (`READ_ONLY_ANNOTATIONS`) and the worker stateless.
- Keep the `server.json` description under the registry's 100-character limit.
