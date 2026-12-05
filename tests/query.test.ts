import { describe, expect, it } from "vitest";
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
} from "../src/query.js";
import type { Catalog, SampleFile, SamplesManifest } from "../src/types.js";

function sample(over: Partial<SampleFile> & Pick<SampleFile, "id" | "name" | "format">): SampleFile {
  return {
    source_entry: null,
    repository: "https://github.com/example/samples",
    commit: "0".repeat(40),
    path: `${over.id}.${over.format}`,
    url_pinned: `https://raw.githubusercontent.com/example/samples/${"0".repeat(40)}/${over.id}.${over.format}`,
    url_landing: "https://github.com/example/samples",
    schema: null,
    discipline: "arch",
    licence: "CC-BY-4.0",
    tier: "A",
    commercial_ok: true,
    derivatives_ok: true,
    attribution: "Example Ltd., CC BY 4.0.",
    expected_result: null,
    used_in: [],
    note: null,
    bytes: 1000,
    sha256: "a".repeat(64),
    verified_at: "2026-11-30",
    ...over,
  };
}

export const SAMPLE_SAMPLES: SamplesManifest = {
  version: 1,
  description: "Test manifest",
  generated: "2026-11-30",
  files: [
    sample({ id: "fzk-haus", name: "AC20-FZK-Haus", format: "ifc", schema: "IFC4", bytes: 2570803 }),
    sample({ id: "simple-ifc4x3", name: "Simple-Scene Architecture (IFC4.3)", format: "ifc", schema: "IFC4X3_ADD2", bytes: 141965 }),
    sample({ id: "duplex-mep", name: "Duplex Apartment MEP", format: "ifc", schema: "IFC2X3", discipline: "mep", bytes: 17871432 }),
    sample({
      id: "ids-pass",
      name: "IDS test case: entity pass",
      format: "ids",
      schema: "IDS 1.0",
      discipline: "test",
      licence: "CC-BY-ND-4.0",
      tier: "B",
      derivatives_ok: false,
      expected_result: "pass",
      bytes: 955,
    }),
  ],
};

export const SAMPLE_CATALOG: Catalog = {
  schema_version: 1,
  generated_at: "2026-11-25T00:36:01Z",
  source: "https://github.com/awesome-aeco/Awesome-AECO/blob/main/readme.md",
  license: "CC-BY-4.0",
  stats: {
    total_entries: 4,
    categories: 3,
    github_repos: 4,
    enriched_repos: 4,
    archived_repos: 1,
    fetch_errors: 0,
  },
  categories: [
    "BIM (Building Information Modeling)",
    "Energy & Sustainability",
    "AI & Automation for AECO",
  ],
  entries: [
    {
      id: "ifcopenshell",
      name: "IfcOpenShell",
      category: "BIM (Building Information Modeling)",
      description:
        "Open-source toolkit and geometry engine for BuildingSMART IFC files.",
      website: null,
      github_url: "https://github.com/IfcOpenShell/IfcOpenShell",
      github_repo: "IfcOpenShell/IfcOpenShell",
      tags: ["IFC", "BIM"],
      github: {
        full_name: "IfcOpenShell/IfcOpenShell",
        stars: 3000,
        forks: 1000,
        open_issues: 500,
        language: "C++",
        license: "LGPL-3.0",
        topics: ["ifc", "openbim"],
        archived: false,
        pushed_at: "2026-11-24T22:00:00Z",
        default_branch: "v0.9.0",
        homepage: null,
        error: null,
        stars_prev: 2950,
        stars_delta: 50,
      },
      is_new: false,
    },
    {
      id: "idfkit-mcp",
      name: "idfkit-mcp",
      category: "AI & Automation for AECO",
      description:
        "MCP server for EnergyPlus IDF building energy simulation models.",
      website: null,
      github_url: "https://github.com/example/idfkit-mcp",
      github_repo: "example/idfkit-mcp",
      tags: ["MCP", "Energy"],
      github: {
        full_name: "example/idfkit-mcp",
        stars: 120,
        forks: 15,
        open_issues: 4,
        language: "Python",
        license: "MIT",
        topics: ["mcp", "energyplus"],
        archived: false,
        pushed_at: "2026-11-25T10:00:00Z",
        default_branch: "main",
        homepage: null,
        error: null,
        stars_prev: null,
        stars_delta: null,
      },
      is_new: true,
    },
    {
      id: "ladybug",
      name: "Ladybug",
      category: "Energy & Sustainability",
      description:
        "Environmental analysis and daylight simulation plugin for Rhino and Grasshopper.",
      website: "https://www.ladybug.tools/",
      github_url: "https://github.com/ladybug-tools/ladybug",
      github_repo: "ladybug-tools/ladybug",
      tags: ["Energy", "Rhino", "Grasshopper"],
      github: {
        full_name: "ladybug-tools/ladybug",
        stars: 950,
        forks: 200,
        open_issues: 30,
        language: "Python",
        license: "GPL-3.0",
        topics: ["energy", "daylight"],
        archived: false,
        pushed_at: "2026-11-20T12:00:00Z",
        default_branch: "master",
        homepage: "https://www.ladybug.tools/",
        error: null,
        stars_prev: 940,
        stars_delta: 10,
      },
      is_new: false,
    },
    {
      id: "old-bim-tool",
      name: "OldBimTool",
      category: "BIM (Building Information Modeling)",
      description: "Legacy archived IFC viewer.",
      website: null,
      github_url: "https://github.com/example/old-bim-tool",
      github_repo: "example/old-bim-tool",
      tags: ["IFC"],
      github: {
        full_name: "example/old-bim-tool",
        stars: 500,
        forks: 50,
        open_issues: 0,
        language: "JavaScript",
        license: "MIT",
        topics: ["ifc"],
        archived: true,
        pushed_at: "2020-01-01T00:00:00Z",
        default_branch: "main",
        homepage: null,
        error: null,
        stars_prev: 500,
        stars_delta: 0,
      },
      is_new: false,
    },
  ],
};

