import { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { CatalogClient } from "./catalog.js";
import {
  checkBeforeBuilding,
  draftSubmission,
  findSampleFiles,
  getSampleFile,
  getMovers,
  getTool,
  listCategories,
  listTags,
  searchTools,
} from "./query.js";
import type { CatalogEntry, SampleFile } from "./types.js";
import { entryLicense } from "./types.js";

import { SERVER_NAME, SERVER_VERSION } from "./version.js";

export { SERVER_NAME, SERVER_VERSION };

const SERVER_INSTRUCTIONS = [
  "Awesome AECO is a curated catalog of open-source tools for Architecture, Engineering, Construction and Operations (BIM, IFC, CAD, GIS, simulation, structural analysis, digital twins) plus licence-checked sample files. Every tool is read-only; nothing is written or submitted on your behalf.",
  "",
  "Finding tools:",
  "- Before building any AECO utility, parser, viewer, plugin or MCP server from scratch, call check_before_building. It returns a grouped decision: direct matches, adjacent options in other languages or licences, and archived projects to avoid.",
  "- To assemble a full stack for a task or file format (maintained libraries, MCP servers, awesome-aeco-template extras, pinned .mcp.json, and matching sample files), call resolve_stack.",
  "- To browse or filter the catalog, call search_tools. Use list_categories and list_tags first if you need valid filter values. Results are paged: pass offset to read further pages.",
  "- To read one entry in full, call get_tool. To see what is trending or newly added, call get_movers.",
  "",
  "Sample files:",
  "- Call find_sample_files to locate IFC, IDS and BCF test files, then get_sample_file for the licence terms, credit line, pinned download URL and SHA-256. Always show the credit line, and respect files marked \"use unmodified only\".",
  "",
  "Papers, benchmarks & datasets:",
  "- Call search_papers to find AECO research papers linked to repositories, get_leaderboard to inspect benchmark evaluations by task_id, find_datasets to discover open-licensed datasets, and draft_paper_submission to format a new paper entry.",
  "",
  "Agent skills & plugins:",
  "- Call find_skills to discover privacy-tiered AECO Agent Skills (local-only or external-query) and plugins in awesome-aeco/awesome-aeco-skills, then get_skill for the full SKILL.md instructions.",
  "",
  "Listing a new tool:",
  "- Call draft_submission. It checks for duplicates and returns a pre-filled GitHub Issue Form link and the formatted entry. The user must open the link and submit it.",
  "",
  "Licences: results show each tool's licence. Flag proprietary, non-commercial or source-available entries to the user instead of treating them as open source.",
].join("\n");

const READ_ONLY_ANNOTATIONS = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
} as const;

const TEMPLATE_REPO_URL = "https://github.com/awesome-aeco/awesome-aeco-template";

function inferTemplateExtras(text: string): string[] {
  const extras: string[] = [];
  if (/\b(ifc|ifc4|ifc4x3|openbim|bim|ids|bcf|bsdd|revit|bonsai)\b/i.test(text)) {
    extras.push("openbim");
  }
  if (/\b(xer|p6|primavera|schedule|cpm|dcma)\b/i.test(text)) {
    extras.push("p6");
  }
  if (/\b(mcp|agent|model context protocol|stdio)\b/i.test(text)) {
    extras.push("mcp");
  }
  return extras;
}

function formatTemplateScaffoldHint(text: string): string {
  const extras = inferTemplateExtras(text);
  const extraFlags = extras.map((e) => `--extra ${e}`).join(" ");
  const syncCmd = extraFlags ? `uv sync ${extraFlags}` : "uv sync";
  return [
    "## Recommended Starter Template (`awesome-aeco-template`)",
    `- Template repository (MIT, Python 3.12+, uv + multi-stage Docker, pre-wired \`.mcp.json\` & \`.aeco-tool.json\`): ${TEMPLATE_REPO_URL}`,
    `- Quick setup: \`${syncCmd}\``,
    "- Pull checksum-verified test fixtures via `find_sample_files` and verify them with `aeco_template.samples.verify_sha256`.",
  ].join("\n");
}

function formatEntrySummary(entry: CatalogEntry): string {
  const parts: string[] = [`- **${entry.name}** (\`${entry.id}\`)`];
  const meta: string[] = [entry.category];
  if (entry.github?.stars !== null && entry.github?.stars !== undefined) {
    const delta =
      entry.github.stars_delta && entry.github.stars_delta > 0
        ? ` (+${entry.github.stars_delta})`
        : "";
    meta.push(`★ ${entry.github.stars.toLocaleString("en-US")}${delta}`);
  }
  if (entry.github?.language) meta.push(entry.github.language);
  const lic = entryLicense(entry);
  if (lic) meta.push(lic);
  if (entry.license_note) meta.push(`NOT OSI OPEN SOURCE: ${entry.license_note}`);
  if (entry.profile?.licensing?.sso_paywalled) meta.push("SSO PAYWALLED");
  if (entry.profile?.licensing?.copyleft_scope === "mixed-monorepo") meta.push("MIXED LICENSE MONOREPO");
  if (entry.github?.archived) meta.push("ARCHIVED");
  parts.push(`  ${meta.join(" · ")}`);
  parts.push(`  ${entry.description}`);

  if (entry.tags.length > 0) {
    parts.push(`  Tags: ${entry.tags.join(", ")}`);
  }

  const links: string[] = [];
  if (entry.github_url) links.push(`GitHub: ${entry.github_url}`);
  if (entry.website) links.push(`Website: ${entry.website}`);
  if (links.length > 0) {
    parts.push(`  ${links.join(" | ")}`);
  }

  return parts.join("\n");
}

