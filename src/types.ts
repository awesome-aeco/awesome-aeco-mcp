export interface GitHubMetadata {
  full_name: string;
  stars: number | null;
  forks: number | null;
  open_issues: number | null;
  language: string | null;
  license: string | null;
  topics: string[];
  archived: boolean;
  pushed_at: string | null;
  default_branch: string | null;
  homepage: string | null;
  error: string | null;
  stars_prev: number | null;
  stars_delta: number | null;
}

export interface ToolProfileHostExtension {
  host: string;
  versions?: string | null;
}

export interface ToolProfile {
  source?: "local" | "upstream" | "merged" | string;
  licensing?: {
    pricing_model?: string | null;
    osi_approved?: boolean | null;
    sso_paywalled?: boolean | null;
    audit_logs_paywalled?: boolean | null;
    copyleft_scope?: string | null;
  };
  system?: {
    form_factor?: string[];
    deployment?: string[];
    architecture_notes?: string | null;
    programming_languages?: string[];
    interfaces?: string[];
    extends?: ToolProfileHostExtension[];
    integrates_with?: string[];
    footprint_tier?: "lightweight" | "moderate" | "heavy" | null;
    mcp_native?: boolean | null;
  };
  requirements?: {
    os?: string[];
    runtimes?: string[];
    hardware?: {
      gpu_required?: boolean | null;
      min_ram_gb?: number | null;
      notes?: string | null;
    };
    external_dependencies?: string[];
  };
  features?: {
    capabilities?: string[];
    highlights?: string[];
  };
  io?: {
    reads?: string[];
    writes?: string[];
    validates?: string[];
    data_exit?: string[];
  };
  domain?: {
    aeco?: {
      category?: string | null;
      disciplines?: string[];
      lifecycle_stages?: string[];
      bim_dimensions?: string[];
      openbim_standards?: string[];
    };
  };
  provenance?: {
    status?: string | null;
    last_verified?: string | null;
    enrichment_source?: string | null;
  };
}

export interface CatalogEntry {
  id: string;
  name: string;
  category: string;
  description: string;
  website: string | null;
  github_url: string | null;
  github_repo: string | null;
  tags: string[];
  github: GitHubMetadata | null;
  is_new: boolean;
  /** Catalog schema 2: sub-folder of github_repo when the project lives inside a larger repository. */
  github_subpath?: string | null;
  /** Catalog schema 2: resolved licence (curated override, else GitHub's SPDX detection). */
  license?: string | null;
  license_spdx?: string | null;
  /** Catalog schema 2: the project's own licence file. */
  license_url?: string | null;
  /** Catalog schema 2: set when the terms are not OSI open source (proprietary, non-commercial, BSL) or are mixed. */
  license_note?: string | null;
  /** Catalog schema 3: optional structured tool profile (AECO Tool Schema v0.1). */
  profile?: ToolProfile | null;
}

/** Licence label for an entry: schema 2 `license` first, then the older `github.license`. */
export function entryLicense(entry: CatalogEntry): string | null {
  if (entry.license !== undefined) return entry.license ?? null;
  const gh = entry.github?.license;
  return gh && gh !== "NOASSERTION" ? gh : null;
}

export interface CatalogStats {
  total_entries: number;
  categories: number;
  github_repos: number;
  enriched_repos: number;
  archived_repos: number;
  profiled_entries?: number;
  fetch_errors: number;
}

export interface Catalog {
  schema_version: number;
  tool_schema?: string;
  generated_at: string;
  source: string;
  license: string;
  stats: CatalogStats;
  categories: string[];
  entries: CatalogEntry[];
}

export type SortOrder = "relevance" | "stars" | "recent" | "name";

export interface SearchToolsOptions {
  query?: string;
  category?: string;
  tag?: string;
  language?: string;
  license?: string;
  form_factor?: string;
  capability?: string;
  reads_format?: string;
  writes_format?: string;
  os?: string;
  extends_host?: string;
  discipline?: string;
  lifecycle_stage?: string;
  exclude_archived?: boolean;
  exclude_sso_tax?: boolean;
  has_mcp?: boolean;
  max_footprint?: "lightweight" | "moderate";
  sort?: SortOrder;
  limit?: number;
  offset?: number;
}

export interface SearchToolsResult {
  total_matches: number;
  returned: number;
  offset: number;
  generated_at: string;
  results: CatalogEntry[];
}

export interface CategorySummary {
  name: string;
  count: number;
  top_tags: string[];
}

export interface TagSummary {
  tag: string;
  count: number;
}

export interface MoversOptions {
  limit?: number;
  category?: string;
}

export interface MoversResult {
  generated_at: string;
  has_star_deltas: boolean;
  fastest_growing: CatalogEntry[];
  new_entries: CatalogEntry[];
  recently_updated: CatalogEntry[];
  archived_count: number;
}

export interface CheckBeforeBuildingOptions {
  goal: string;
  language?: string;
  license_preference?: string;
  limit?: number;
}