describe("query helpers", () => {
  it("excludes archived repos by default and includes them when requested", () => {
    const defaultRes = searchTools(SAMPLE_CATALOG, { tag: "IFC" });
    expect(defaultRes.results.map((r) => r.id)).toEqual(["ifcopenshell"]);

    const withArchived = searchTools(SAMPLE_CATALOG, {
      tag: "IFC",
      exclude_archived: false,
    });
    expect(withArchived.results.map((r) => r.id)).toEqual([
      "ifcopenshell",
      "old-bim-tool",
    ]);
  });

  it("pages results with offset and reports the window", () => {
    const all = searchTools(SAMPLE_CATALOG, { exclude_archived: false, sort: "name" });
    expect(all.total_matches).toBeGreaterThan(1);
    expect(all.offset).toBe(0);

    const first = searchTools(SAMPLE_CATALOG, { exclude_archived: false, sort: "name", limit: 1 });
    const second = searchTools(SAMPLE_CATALOG, { exclude_archived: false, sort: "name", limit: 1, offset: 1 });
    expect(first.results).toHaveLength(1);
    expect(second.results).toHaveLength(1);
    expect(second.offset).toBe(1);
    expect(second.results[0].id).toBe(all.results[1].id);
    expect(second.results[0].id).not.toBe(first.results[0].id);
    expect(second.total_matches).toBe(all.total_matches);

    const past = searchTools(SAMPLE_CATALOG, { exclude_archived: false, offset: 999 });
    expect(past.results).toEqual([]);
    expect(past.total_matches).toBe(all.total_matches);
  });

  it("filters by language, license, category, and keyword", () => {
    const res = searchTools(SAMPLE_CATALOG, {
      query: "energy",
      language: "python",
      license: "mit",
    });
    expect(res.total_matches).toBe(1);
    expect(res.results[0].id).toBe("idfkit-mcp");
  });

  it("prefers the schema-2 resolved licence over github.license", () => {
    const entry = SAMPLE_CATALOG.entries.find((e) => e.id === "ladybug")!;
    const curated: Catalog = {
      ...SAMPLE_CATALOG,
      entries: SAMPLE_CATALOG.entries.map((e) =>
        e.id === entry.id
          ? { ...e, license: "Non-commercial (test)", license_spdx: null, license_url: null, license_note: "Not OSI." }
          : e
      ),
    };
    const taxonomy = listTags(curated);
    expect(taxonomy.licenses.find((l) => l.tag === "Non-commercial (test)")?.count).toBe(1);
    expect(searchTools(curated, { license: "non-commercial" }).results.map((r) => r.id)).toEqual(["ladybug"]);
    // An explicit null licence (schema 2, nothing known) must not fall back to github.license.
    const unknown: Catalog = {
      ...SAMPLE_CATALOG,
      entries: SAMPLE_CATALOG.entries.map((e) => (e.id === entry.id ? { ...e, license: null } : e)),
    };
    expect(searchTools(unknown, { license: entry.github!.license! }).results.map((r) => r.id)).not.toContain("ladybug");
  });

  it("resolves tools by id, name, repo, or partial match", () => {
    expect(getTool(SAMPLE_CATALOG, "ifcopenshell")?.name).toBe("IfcOpenShell");
    expect(getTool(SAMPLE_CATALOG, "IfcOpenShell/IfcOpenShell")?.id).toBe(
      "ifcopenshell"
    );
    expect(getTool(SAMPLE_CATALOG, "lady")?.id).toBe("ladybug");
    expect(getTool(SAMPLE_CATALOG, "does-not-exist")).toBeNull();
  });

  it("summarizes categories and tags", () => {
    const cats = listCategories(SAMPLE_CATALOG);
    expect(cats).toHaveLength(3);
    expect(cats[0]).toMatchObject({
      name: "BIM (Building Information Modeling)",
      count: 2,
    });

    const taxonomy = listTags(SAMPLE_CATALOG);
    expect(taxonomy.tags[0].count).toBe(2);
    expect(taxonomy.languages.find((l) => l.tag === "Python")?.count).toBe(2);
    expect(taxonomy.licenses.find((l) => l.tag === "MIT")?.count).toBe(2);
  });

  it("computes movers correctly", () => {
    const movers = getMovers(SAMPLE_CATALOG);
    expect(movers.has_star_deltas).toBe(true);
    expect(movers.fastest_growing.map((e) => e.id)).toEqual([
      "ifcopenshell",
      "ladybug",
    ]);
    expect(movers.new_entries.map((e) => e.id)).toEqual(["idfkit-mcp"]);
    expect(movers.recently_updated[0].id).toBe("idfkit-mcp");
    expect(movers.archived_count).toBe(1);
  });

  it("groups exact, adjacent, and archived matches in checkBeforeBuilding", () => {
    const res = checkBeforeBuilding(SAMPLE_CATALOG, {
      goal: "build an IFC geometry parser",
      language: "Python",
    });
    expect(res.exact_matches).toEqual([]);
    expect(res.adjacent_matches.map((e) => e.id)).toContain("ifcopenshell");
    expect(res.archived_matches.map((e) => e.id)).toEqual(["old-bim-tool"]);

    const cppRes = checkBeforeBuilding(SAMPLE_CATALOG, {
      goal: "IFC geometry",
      language: "C++",
    });
    expect(cppRes.exact_matches.map((e) => e.id)).toEqual(["ifcopenshell"]);
  });

  it("detects duplicates and builds pre-filled Issue Form URLs in draftSubmission", () => {
    const dup = draftSubmission(SAMPLE_CATALOG, {
      name: "IfcOpenShell",
      github_url: "https://github.com/IfcOpenShell/IfcOpenShell",
      category: "BIM (Building Information Modeling)",
      description: "IFC toolkit.",
    });
    expect(dup.duplicate?.id).toBe("ifcopenshell");

    const fresh = draftSubmission(SAMPLE_CATALOG, {
      name: "NewAecoTool",
      github_url: "https://github.com/acme/new-aeco-tool/",
      website_url: "https://www.newaeco.dev/",
      category: "BIM (Building Information Modeling)",
      description: "Open-source IFC checker for web apps",
      is_author: true,
    });
    expect(fresh.duplicate).toBeNull();
    expect(fresh.warnings).toEqual([]);
    expect(fresh.issue_form_url).toContain("template=suggest-resource.yml");
    expect(fresh.issue_form_url).toContain("name=NewAecoTool");
    expect(fresh.markdown_entry).toBe(
      "- **NewAecoTool**\n  Open-source IFC checker for web apps.\n  *Website: [newaeco.dev](https://www.newaeco.dev/) · GitHub: [acme/new-aeco-tool](https://github.com/acme/new-aeco-tool)*"
    );
  });
});