function formatEntryDetail(entry: CatalogEntry): string {
  const lines: string[] = [
    `# ${entry.name}`,
    "",
    entry.description,
    "",
    `- **ID:** \`${entry.id}\``,
    `- **Category:** ${entry.category}`,
  ];

  if (entry.tags.length > 0) {
    lines.push(`- **Tags:** ${entry.tags.join(", ")}`);
  }
  if (entry.github_url) {
    lines.push(`- **GitHub:** ${entry.github_url}`);
  }
  if (entry.website) {
    lines.push(`- **Website:** ${entry.website}`);
  }

  if (entry.github) {
    const g = entry.github;
    lines.push("");
    lines.push("## GitHub Metadata");
    if (g.stars !== null) {
      const deltaStr =
        g.stars_delta !== null && g.stars_delta !== 0
          ? ` (${g.stars_delta > 0 ? "+" : ""}${g.stars_delta} since previous snapshot)`
          : "";
      lines.push(`- **Stars:** ${g.stars.toLocaleString("en-US")}${deltaStr}`);
    }
    if (g.forks !== null) {
      lines.push(`- **Forks:** ${g.forks.toLocaleString("en-US")}`);
    }
    if (g.open_issues !== null) {
      lines.push(`- **Open Issues:** ${g.open_issues.toLocaleString("en-US")}`);
    }
    if (g.language) lines.push(`- **Language:** ${g.language}`);
    const lic = entryLicense(entry);
    if (lic) lines.push(`- **License:** ${lic}${entry.license_url ? ` (${entry.license_url})` : ""}`);
    if (entry.license_note) lines.push(`- **Licence warning:** ${entry.license_note}`);
    if (g.pushed_at) lines.push(`- **Last Push:** ${g.pushed_at}`);
    if (g.default_branch) lines.push(`- **Default Branch:** ${g.default_branch}`);
    lines.push(`- **Archived:** ${g.archived ? "Yes" : "No"}`);
    if (g.topics.length > 0) {
      lines.push(`- **Topics:** ${g.topics.join(", ")}`);
    }
  }

  if (entry.profile) {
    const p = entry.profile;
    lines.push("");
    lines.push("## Structured Profile");
    if (p.system?.form_factor?.length) {
      lines.push(`- **Form Factor:** ${p.system.form_factor.join(", ")}`);
    }
    if (p.system?.deployment?.length) {
      lines.push(`- **Deployment:** ${p.system.deployment.join(", ")}`);
    }
    if (p.system?.interfaces?.length) {
      lines.push(`- **Interfaces:** ${p.system.interfaces.join(", ")}`);
    }
    if (p.system?.extends?.length) {
      const hosts = p.system.extends.map((h) => (h.versions ? `${h.host} (${h.versions})` : h.host));
      lines.push(`- **Extends:** ${hosts.join(", ")}`);
    }
    if (p.system?.architecture_notes) {
      lines.push(`- **Architecture:** ${p.system.architecture_notes}`);
    }
    if (p.system?.footprint_tier) {
      lines.push(`- **Footprint Tier:** ${p.system.footprint_tier}`);
    }
    if (p.system?.mcp_native !== undefined && p.system?.mcp_native !== null) {
      lines.push(`- **Native MCP:** ${p.system.mcp_native ? "Yes" : "No"}`);
    }
    if (p.licensing?.sso_paywalled !== undefined && p.licensing?.sso_paywalled !== null) {
      lines.push(`- **SSO Paywalled:** ${p.licensing.sso_paywalled ? "Yes (Enterprise tier)" : "No (Free)"}`);
    }
    if (p.licensing?.copyleft_scope) {
      lines.push(`- **Copyleft Scope:** ${p.licensing.copyleft_scope}`);
    }
    if (p.io?.data_exit?.length) {
      lines.push(`- **Data Exit:** ${p.io.data_exit.join(", ")}`);
    }
    if (p.requirements?.os?.length) {
      lines.push(`- **OS:** ${p.requirements.os.join(", ")}`);
    }
    if (p.requirements?.runtimes?.length) {
      lines.push(`- **Runtimes:** ${p.requirements.runtimes.join(", ")}`);
    }
    if (p.features?.capabilities?.length) {
      lines.push(`- **Capabilities:** ${p.features.capabilities.join(", ")}`);
    }
    if (p.io?.reads?.length) {
      lines.push(`- **Reads Formats:** ${p.io.reads.join(", ")}`);
    }
    if (p.io?.writes?.length) {
      lines.push(`- **Writes Formats:** ${p.io.writes.join(", ")}`);
    }
    if (p.io?.validates?.length) {
      lines.push(`- **Validates Formats:** ${p.io.validates.join(", ")}`);
    }
    if (p.domain?.aeco?.disciplines?.length) {
      lines.push(`- **Disciplines:** ${p.domain.aeco.disciplines.join(", ")}`);
    }
    if (p.domain?.aeco?.lifecycle_stages?.length) {
      lines.push(`- **Lifecycle Stages:** ${p.domain.aeco.lifecycle_stages.join(", ")}`);
    }
    if (p.domain?.aeco?.bim_dimensions?.length) {
      lines.push(`- **BIM Dimensions:** ${p.domain.aeco.bim_dimensions.join(", ")}`);
    }
  }

  return lines.join("\n");
}


function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

function sampleTerms(f: SampleFile): string {
  if (f.licence.startsWith("LicenseRef-")) {
    return `${f.licence}: free to use and modify with the credit line (custom terms, see ${f.url_landing}); download from the origin rather than redistributing copies`;
  }
  return f.derivatives_ok
    ? `${f.licence}: may be modified and redistributed with the credit line`
    : `${f.licence}: USE UNMODIFIED ONLY; do not commit or publish edited copies`;
}

function formatSampleSummary(f: SampleFile): string {
  const meta = [
    `${f.format.toUpperCase()}${f.schema ? ` ${f.schema}` : ""}`,
    f.discipline,
    formatBytes(f.bytes),
    sampleTerms(f),
  ];
  if (f.expected_result) meta.push(`expected validation result: ${f.expected_result}`);
  return [
    `- **${f.name}** (\`${f.id}\`)`,
    `  ${meta.join(" · ")}`,
    `  Download: ${f.url_pinned}`,
    `  SHA-256: ${f.sha256}`,
    `  Credit: ${f.attribution}`,
  ].join("\n");
}

function shellQuote(value: string): string {
  return `'${value.replace(/'/g, `'\\''`)}'`;
}

function formatSampleDetail(f: SampleFile): string {
  const filename = f.path.split("/").pop() ?? `${f.id}.${f.format}`;
  const lines = [
    `# ${f.name}`,
    "",
    `- **ID:** \`${f.id}\``,
    `- **Format:** ${f.format.toUpperCase()}${f.schema ? ` (${f.schema})` : ""}`,
    `- **Discipline:** ${f.discipline}`,
    `- **Size:** ${formatBytes(f.bytes)} (${f.bytes} bytes)`,
    `- **Licence:** ${sampleTerms(f)}`,
    `- **Commercial use:** ${f.commercial_ok ? "allowed" : "not allowed"}`,
  ];
  if (f.expected_result) lines.push(`- **Expected validation result:** ${f.expected_result}`);
  lines.push(
    `- **Origin:** ${f.url_landing}`,
    `- **Pinned to:** ${f.repository} @ ${f.commit}`,
    `- **Download:** ${f.url_pinned}`,
    `- **SHA-256:** ${f.sha256}`,
    `- **Last verified:** ${f.verified_at}`,
    "",
    "## Credit line (put it in your README, test fixtures or docs)",
    "",
    f.attribution,
  );
  if (f.note) lines.push("", `Note: ${f.note}`);
  lines.push(
    "",
    "## Download and verify (shell)",
    "",
    "```sh",
    `curl -L -o ${shellQuote(filename)} ${shellQuote(f.url_pinned)}`,
    `echo ${shellQuote(`${f.sha256}  ${filename}`)} | shasum -a 256 -c -`,
    "```",
    "",
    "## Download and verify (Python)",
    "",
    "```python",
    "import hashlib, urllib.request",
    "",
    `url = ${JSON.stringify(f.url_pinned)}`,
    "data = urllib.request.urlopen(url).read()",
    `assert hashlib.sha256(data).hexdigest() == ${JSON.stringify(f.sha256)}, "checksum mismatch"`,
    `open(${JSON.stringify(filename)}, "wb").write(data)`,
    "```",
  );
  if (!f.derivatives_ok) {
    lines.push(
      "",
      "This file is licensed CC BY-ND: download and run it as-is, but never commit or publish a modified copy. Use a tier A sample (find_sample_files with editable: true) when the task needs an edited file."
    );
  }
  return lines.join("\n");
}

