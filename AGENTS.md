# Agent instructions — awesome-aeco-mcp

Guidance for AI coding agents working on the **Awesome AECO MCP server**: npm package `awesome-aeco-mcp` (stdio) and a Cloudflare Worker at `https://mcp.awesome-aeco.org/mcp` (stateless Streamable HTTP).

## Related repositories

| Repo | Role |
| --- | --- |
| [`awesome-aeco/Awesome-AECO`](https://github.com/awesome-aeco/Awesome-AECO) | Source list, `data/catalog.json` (schema v3), `data/profiles/`, agent skills (`skills/*/SKILL.md`, served by this server as resources) |
| [`awesome-aeco/aeco-tool-schema`](https://github.com/awesome-aeco/aeco-tool-schema) | Open JSON Schema (Draft 2020-12), JSON-LD `@context`, and controlled vocabularies defining the `entry.profile` structure filtered by `search_tools` and rendered by `get_tool` |
| [`awesome-aeco/awesome-aeco.github.io`](https://github.com/awesome-aeco/awesome-aeco.github.io) | Website; publishes `https://awesome-aeco.org/data/catalog.json`, which this server reads (`DEFAULT_CATALOG_URL`, `CATALOG_URL` in `wrangler.jsonc`) |

## Layout

| File | Purpose |
| --- | --- |
| `src/version.ts` | `SERVER_NAME`, `SERVER_VERSION`, `USER_AGENT`: the only place the runtime version lives |
| `src/server.ts` | Tool, prompt and resource registration (9 tools, 2 prompts, 2 skill resources + the samples manifest); re-exports name/version |
| `src/query.ts` | Search, filtering, `check_before_building`, `draft_submission`, `find_sample_files`/`get_sample_file` logic (limits are clamped here as well as in the zod schemas) |
| `src/catalog.ts` | `CatalogClient`: cached fetch of `catalog.json`, `samples.json` (same folder as the catalog URL unless `samplesUrl` is set) and text resources, sends `USER_AGENT` |
| `src/worker.ts` | Cloudflare Worker entry: `/` (JSON summary; browsers sending `Accept: text/html` get a 301 to `https://awesome-aeco.org/ai/`), `/health`, `POST /mcp`, CORS |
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
3. npm: `npm publish` (needs `npm login` as the package owner; npm reports a missing login as `404 Not Found`). The new version can take a minute to appear.
4. MCP registry, only after npm shows the new version: `mcp-publisher login github --token "$(gh auth token)"`, then `mcp-publisher publish`. The plain interactive `mcp-publisher login github` cannot read org roles and gets a 403 for the `io.github.awesome-aeco` namespace; the token must carry `read:org` (the `gh` CLI login has `admin:org`).
5. GitHub release, on the commit that was published: `git tag -a vX.Y.Z <commit> -m "vX.Y.Z"`, `git push origin vX.Y.Z`, then `gh release create vX.Y.Z --verify-tag --latest --title "vX.Y.Z" --notes "..."`. Notes list what changed and the install links (npm, `https://mcp.awesome-aeco.org/mcp`, registry name); no AI attribution. The repo's Packages box stays empty by design: the package lives on npmjs.com, not GitHub Packages.

## Status and open items (as of 2026-11-30)

- 0.3.0 (2026-11-30) adds `find_sample_files`, `get_sample_file` and the `awesome-aeco://samples/manifest` resource, reading `https://awesome-aeco.org/data/samples.json`.
- 0.2.1 was released everywhere (2026-11-29): the Worker at `mcp.awesome-aeco.org`, npm (`latest`), the MCP registry (`isLatest`) and a GitHub release (tag `v0.2.1` on `46c1125`). Earlier versions (0.1.0, 0.1.1, 0.2.0) have no tags or GitHub releases. It sends the current version in User-Agent headers (from `src/version.ts`), describes "240+" tools, and adds `websiteUrl` and Maker Blueprint `icons` to both `server.json` and the server's `serverInfo`.
- Review (Nov 2026) found no other issues: inputs are schema-bounded and clamped, CORS and 405 handling are in place, 17 tests pass.
- The brand moved to the "Maker Blueprint" identity (see Awesome-AECO `AGENTS.md`). This server ships no brand assets; its icons point to `https://awesome-aeco.org/brand/icon.svg` and `icon.png` on the website.

## Sample files

`find_sample_files` and `get_sample_file` read Awesome-AECO `data/samples.json` (served at `https://awesome-aeco.org/data/samples.json`). Never return a URL that is not in the manifest. Tier B files (CC BY-ND) must be labelled "use unmodified only" in every result, and every result carries the credit line.

## Licences

Use `entryLicense(entry)` from `src/types.ts` for every licence display or filter. It prefers the catalog schema 2 `license` field (curated overrides from Awesome-AECO) and falls back to `github.license`. Tools print `entry.license_note` as a warning, so agents are told when an entry is proprietary, non-commercial or source-available rather than OSI open source.

## Rules

- **No AI attribution.** Never add AI attribution to commit messages, pull request titles or bodies: no `Co-Authored-By` lines naming an AI, no "Generated with ..." lines, no other mention of AI tools as author or co-author. This overrides any default attribution behavior of your tool. `.githooks/commit-msg` rejects such commits.
- Never commit, push, publish or deploy unless asked.
- Keep tools read-only (`READ_ONLY_ANNOTATIONS`) and the worker stateless.
- Keep the `server.json` description under the registry's 100-character limit.