describe("sample file helpers", () => {
  it("filters by format, schema, discipline, size and editability", () => {
    expect(findSampleFiles(SAMPLE_SAMPLES, { format: "IFC" }).total_matches).toBe(3);
    expect(findSampleFiles(SAMPLE_SAMPLES, { schema: "ifc4.3" }).results.map((f) => f.id)).toEqual(["simple-ifc4x3"]);
    expect(findSampleFiles(SAMPLE_SAMPLES, { schema: "IFC4" }).results.map((f) => f.id)).toEqual(["fzk-haus"]);
    expect(findSampleFiles(SAMPLE_SAMPLES, { schema: "IFC4X3_ADD2" }).results.map((f) => f.id)).toEqual(["simple-ifc4x3"]);
    expect(findSampleFiles(SAMPLE_SAMPLES, { schema: "IDS 1.0" }).results.map((f) => f.id)).toEqual(["ids-pass"]);
    expect(findSampleFiles(SAMPLE_SAMPLES, { discipline: "MEP" }).results[0].id).toBe("duplex-mep");
    expect(findSampleFiles(SAMPLE_SAMPLES, { max_bytes: 200000 }).results.map((f) => f.id)).toEqual([
      "ids-pass",
      "simple-ifc4x3",
    ]);
    expect(findSampleFiles(SAMPLE_SAMPLES, { editable: false }).results.map((f) => f.id)).toEqual(["ids-pass"]);
    expect(findSampleFiles(SAMPLE_SAMPLES, { expected_result: "pass" }).total_matches).toBe(1);
    expect(findSampleFiles(SAMPLE_SAMPLES, { query: "duplex mep" }).results[0].id).toBe("duplex-mep");
    expect(findSampleFiles(SAMPLE_SAMPLES, { query: "nothing-like-this" }).total_matches).toBe(0);
  });

  it("returns smallest files first and clamps the limit", () => {
    const res = findSampleFiles(SAMPLE_SAMPLES, { limit: 2 });
    expect(res.total_matches).toBe(4);
    expect(res.returned).toBe(2);
    expect(res.results[0].id).toBe("ids-pass");
    expect(findSampleFiles(SAMPLE_SAMPLES, { limit: 999 }).returned).toBe(4);
  });

  it("resolves a sample by id or name", () => {
    expect(getSampleFile(SAMPLE_SAMPLES, "FZK-HAUS")?.name).toBe("AC20-FZK-Haus");
    expect(getSampleFile(SAMPLE_SAMPLES, "Duplex Apartment MEP")?.id).toBe("duplex-mep");
    expect(getSampleFile(SAMPLE_SAMPLES, "missing")).toBeNull();
  });
});