export interface QueryUsageEvent {
  tool: "search_tools" | "check_before_building";
  query: string;
  resultCount: number;
}

export interface ServerOptions {
  onQuery?: (event: QueryUsageEvent) => void;
}

export function createAwesomeAecoServer(
  client: CatalogClient = new CatalogClient(),
  options: ServerOptions = {}
): McpServer {
  const server = new McpServer(
    {
    name: SERVER_NAME,
    version: SERVER_VERSION,
    title: "Awesome AECO",
    websiteUrl: "https://awesome-aeco.org/ai/",
    icons: [
      {
        src: "https://awesome-aeco.org/brand/icon.svg",
        mimeType: "image/svg+xml",
        sizes: ["any"],
      },
      {
        src: "https://awesome-aeco.org/brand/icon.png",
        mimeType: "image/png",
        sizes: ["512x512"],
      },
    ],
    },
    { instructions: SERVER_INSTRUCTIONS }
  );

  server.registerTool(
    "search_tools",
    {
      title: "Search AECO Tools",
      description:
        "Call this BEFORE implementing any BIM/IFC, CAD/DWG/DXF, Revit, Rhino, EnergyPlus, BACnet/Modbus/OPC UA, GIS, or AEC utility from scratch to check if a maintained open-source library already exists. Search and filter curated open-source AECO (Architecture, Engineering, Construction & Operations) tools from Awesome AECO by keyword, category, domain/standard tag (e.g. IFC, IDS, BCF, CityGML, MCP, Revit, Energy), programming language, or license. Returns ranked summaries and pages with offset; use this to browse or filter the catalog. If you are deciding whether to build something new, use check_before_building instead, which returns a grouped reuse-or-build decision. Use get_tool for the full record of one entry.",
      inputSchema: z.object({
              query: z
                .string()
                .optional()
                .describe(
                  "Free-text search across tool name, description, tags, and GitHub topics (e.g. 'ifc geometry python' or 'energy simulation')."
                ),
              category: z
                .string()
                .optional()
                .describe(
                  "Filter by category name or substring (e.g. 'BIM', 'Simulation', 'AI', 'GIS'). Call list_categories to see all categories."
                ),
              tag: z
                .string()
                .optional()
                .describe(
                  "Filter by standard or domain tag (e.g. 'IFC', 'MCP', 'BIM', 'Revit', 'Energy', 'CityGML', 'IDS', 'BCF'). Call list_tags to see all tags."
                ),
              language: z
                .string()
                .optional()
                .describe(
                  "Filter by primary GitHub language (exact, case-insensitive, e.g. 'Python', 'TypeScript', 'C++', 'C#', 'Rust')."
                ),
              license: z
                .string()
                .optional()
                .describe(
                  "Filter by SPDX license substring (case-insensitive, e.g. 'MIT', 'Apache-2.0', 'LGPL', 'GPL')."
                ),
              form_factor: z
                .string()
                .optional()
                .describe(
                  "Filter profiled tools by form factor (e.g. 'library', 'plugin', 'cli', 'desktop-app', 'web-app', 'mcp-server')."
                ),
              capability: z
                .string()
                .optional()
                .describe(
                  "Filter profiled tools by capability ID (e.g. 'geometry-kernel', 'ids-validation', 'energy-simulation', 'scripting-environment')."
                ),
              reads_format: z
                .string()
                .optional()
                .describe(
                  "Filter profiled tools by input format (exact or prefix, e.g. 'IFC', 'IFC4.3', 'RVT', 'DWG', 'CityGML')."
                ),
              writes_format: z
                .string()
                .optional()
                .describe(
                  "Filter profiled tools by output format (exact or prefix, e.g. 'IFC4', 'glTF', 'DXF', 'OBJ')."
                ),
              os: z
                .string()
                .optional()
                .describe(
                  "Filter profiled tools by supported OS (e.g. 'windows', 'macos', 'linux', 'web')."
                ),
              extends_host: z
                .string()
                .optional()
                .describe(
                  "Filter profiled plugins/add-ins by host application substring (e.g. 'Revit', 'Rhino', 'Blender', 'QGIS')."
                ),
              discipline: z
                .string()
                .optional()
                .describe(
                  "Filter profiled tools by AECO discipline (e.g. 'architecture', 'structural', 'mep', 'sustainability-energy', 'cross-discipline')."
                ),
              lifecycle_stage: z
                .string()
                .optional()
                .describe(
                  "Filter profiled tools by lifecycle stage (e.g. 'concept-design', 'detailed-design', 'construction', 'operations')."
                ),
              exclude_archived: z
                .boolean()
                .optional()
                .default(true)
                .describe("Exclude archived GitHub repositories (default: true)."),
              exclude_sso_tax: z
                .boolean()
                .optional()
                .default(false)
                .describe("Exclude tools known to paywall OIDC/SAML/SCIM SSO behind paid tiers."),
              has_mcp: z
                .boolean()
                .optional()
                .default(false)
                .describe("Only return tools with native or documented MCP server support."),
              max_footprint: z
                .enum(["lightweight", "moderate"])
                .optional()
                .describe("Filter out heavy multi-container deployments (e.g. 'lightweight' or 'moderate')."),
              sort: z
                .enum(["relevance", "stars", "recent", "name"])
                .optional()
                .describe(
                  "Sort order: 'relevance' (default when query is provided), 'stars' (default otherwise), 'recent' (by last push), or 'name'."
                ),
              limit: z
                .number()
                .int()
                .min(1)
                .max(50)
                .optional()
                .default(20)
                .describe("Maximum number of tools to return (1–50, default: 20)."),
              offset: z
                .number()
                .int()
                .min(0)
                .optional()
                .default(0)
                .describe(
                  "Number of matching tools to skip, for paging through results (default: 0). To read the next page, pass the previous offset plus limit; stop when the next offset reaches total_matches."
                ),
            }),
      annotations: {
        ...READ_ONLY_ANNOTATIONS,
        title: "Search AECO Tools",
      },
    },
    async (args) => {
      const catalog = await client.getCatalog();
      const result = searchTools(catalog, args);
      const q = [args.query, args.category, args.tag, args.language]
        .filter(Boolean)
        .join(" ");
      if (q) {
        options.onQuery?.({
          tool: "search_tools",
          query: q,
          resultCount: result.total_matches,
        });
      }

      if (result.results.length === 0 && result.total_matches > 0) {
        return {
          content: [
            {
              type: "text",
              text: `No more results: offset ${result.offset} is past the ${result.total_matches} matching tools. Use a smaller offset.`,
            },
          ],
        };
      }

      if (result.results.length === 0) {
        return {
          content: [
            {
              type: "text",
              text: "No matching AECO tools found. Try broadening your query or calling `list_categories` / `list_tags` to inspect available filters.",
            },
          ],
        };
      }

      const first = result.offset + 1;
      const last = result.offset + result.returned;
      const more =
        last < result.total_matches
          ? ` More results are available: call again with offset=${last}.`
          : "";
      const header = `Found ${result.total_matches} matching tools (showing ${first}-${last}, catalog updated ${result.generated_at}).${more}\n`;
      const body = result.results.map(formatEntrySummary).join("\n\n");

      return {
        content: [{ type: "text", text: `${header}\n${body}` }],
      };
    }
  );

  server.registerTool(
    "get_tool",
    {
      title: "Get AECO Tool Details",
      description:
        "Get full details and GitHub metadata for a specific tool in Awesome AECO by its id, name, or GitHub owner/repo.",
      inputSchema: z.object({
              identifier: z
                .string()
                .min(1)
                .describe(
                  "Tool id (e.g. 'ifcopenshell'), name (e.g. 'IfcOpenShell'), or GitHub repo (e.g. 'IfcOpenShell/IfcOpenShell')."
                ),
            }),
      annotations: {
        ...READ_ONLY_ANNOTATIONS,
        title: "Get AECO Tool Details",
      },
    },
    async ({ identifier }) => {
      const catalog = await client.getCatalog();
      const entry = getTool(catalog, identifier);

      if (!entry) {
        return {
          content: [
            {
              type: "text",
              text: `No tool found matching "${identifier}". Try \`search_tools\` with a broader keyword.`,
            },
          ],
        };
      }

      return {
        content: [{ type: "text", text: formatEntryDetail(entry) }],
      };
    }
  );

  server.registerTool(
    "list_categories",
    {
      title: "List AECO Categories",
      description:
        "List all categories in Awesome AECO along with entry counts and top domain tags.",
      inputSchema: z.object({}),
      annotations: {
        ...READ_ONLY_ANNOTATIONS,
        title: "List AECO Categories",
      },
    },
    async () => {
      const catalog = await client.getCatalog();
      const categories = listCategories(catalog);

      const lines = [
        `Awesome AECO contains **${catalog.stats.total_entries} tools** across **${categories.length} categories** (updated ${catalog.generated_at}):`,
        "",
        ...categories.map((c) => {
          const tagNote =
            c.top_tags.length > 0 ? ` — top tags: ${c.top_tags.join(", ")}` : "";
          return `- **${c.name}** (${c.count})${tagNote}`;
        }),
      ];

      return {
        content: [{ type: "text", text: lines.join("\n") }],
      };
    }
  );

  server.registerTool(
    "list_tags",
    {
      title: "List AECO Tags & Licenses",
      description:
        "List available domain/standard tags, programming languages, and SPDX licenses in Awesome AECO with entry counts.",
      inputSchema: z.object({}),
      annotations: {
        ...READ_ONLY_ANNOTATIONS,
        title: "List AECO Tags & Licenses",
      },
    },
    async () => {
      const catalog = await client.getCatalog();
      const { tags, languages, licenses } = listTags(catalog);

      const formatList = (items: Array<{ tag: string; count: number }>) =>
        items.map((i) => `${i.tag} (${i.count})`).join(", ");

      const text = [
        `## Domain & Standard Tags (${tags.length})`,
        formatList(tags),
        "",
        `## Languages (${languages.length})`,
        formatList(languages),
        "",
        `## Licenses (${licenses.length})`,
        formatList(licenses),
      ].join("\n");

      return {
        content: [{ type: "text", text }],
      };
    }
  );

  server.registerTool(
    "get_movers",
    {
      title: "Get Awesome AECO Movers",
      description:
        "Get the trending view of Awesome AECO: fastest-growing repositories (by weekly star delta), newly added tools, and recently active repositories. Use this to see what is changing; use search_tools to filter the whole catalog.",
      inputSchema: z.object({
              limit: z
                .number()
                .int()
                .min(1)
                .max(30)
                .optional()
                .default(10)
                .describe("Maximum number of entries per section (1–30, default: 10)."),
              category: z
                .string()
                .optional()
                .describe("Optional category substring filter (e.g. 'BIM', 'AI')."),
            }),
      annotations: {
        ...READ_ONLY_ANNOTATIONS,
        title: "Get Awesome AECO Movers",
      },
    },
    async (args) => {
      const catalog = await client.getCatalog();
      const movers = getMovers(catalog, args);

      const sections: string[] = [
        `# Awesome AECO Movers (snapshot: ${movers.generated_at})`,
        "",
      ];

      if (movers.fastest_growing.length > 0) {
        sections.push("## Fastest Growing (Weekly Star Delta)");
        sections.push(movers.fastest_growing.map(formatEntrySummary).join("\n\n"));
        sections.push("");
      } else if (!movers.has_star_deltas) {
        sections.push(
          "_Note: Weekly star deltas are not yet populated on this baseline catalog snapshot; showing recently updated repositories below._"
        );
        sections.push("");
      }

      if (movers.new_entries.length > 0) {
        sections.push("## Newly Added Tools");
        sections.push(movers.new_entries.map(formatEntrySummary).join("\n\n"));
        sections.push("");
      }

      if (movers.recently_updated.length > 0) {
        sections.push("## Recently Updated Repositories");
        sections.push(movers.recently_updated.map(formatEntrySummary).join("\n\n"));
        sections.push("");
      }

      sections.push(`Archived repositories in scope: ${movers.archived_count}`);

      return {
        content: [{ type: "text", text: sections.join("\n") }],
      };
    }
  );

  server.registerTool(
    "check_before_building",
    {
      title: "Check Before Building",
      description:
        "Call this BEFORE writing a new AECO tool, parser, viewer, plugin, BMS bridge, simulation wrapper, or MCP server from scratch. Checks Awesome AECO for maintained open-source libraries matching your goal, grouped into direct matches, adjacent options in other languages/licenses, and archived repos to avoid. Use this when you have a build goal in mind; use search_tools to browse or filter the catalog without a goal.",
      inputSchema: z.object({
              goal: z
                .string()
                .min(2)
                .describe(
                  "What you plan to build (e.g. 'parse IFC files in Python', 'browser DWG viewer', 'BACnet HVAC bridge')."
                ),
              language: z
                .string()
                .optional()
                .describe(
                  "Preferred programming language (e.g. 'Python', 'TypeScript', 'Rust', 'C#', 'C++')."
                ),
              license_preference: z
                .string()
                .optional()
                .describe(
                  "Preferred SPDX license substring (e.g. 'MIT', 'Apache-2.0', 'LGPL')."
                ),
              limit: z
                .number()
                .int()
                .min(1)
                .max(20)
                .optional()
                .default(8)
                .describe("Maximum matches per group (1–20, default: 8)."),
            }),
      annotations: {
        ...READ_ONLY_ANNOTATIONS,
        title: "Check Before Building",
      },
    },
    async (args) => {
      const catalog = await client.getCatalog();
      const result = checkBeforeBuilding(catalog, args);
      options.onQuery?.({
        tool: "check_before_building",
        query: result.goal,
        resultCount:
          result.exact_matches.length + result.adjacent_matches.length,
      });

      const sections: string[] = [
        `# Check Before Building: "${result.goal}"`,
        `Catalog updated: ${result.generated_at}`,
        "",
      ];

      if (result.exact_matches.length > 0) {
        sections.push("## Maintained Matches");
        sections.push(
          result.exact_matches.map(formatEntrySummary).join("\n\n")
        );
        sections.push("");
      }

      if (result.adjacent_matches.length > 0) {
        sections.push(
          "## Adjacent / Other Language or License Matches"
        );
        sections.push(
          result.adjacent_matches.map(formatEntrySummary).join("\n\n")
        );
        sections.push("");
      }

      if (result.archived_matches.length > 0) {
        sections.push(
          "## Archived Repositories (Avoid Building On)"
        );
        sections.push(
          result.archived_matches.map(formatEntrySummary).join("\n\n")
        );
        sections.push("");
      }

      if (
        result.exact_matches.length === 0 &&
        result.adjacent_matches.length === 0
      ) {
        sections.push(
          "No existing maintained library found in Awesome AECO for this goal."
        );
        sections.push("");
      }

      if (result.exact_matches.length === 0) {
        sections.push(formatTemplateScaffoldHint(result.goal));
        sections.push("");
        const gapParams = new URLSearchParams({
          template: "wanted-tool.yml",
          title: `[Wanted] ${result.goal}`,
          goal: result.goal,
        });
        if (args.language) gapParams.set("language", args.language);
        sections.push(
          `Log this gap for the community: https://github.com/awesome-aeco/Awesome-AECO/issues/new?${gapParams.toString()}`
        );
        sections.push("");
      }

      sections.push(
        "If you build and publish a new open-source AECO tool to fill a gap, update `.aeco-tool.json` and call `draft_submission` to generate a 1-click Awesome AECO submission link so others can reuse it."
      );

      return {
        content: [{ type: "text", text: sections.join("\n") }],
      };
    }
  );

  server.registerTool(
    "resolve_stack",
    {
      title: "Resolve AECO Stack & Starter Template",
      description:
        "Given an AECO engineering task and optional file formats (e.g. IFC, IDS, BCF, XER, GeoJSON), return matching maintained libraries and MCP servers from Awesome AECO, a pinned .mcp.json client snippet, the awesome-aeco-template scaffold command with tailored Python extras, and matching checksum-verified sample files.",
      inputSchema: z.object({
        task: z
          .string()
          .min(1)
          .describe(
            "Engineering task or workflow to build (e.g. 'Validate IFC4 handover doors with IDS and expose a local MCP server')."
          ),
        formats: z
          .array(z.string().min(1))
          .optional()
          .describe("Optional file formats involved (e.g. ['IFC4', 'IDS', 'XER', 'BCF'])."),
        language: z
          .string()
          .optional()
          .describe("Optional preferred programming language (default: Python)."),
      }),
      annotations: {
        ...READ_ONLY_ANNOTATIONS,
        title: "Resolve AECO Stack & Starter Template",
      },
    },
    async (args) => {
      const catalog = await client.getCatalog();
      const formatList = args.formats ?? [];
      const combinedText = [args.task, ...formatList].join(" ");
      const preferredLang = args.language ?? "Python";

      const matches = searchTools(catalog, {
        query: args.task,
        language: args.language,
        exclude_archived: true,
        limit: 6,
      });

      const mcpMatches = searchTools(catalog, {
        query: args.task,
        tag: "MCP",
        exclude_archived: true,
        limit: 4,
      });

      let sampleMatches: SampleFile[] = [];
      try {
        const manifest = await client.getSamples();
        const inferredFormat = formatList[0] ?? (
          /\b(ids)\b/i.test(combinedText) ? "ids" :
          /\b(bcf)\b/i.test(combinedText) ? "bcf" :
          /\b(xer|p6|primavera)\b/i.test(combinedText) ? "xer" :
          /\b(ifc|openbim|bim)\b/i.test(combinedText) ? "ifc" :
          undefined
        );
        sampleMatches = findSampleFiles(manifest, {
          format: inferredFormat,
          limit: 4,
        }).results;
      } catch {
        sampleMatches = [];
      }

      const sections: string[] = [
        `# Resolved AECO Stack: "${args.task}"`,
        `Preferred language: ${preferredLang}${formatList.length ? ` · Formats: ${formatList.join(", ")}` : ""}`,
        "",
      ];

      sections.push("## 1. Maintained Libraries & Tools");
      if (matches.results.length > 0) {
        sections.push(matches.results.map(formatEntrySummary).join("\n\n"));
      } else {
        sections.push("No direct catalog match found — use the starter template below and call `draft_submission` once published.");
      }
      sections.push("");

      if (mcpMatches.results.length > 0) {
        sections.push("## 2. Related AECO MCP Servers");
        sections.push(mcpMatches.results.map(formatEntrySummary).join("\n\n"));
        sections.push("");
      }

      sections.push(formatTemplateScaffoldHint(combinedText));
      sections.push("");

      sections.push("## 3. Pinned `.mcp.json` Discovery Config");
      sections.push("```json");
      sections.push(
        JSON.stringify(
          {
            mcpServers: {
              "awesome-aeco": {
                url: "https://mcp.awesome-aeco.org/mcp",
              },
            },
          },
          null,
          2
        )
      );
      sections.push("```");
      sections.push("");

      if (sampleMatches.length > 0) {
        sections.push("## 4. Checksum-Verified Sample Files (`samples.json`)");
        for (const s of sampleMatches) {
          sections.push(
            `- \`${s.id}\` (${s.format}${s.schema ? ` / ${s.schema}` : ""}, ${s.licence}) — call \`get_sample_file\` with \`id="${s.id}"\` for pinned URL & SHA-256.`
          );
        }
        sections.push("");
      }

      sections.push(
        "When ready to publish a new public AECO tool, update `.aeco-tool.json` and call `draft_submission` to open a 1-click Awesome AECO listing."
      );

      return {
        content: [{ type: "text", text: sections.join("\n") }],
      };
    }
  );

  server.registerTool(
    "draft_submission",
    {
      title: "Draft Awesome AECO Submission",
      description:
        "Check Awesome AECO for duplicates and generate a ready-to-click pre-filled GitHub Issue Form URL (which auto-opens a PR) plus the formatted 3-line Markdown entry for listing a new AECO tool.",
      inputSchema: z.object({
              name: z
                .string()
                .min(1)
                .describe("Project name using the project's own capitalization."),
              github_url: z
                .string()
                .optional()
                .describe(
                  "Canonical GitHub repository URL (e.g. 'https://github.com/owner/repo')."
                ),
              website_url: z
                .string()
                .optional()
                .describe("Project website URL (e.g. 'https://example.com/')."),
              category: z
                .string()
                .min(1)
                .describe(
                  "Exact Awesome AECO category name (call list_categories to see all valid sections)."
                ),
              description: z
                .string()
                .min(10)
                .describe(
                  "One or two factual sentences describing what it does and why it is useful for AECO (no marketing superlatives)."
                ),
              is_author: z
                .boolean()
                .optional()
                .default(true)
                .describe(
                  "Whether the submitter is the author or a maintainer of the project (default: true)."
                ),
            }),
      annotations: {
        ...READ_ONLY_ANNOTATIONS,
        title: "Draft Awesome AECO Submission",
      },
    },
    async (args) => {
      const catalog = await client.getCatalog();
      const draft = draftSubmission(catalog, args);

      if (draft.duplicate) {
        return {
          content: [
            {
              type: "text",
              text: [
                `This resource appears to already be listed in Awesome AECO as **${draft.duplicate.name}** (${draft.duplicate.category}):`,
                "",
                formatEntrySummary(draft.duplicate),
              ].join("\n"),
            },
          ],
        };
      }

      const lines: string[] = [
        `# Submission Draft for ${args.name}`,
        "",
        "## 1-Click GitHub Issue Form (auto-validates and opens a PR)",
        draft.issue_form_url,
        "",
        "## Markdown Entry (for a direct PR to `readme.md`)",
        "```markdown",
        draft.markdown_entry,
        "```",
      ];

      if (draft.warnings.length > 0) {
        lines.push("", "## Warnings");
        for (const warning of draft.warnings) {
          lines.push(`- ${warning}`);
        }
      }

      lines.push(
        "",
        "Once merged, the tool is automatically indexed in awesome-aeco.org/awesome/, catalog.json, llms.txt, and awesome-aeco-mcp."
      );

      return {
        content: [{ type: "text", text: lines.join("\n") }],
      };
    }
  );

  server.registerPrompt(
    "find-or-build-aeco-tool",
    {
      title: "Check Awesome AECO Before Building",
      description:
        "Search Awesome AECO for existing maintained open-source tools before implementing an AECO utility from scratch, and prepare a submission if you build something new.",
      argsSchema: z.object({
              goal: z
                .string()
                .describe(
                  "What you want to build or solve (e.g. 'parse IFC geometry', 'Revit MCP server', 'BACnet HVAC monitor')."
                ),
              language: z
                .string()
                .optional()
                .describe("Optional preferred programming language."),
            }),
    },
    ({ goal, language }) => {
      const langClause = language ? ` in ${language}` : "";
      return {
        messages: [
          {
            role: "user",
            content: {
              type: "text",
              text:
                `Before implementing "${goal}"${langClause} from scratch, call the \`check_before_building\` tool on awesome-aeco-mcp ` +
                `with goal="${goal}"${language ? ` and language="${language}"` : ""}. ` +
                "Compare any maintained open-source matches by language, license, and recent activity, flag any archived tools to avoid, " +
                "and recommend whether to reuse/extend an existing library or build something new. " +
                "If building something new in Python, recommend scaffolding from https://github.com/awesome-aeco/awesome-aeco-template (calling `resolve_stack` and `find_sample_files` for extras and test fixtures), " +
                "and remind me to update `.aeco-tool.json` and call `draft_submission` so it gets listed in Awesome AECO.",
            },
          },
        ],
      };
    }
  );

  server.registerPrompt(
    "add-after-you-build",
    {
      title: "List Newly Built AECO Tool",
      description:
        "Inspect a newly built AECO repository, check Awesome AECO for duplicates, and call draft_submission to generate a 1-click Issue Form URL or pull request.",
      argsSchema: z.object({
              project_name: z
                .string()
                .optional()
                .describe("Optional name of the project you built."),
            }),
    },
    ({ project_name }) => {
      const target = project_name ? `"${project_name}"` : "this AECO project";
      return {
        messages: [
          {
            role: "user",
            content: {
              type: "text",
              text:
                `Help me list ${target} in Awesome AECO. ` +
                "Read the `awesome-aeco://skills/add-after-you-build` resource if available, inspect the local repository (README, manifest, git remote URL, license), " +
                "call `list_categories` to pick the best existing category, and call `draft_submission` to check for duplicates and generate both the 1-click pre-filled GitHub Issue Form URL and the 3-line Markdown entry.",
            },
          },
        ],
      };
    }
  );

  server.registerTool(
    "find_sample_files",
    {
      title: "Find AECO Sample Files",
      description:
        "Find licence-checked sample IFC, IDS and BCF files for testing, tutorials or demos instead of downloading random models from GitHub. Each result has a download URL pinned to a commit, a SHA-256 checksum, the licence terms (whether edits are allowed) and the exact credit line. Filter by format, schema version (IFC2X3, IFC4, IFC4X3), discipline, size, editability, or expected validation result (pass/fail test cases).",
      inputSchema: z.object({
              query: z
                .string()
                .optional()
                .describe("Free-text words matched against name, path and credit (e.g. 'duplex', 'bridge', 'wooden windows')."),
              format: z
                .string()
                .optional()
                .describe("File format: 'ifc', 'ids' or 'bcf'."),
              schema: z
                .string()
                .optional()
                .describe("Schema version prefix, e.g. 'IFC2X3', 'IFC4', 'IFC4X3', 'IDS 1.0', 'BCF 3.0'."),
              discipline: z
                .string()
                .optional()
                .describe("One of 'arch', 'struct', 'mep', 'infra', 'test'."),
              max_bytes: z
                .number()
                .int()
                .min(1)
                .optional()
                .describe("Only files up to this size in bytes (e.g. 500000 for small CI fixtures)."),
              editable: z
                .boolean()
                .optional()
                .describe("true: only files you may modify (CC BY, MIT). false: only no-derivatives test files. Omit for both."),
              expected_result: z
                .enum(["pass", "fail"])
                .optional()
                .describe("Only validation test files expected to pass or fail."),
              limit: z
                .number()
                .int()
                .min(1)
                .max(30)
                .optional()
                .default(10)
                .describe("Maximum number of files to return (1–30, default: 10). Smallest files first."),
            }),
      annotations: {
        ...READ_ONLY_ANNOTATIONS,
        title: "Find AECO Sample Files",
      },
    },
    async (args) => {
      const manifest = await client.getSamples();
      const result = findSampleFiles(manifest, args);

      if (result.results.length === 0) {
        return {
          content: [
            {
              type: "text",
              text:
                "No sample file matches these filters. Try fewer filters, or see https://awesome-aeco.org/samples/ for the full list. " +
                "If an openly licensed file you need is missing, suggest it at https://github.com/awesome-aeco/Awesome-AECO/issues/new?template=suggest-resource.yml with a link to its licence.",
            },
          ],
        };
      }

      const header =
        `Found ${result.total_matches} sample files (showing ${result.returned}, manifest ${result.generated}). ` +
        "Download from the pinned URL, check the SHA-256, and copy the credit line into your README or test fixtures. Call get_sample_file for ready-to-run download code.\n";
      return {
        content: [
          { type: "text", text: `${header}\n${result.results.map(formatSampleSummary).join("\n\n")}` },
        ],
      };
    }
  );

  server.registerTool(
    "get_sample_file",
    {
      title: "Get AECO Sample File",
      description:
        "Get one sample file by id (from find_sample_files): licence terms, credit line, pinned download URL, SHA-256, and shell and Python snippets that download the file and verify its checksum.",
      inputSchema: z.object({
              id: z
                .string()
                .min(1)
                .describe("Sample file id, e.g. 'kit-ac20-fzk-haus' or 'bsi-simple-scene-ifc4x3-architecture'."),
            }),
      annotations: {
        ...READ_ONLY_ANNOTATIONS,
        title: "Get AECO Sample File",
      },
    },
    async ({ id }) => {
      const manifest = await client.getSamples();
      const file = getSampleFile(manifest, id);
      if (!file) {
        return {
          content: [
            {
              type: "text",
              text: `No sample file with id "${id}". Call \`find_sample_files\` to list available ids.`,
            },
          ],
        };
      }
      return { content: [{ type: "text", text: formatSampleDetail(file) }] };
    }
  );

  server.registerTool(
    "search_papers",
    {
      title: "Search AECO Papers with Code",
      description:
        "Search research papers in Awesome AECO by keyword, task_id, venue, or sort order (trending by star velocity or recent by year).",
      inputSchema: z.object({
        query: z.string().optional().describe("Keyword to match title, summary, or paper_id."),
        task_id: z.string().optional().describe("Filter by task_id, e.g. 'ifc-model-editing' or 'floorplan-graph-layout'."),
        venue: z.string().optional().describe("Filter by venue substring, e.g. 'Automation in Construction' or 'arXiv'."),
        sort: z.enum(["trending", "recent"]).optional().default("trending"),
        limit: z.number().int().min(1).max(50).optional().default(10),
      }),
      annotations: { ...READ_ONLY_ANNOTATIONS, title: "Search AECO Papers with Code" },
    },
    async ({ query, task_id, venue, sort, limit }) => {
      const feed = await client.getPapers();
      const q = query?.toLowerCase().trim();
      const v = venue?.toLowerCase().trim();
      let items = feed.papers.filter((p) => {
        if (task_id && !p.task_ids.includes(task_id)) return false;
        if (v && !(p.venue ?? "").toLowerCase().includes(v)) return false;
        if (q) {
          const hay = `${p.paper_id} ${p.title} ${p.summary_1s} ${p.tool_ids.join(" ")}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });
      if (sort === "recent") {
        items = [...items].sort((a, b) => (b.year ?? 0) - (a.year ?? 0));
      }
      const sliced = items.slice(0, limit);
      const lines = sliced.map(
        (p) =>
          `- **${p.title}** (${p.venue ?? "Preprint"}${p.year ? `, ${p.year}` : ""}) [${p.paper_id}]\n  ${p.summary_1s}\n  DOI: ${p.doi ?? "—"} | arXiv: ${p.arxiv_id ?? "—"} | Repos: ${p.implementations.map((i) => i.repo_url).join(", ") || "—"}`
      );
      return {
        content: [
          {
            type: "text",
            text: lines.length
              ? `Found ${items.length} matching paper(s) (showing ${sliced.length}):\n\n${lines.join("\n\n")}`
              : "No matching papers found.",
          },
        ],
      };
    }
  );

  server.registerTool(
    "get_leaderboard",
    {
      title: "Get AECO Benchmark Leaderboard",
      description:
        "Return ranked evaluations for an AECO benchmark task_id, with optional schema_target and verification_tier filters.",
      inputSchema: z.object({
        task_id: z.string().optional().describe("Task id (omit to list all available tasks)."),
        schema_target: z.string().optional().describe("Filter evaluations by schema_target (e.g. 'IFC4')."),
        verification_tier: z
          .enum(["author_reported", "reproduced", "container_verified"])
          .optional(),
      }),
      annotations: { ...READ_ONLY_ANNOTATIONS, title: "Get AECO Benchmark Leaderboard" },
    },
    async ({ task_id, schema_target, verification_tier }) => {
      const feed = await client.getBenchmarks();
      if (!task_id) {
        const list = feed.tasks
          .map((t) => `- **${t.task_id}** (${t.name}): ${t.evaluations.length} eval(s), primary metric \`${t.primary_metric}\``)
          .join("\n");
        return { content: [{ type: "text", text: `Available benchmark tasks:\n\n${list}` }] };
      }
      const task = feed.tasks.find((t) => t.task_id === task_id);
      if (!task) {
        return {
          content: [{ type: "text", text: `Unknown task_id "${task_id}". Available: ${feed.tasks.map((t) => t.task_id).join(", ")}` }],
        };
      }
      const evals = task.evaluations.filter((e) => {
        if (schema_target && (e.schema_target ?? "").toLowerCase() !== schema_target.toLowerCase()) return false;
        if (verification_tier && e.verification_tier !== verification_tier) return false;
        return true;
      });
      const rows = evals.map(
        (e, i) =>
          `${i + 1}. **${e.paper_title ?? e.paper_id}** — ${e.metric_name}: ${e.metric_value ?? "—"} ${e.metric_unit ?? ""} | Schema: ${e.schema_target ?? "—"} | Tier: ${e.verification_tier} | Verified: ${e.verified_date ?? "—"}`
      );
      return {
        content: [
          {
            type: "text",
            text: `## ${task.name} (\`${task.task_id}\`)\n${task.definition}\n\n${rows.length ? rows.join("\n") : "No matching evaluations recorded yet."}`,
          },
        ],
      };
    }
  );

  server.registerTool(
    "find_datasets",
    {
      title: "Find Open AECO Datasets",
      description: "Find open-licensed AECO research datasets by modality, schema_target, or license_spdx.",
      inputSchema: z.object({
        modality: z.string().optional().describe("e.g. 'ifc', 'floorplan', 'point_cloud', 'schedule'"),
        schema_target: z.string().optional().describe("e.g. 'IFC4'"),
        license_spdx: z.string().optional().describe("e.g. 'CC-BY-4.0', 'MIT'"),
      }),
      annotations: { ...READ_ONLY_ANNOTATIONS, title: "Find Open AECO Datasets" },
    },
    async ({ modality, schema_target, license_spdx }) => {
      const feed = await client.getDatasets();
      const matches = feed.datasets.filter((d) => {
        if (modality && d.modality.toLowerCase() !== modality.toLowerCase()) return false;
        if (schema_target && !(d.schema_target ?? "").toLowerCase().includes(schema_target.toLowerCase())) return false;
        if (license_spdx && d.license_spdx.toLowerCase() !== license_spdx.toLowerCase()) return false;
        return true;
      });
      const lines = matches.map(
        (d) =>
          `- **${d.name}** (\`${d.dataset_id}\`) — ${d.license_spdx} | ${d.modality} | Schema: ${d.schema_target ?? "—"}\n  URL: ${d.repo_url}${d.doi ? ` | DOI: ${d.doi}` : ""}`
      );
      return {
        content: [
          {
            type: "text",
            text: lines.length ? lines.join("\n\n") : "No matching open-licensed datasets found.",
          },
        ],
      };
    }
  );

  server.registerTool(
    "draft_paper_submission",
    {
      title: "Draft AECO Paper with Code Submission",
      description:
        "Validate a candidate paper/repo entry and generate a ready-to-paste JSON snippet for Awesome-AECO/data/papers/papers.json.",
      inputSchema: z.object({
        paper_id: z.string().min(1),
        title: z.string().min(1),
        summary_1s: z.string().min(10).describe("Original 1-sentence factual summary (do not copy publisher abstract)."),
        doi: z.string().nullable().optional(),
        arxiv_id: z.string().nullable().optional(),
        venue: z.string().nullable().optional(),
        year: z.number().int().optional(),
        task_ids: z.array(z.string()).optional().default([]),
        tool_ids: z.array(z.string()).optional().default([]),
      }),
      annotations: { ...READ_ONLY_ANNOTATIONS, title: "Draft AECO Paper with Code Submission" },
    },
    async (input) => {
      const feed = await client.getPapers();
      const dup = feed.papers.find(
        (p) =>
          p.paper_id === input.paper_id ||
          (input.doi && p.doi === input.doi) ||
          (input.arxiv_id && p.arxiv_id === input.arxiv_id)
      );
      const warnings: string[] = [];
      if (!input.doi && !input.arxiv_id) {
        warnings.push("Provide at least one of `doi` or `arxiv_id` before opening a PR.");
      }
      if (dup) {
        warnings.push(`Potential duplicate of existing paper \`${dup.paper_id}\` (${dup.title}).`);
      }
      const snippet = {
        paper_id: input.paper_id,
        doi: input.doi ?? null,
        arxiv_id: input.arxiv_id ?? null,
        openalex_id: null,
        title: input.title,
        venue: input.venue ?? null,
        year: input.year ?? null,
        pub_date: null,
        oa_status: "unknown",
        summary_1s: input.summary_1s,
        authors: [],
        tool_ids: input.tool_ids,
        dataset_ids: [],
        task_ids: input.task_ids,
        method_ids: [],
      };
      return {
        content: [
          {
            type: "text",
            text:
              (warnings.length ? `Warnings:\n${warnings.map((w) => `- ${w}`).join("\n")}\n\n` : "") +
              `Ready for \`Awesome-AECO/data/papers/papers.json\`:\n\`\`\`json\n${JSON.stringify(snippet, null, 2)}\n\`\`\``,
          },
        ],
      };
    }
  );

  server.registerTool(
    "find_skills",
    {
      title: "Find AECO Agent Skills & Plugins",
      description:
        "Search the Awesome AECO Agent Skills & Plugin marketplace (awesome-aeco/awesome-aeco-skills) by keyword, plugin name, or privacy tier (local-only / external-query).",
      inputSchema: z.object({
        query: z.string().optional().describe("Keyword matching skill slug, description, or plugin."),
        plugin: z.string().optional().describe("Filter by plugin name (e.g., aeco-overview, aeco-construction, aeco-engineering)."),
        privacy_tier: z.enum(["local-only", "external-query"]).optional().describe("Filter by data-egress privacy tier."),
      }),
      annotations: { ...READ_ONLY_ANNOTATIONS, title: "Find AECO Agent Skills & Plugins" },
    },
    async ({ query, plugin, privacy_tier }) => {
      const manifest = await client.getSkills();
      const q = query?.trim().toLowerCase();
      const matches = manifest.skills.filter((s) => {
        if (plugin && s.plugin !== plugin) return false;
        if (privacy_tier && s.privacy_tier !== privacy_tier) return false;
        if (q) {
          const hay = `${s.slug} ${s.plugin} ${s.description} ${s.diagnostic_dag_stage ?? ""}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });
      const lines = matches.map(
        (s) =>
          `- **${s.slug}** (\`${s.plugin}\`, \`${s.privacy_tier}\`${s.has_scripts ? ", scripts" : ""}): ${s.description}\n  Install: \`${s.install_command}\``
      );
      return {
        content: [
          {
            type: "text",
            text:
              matches.length === 0
                ? "No matching skills found. Call `find_skills` without filters to list all skills."
                : `Found ${matches.length} skill(s) in \`${manifest.marketplace}\`:\n\n${lines.join("\n")}\n\nCall \`get_skill\` with a slug to fetch its full SKILL.md instructions.`,
          },
        ],
      };
    }
  );

  server.registerTool(
    "get_skill",
    {
      title: "Get AECO Agent Skill Instructions",
      description:
        "Retrieve metadata, install command, privacy tier, and the full SKILL.md instructions for one skill slug from awesome-aeco/awesome-aeco-skills.",
      inputSchema: z.object({
        slug: z.string().min(1).describe("Exact skill slug (from find_skills), e.g. validate-ifc-with-ids or dcma-14-point-audit."),
      }),
      annotations: { ...READ_ONLY_ANNOTATIONS, title: "Get AECO Agent Skill Instructions" },
    },
    async ({ slug }) => {
      const manifest = await client.getSkills();
      const skill = manifest.skills.find((s) => s.slug === slug);
      if (!skill) {
        return {
          isError: true,
          content: [
            {
              type: "text",
              text: `No skill with slug "${slug}". Call \`find_skills\` to list available skills.`,
            },
          ],
        };
      }
      const rawUrl = `https://raw.githubusercontent.com/awesome-aeco/awesome-aeco-skills/main/${skill.path}/SKILL.md`;
      const markdown = await client.getText(rawUrl);
      const header = [
        `# ${skill.slug} (\`${skill.plugin}\`)`,
        `- **Privacy tier:** \`${skill.privacy_tier}\`${skill.external_endpoints.length ? ` (endpoints: ${skill.external_endpoints.join(", ")})` : ""}`,
        `- **Install:** \`${skill.install_command}\``,
        `- **Source:** ${rawUrl}`,
        "",
      ].join("\n");
      return {
        content: [{ type: "text", text: `${header}${markdown}` }],
      };
    }
  );

  server.registerResource(
    "skills-manifest",
    "awesome-aeco://skills/manifest",
    {
      title: "Awesome AECO Skills & Plugins Manifest",
      description: "skills.json: every plugin and privacy-tiered Agent Skill in awesome-aeco/awesome-aeco-skills.",
      mimeType: "application/json",
    },
    async (uri) => {
      const manifest = await client.getSkills();
      return {
        contents: [
          { uri: uri.href, mimeType: "application/json", text: JSON.stringify(manifest, null, 2) },
        ],
      };
    }
  );

  server.registerResource(
    "samples-manifest",
    "awesome-aeco://samples/manifest",
    {
      title: "Awesome AECO Sample Files Manifest",
      description:
        "samples.json: every licence-checked sample file with pinned URL, SHA-256, schema, licence tier and credit line.",
      mimeType: "application/json",
    },
    async (uri) => {
      const manifest = await client.getSamples();
      return {
        contents: [
          { uri: uri.href, mimeType: "application/json", text: JSON.stringify(manifest, null, 2) },
        ],
      };
    }
  );

  const SKILLS = [
    {
      name: "awesome-aeco-skill",
      uri: "awesome-aeco://skills/awesome-aeco",
      title: "Awesome AECO Agent Skill (Check Before Building)",
      description:
        "Agent skill instructions for checking Awesome AECO before building AECO tools from scratch and submitting new tools.",
      rawUrl:
        "https://raw.githubusercontent.com/awesome-aeco/Awesome-AECO/main/skills/awesome-aeco/SKILL.md",
    },
    {
      name: "add-after-you-build-skill",
      uri: "awesome-aeco://skills/add-after-you-build",
      title: "Add After You Build Agent Skill",
      description:
        "Release-time agent skill instructions for inspecting a newly built AECO repository and submitting it to Awesome AECO.",
      rawUrl:
        "https://raw.githubusercontent.com/awesome-aeco/Awesome-AECO/main/skills/add-after-you-build/SKILL.md",
    },
  ] as const;

  for (const skill of SKILLS) {
    server.registerResource(
      skill.name,
      skill.uri,
      {
        title: skill.title,
        description: skill.description,
        mimeType: "text/markdown",
      },
      async (uri) => {
        const text = await client.getText(skill.rawUrl);
        return {
          contents: [
            {
              uri: uri.href,
              mimeType: "text/markdown",
              text,
            },
          ],
        };
      }
    );
  }

  return server;
}