export interface CheckBeforeBuildingResult {
  goal: string;
  generated_at: string;
  exact_matches: CatalogEntry[];
  adjacent_matches: CatalogEntry[];
  archived_matches: CatalogEntry[];
}

export interface DraftSubmissionOptions {
  name: string;
  github_url?: string;
  website_url?: string;
  category: string;
  description: string;
  is_author?: boolean;
}

export interface DraftSubmissionResult {
  duplicate: CatalogEntry | null;
  issue_form_url: string;
  markdown_entry: string;
  warnings: string[];
}

/** One record of Awesome-AECO `data/samples.json`: a sample file pinned to a commit at its origin. */
export interface SampleFile {
  id: string;
  name: string;
  source_entry: string | null;
  repository: string;
  commit: string;
  path: string;
  url_pinned: string;
  url_landing: string;
  format: string;
  schema: string | null;
  discipline: string;
  licence: string;
  /** "A": may be modified with credit. "B": CC BY-ND, use unmodified only. */
  tier: "A" | "B";
  commercial_ok: boolean;
  derivatives_ok: boolean;
  attribution: string;
  expected_result: "pass" | "fail" | null;
  used_in: string[];
  note: string | null;
  bytes: number;
  sha256: string;
  verified_at: string;
}

export interface SamplesManifest {
  version: number;
  description: string;
  generated: string;
  files: SampleFile[];
}

export interface FindSampleFilesOptions {
  query?: string;
  format?: string;
  schema?: string;
  discipline?: string;
  max_bytes?: number;
  editable?: boolean;
  expected_result?: "pass" | "fail";
  limit?: number;
}

export interface FindSampleFilesResult {
  generated: string;
  total_matches: number;
  returned: number;
  results: SampleFile[];
}

export interface PaperAuthor {
  name: string;
  orcid: string | null;
  openalex_author_id: string | null;
}

export interface PaperImplementation {
  impl_id: string;
  paper_id: string;
  tool_id: string | null;
  repo_url: string;
  is_official: boolean;
  framework: string | null;
  commit_sha: string | null;
  license_spdx: string | null;
  stars?: number | null;
  stars_delta?: number | null;
}

export interface PaperEvaluation {
  eval_id: string;
  paper_id: string;
  impl_id: string | null;
  task_id: string;
  dataset_id: string;
  metric_name: string;
  metric_value: number | null;
  metric_unit: string | null;
  split: string | null;
  schema_target: string | null;
  hardware_runtime: string | null;
  verification_tier: "author_reported" | "reproduced" | "container_verified";
  pub_date: string | null;
  verified_date: string | null;
  eval_commit: string | null;
  paper_title?: string;
  paper_doi?: string | null;
  paper_arxiv_id?: string | null;
}

export interface PaperRecord {
  paper_id: string;
  doi: string | null;
  arxiv_id: string | null;
  openalex_id: string | null;
  title: string;
  venue: string | null;
  year: number | null;
  pub_date: string | null;
  oa_status: string | null;
  summary_1s: string;
  authors: PaperAuthor[];
  tool_ids: string[];
  dataset_ids: string[];
  task_ids: string[];
  method_ids: string[];
  implementations: PaperImplementation[];
  evaluations: PaperEvaluation[];
  trending_score: number;
}

export interface PapersFeed {
  schema_version: number;
  generated_at: string;
  license: string;
  count: number;
  papers: PaperRecord[];
}

export interface BenchmarkTask {
  task_id: string;
  name: string;
  category: string;
  definition: string;
  primary_metric: string;
  metric_direction: "max" | "min";
  evaluations: PaperEvaluation[];
}

export interface BenchmarksFeed {
  schema_version: number;
  generated_at: string;
  license: string;
  count: number;
  tasks: BenchmarkTask[];
}

export interface DatasetRecord {
  dataset_id: string;
  name: string;
  doi: string | null;
  repo_url: string;
  license_spdx: string;
  modality: string;
  schema_target: string | null;
  sample_ids: string[];
  catalog_id?: string | null;
}

export interface DatasetsFeed {
  schema_version: number;
  generated_at: string;
  license: string;
  count: number;
  datasets: DatasetRecord[];
}

export interface SkillPluginRecord {
  name: string;
  version: string;
  description: string;
  category: string;
  license: string;
  keywords: string[];
  has_mcp: boolean;
  has_agents: boolean;
  skills: string[];
  path: string;
  install_command: string;
}

export interface SkillRecord {
  slug: string;
  plugin: string;
  description: string;
  license: string;
  compatibility: string;
  privacy_tier: "local-only" | "external-query";
  external_endpoints: string[];
  diagnostic_dag_stage: string | null;
  has_scripts: boolean;
  path: string;
  install_command: string;
}

export interface SkillsManifest {
  schema_version: string;
  generated_at: string;
  marketplace: string;
  repository: string;
  plugins: SkillPluginRecord[];
  skills: SkillRecord[];
}