describe("structured tool profile filters", () => {
  const PROFILED_CATALOG: Catalog = {
    ...SAMPLE_CATALOG,
    schema_version: 3,
    tool_schema: "https://awesome-aeco.org/schemas/tool/v0.1.json",
    entries: [
      {
        ...SAMPLE_CATALOG.entries[0], // ifcopenshell
        profile: {
          source: "local",
          system: {
            form_factor: ["library", "cli", "sdk"],
            programming_languages: ["C++", "Python"],
            interfaces: ["cpp-api", "python-api", "cli"],
          },
          requirements: { os: ["windows", "macos", "linux"] },
          features: { capabilities: ["geometry-kernel", "ids-validation"] },
          io: { reads: ["IFC4", "IFC4.3", "IDS"], writes: ["IFC4", "IFC4.3", "glTF"] },
          domain: {
            aeco: {
              disciplines: ["cross-discipline"],
              lifecycle_stages: ["detailed-design", "construction"],
            },
          },
        },
      },
      {
        id: "pyrevit",
        name: "pyRevit",
        category: "Revit Plugins & Extensions",
        description: "Rapid-development environment for Autodesk Revit.",
        website: null,
        github_url: "https://github.com/pyrevitlabs/pyRevit",
        github_repo: "pyrevitlabs/pyRevit",
        tags: ["Revit"],
        github: {
          full_name: "pyrevitlabs/pyRevit",
          stars: 2000,
          forks: 500,
          open_issues: 50,
          language: "Python",
          license: "GPL-3.0",
          topics: ["autodesk-revit"],
          archived: false,
          pushed_at: "2026-12-01T00:00:00Z",
          default_branch: "develop",
          homepage: null,
          error: null,
          stars_prev: 1990,
          stars_delta: 10,
        },
        is_new: false,
        profile: {
          source: "local",
          system: {
            form_factor: ["plugin", "cli"],
            programming_languages: ["Python", "C#"],
            extends: [{ host: "Autodesk Revit", versions: ">=2019" }],
          },
          requirements: { os: ["windows"] },
          features: { capabilities: ["scripting-environment", "workflow-automation"] },
          io: { reads: ["RVT"], writes: ["RVT", "PDF"] },
          domain: {
            aeco: {
              disciplines: ["architecture", "mep"],
              lifecycle_stages: ["detailed-design"],
            },
          },
        },
      },
      SAMPLE_CATALOG.entries[1], // unprofiled entry (ladybug)
    ],
  };

  it("filters by form_factor, capability, formats, os, host, discipline, and lifecycle_stage", () => {
    expect(searchTools(PROFILED_CATALOG, { form_factor: "library" }).results.map((e) => e.id)).toEqual(["ifcopenshell"]);
    expect(searchTools(PROFILED_CATALOG, { form_factor: "plugin" }).results.map((e) => e.id)).toEqual(["pyrevit"]);
    expect(searchTools(PROFILED_CATALOG, { capability: "geometry-kernel" }).results.map((e) => e.id)).toEqual(["ifcopenshell"]);
    expect(searchTools(PROFILED_CATALOG, { reads_format: "IFC" }).results.map((e) => e.id)).toEqual(["ifcopenshell"]);
    expect(searchTools(PROFILED_CATALOG, { reads_format: "IFC4.3" }).results.map((e) => e.id)).toEqual(["ifcopenshell"]);
    expect(searchTools(PROFILED_CATALOG, { writes_format: "glTF" }).results.map((e) => e.id)).toEqual(["ifcopenshell"]);
    expect(searchTools(PROFILED_CATALOG, { os: "linux" }).results.map((e) => e.id)).toEqual(["ifcopenshell"]);
    expect(searchTools(PROFILED_CATALOG, { os: "windows" }).results.map((e) => e.id)).toEqual(["ifcopenshell", "pyrevit"]);
    expect(searchTools(PROFILED_CATALOG, { extends_host: "revit" }).results.map((e) => e.id)).toEqual(["pyrevit"]);
    expect(searchTools(PROFILED_CATALOG, { discipline: "mep" }).results.map((e) => e.id)).toEqual(["pyrevit"]);
    expect(searchTools(PROFILED_CATALOG, { lifecycle_stage: "construction" }).results.map((e) => e.id)).toEqual(["ifcopenshell"]);
  });

  it("matches secondary languages declared in profile.system.programming_languages", () => {
    const pyTools = searchTools(PROFILED_CATALOG, { language: "Python" }).results.map((e) => e.id);
    expect(pyTools).toContain("ifcopenshell");
    expect(pyTools).toContain("pyrevit");
  });

  it("keeps unprofiled entries searchable when no profile filter is applied", () => {
    expect(searchTools(PROFILED_CATALOG, {}).total_matches).toBe(3);
  });
});
