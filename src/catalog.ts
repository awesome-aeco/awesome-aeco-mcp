import type { Catalog, SamplesManifest } from "./types.js";
import { USER_AGENT } from "./version.js";

export const DEFAULT_CATALOG_URL =
  "https://awesome-aeco.org/data/catalog.json";
export const DEFAULT_SAMPLES_URL =
  "https://awesome-aeco.org/data/samples.json";
export const DEFAULT_CACHE_TTL_MS = 15 * 60 * 1000; // 15 minutes

export interface CatalogClientOptions {
  catalogUrl?: string;
  /** Defaults to samples.json next to catalogUrl, or DEFAULT_SAMPLES_URL. */
  samplesUrl?: string;
  cacheTtlMs?: number;
  fetchImpl?: typeof fetch;
}

export class CatalogClient {
  private readonly catalogUrl: string;
  readonly samplesUrl: string;
  private readonly cacheTtlMs: number;
  private readonly fetchImpl: typeof fetch;
  private cached: { data: Catalog; expiresAt: number } | null = null;
  private inflight: Promise<Catalog> | null = null;
  private samplesCached: { data: SamplesManifest; expiresAt: number } | null = null;
  private textCache = new Map<string, { text: string; expiresAt: number }>();

  constructor(options: CatalogClientOptions = {}) {
    this.catalogUrl = options.catalogUrl ?? DEFAULT_CATALOG_URL;
    this.samplesUrl =
      options.samplesUrl ??
      (this.catalogUrl.endsWith("/catalog.json")
        ? this.catalogUrl.replace(/\/catalog\.json$/, "/samples.json")
        : DEFAULT_SAMPLES_URL);
    this.cacheTtlMs = options.cacheTtlMs ?? DEFAULT_CACHE_TTL_MS;
    this.fetchImpl = options.fetchImpl ?? ((...args) => fetch(...args));
  }

  async getCatalog(forceRefresh = false): Promise<Catalog> {
    const now = Date.now();
    if (!forceRefresh && this.cached && now < this.cached.expiresAt) {
      return this.cached.data;
    }

    if (this.inflight) {
      return this.inflight;
    }

    this.inflight = this.fetchCatalog()
      .then((data) => {
        this.cached = { data, expiresAt: Date.now() + this.cacheTtlMs };
        return data;
      })
      .finally(() => {
        this.inflight = null;
      });

    return this.inflight;
  }

  async getText(url: string, forceRefresh = false): Promise<string> {
    const now = Date.now();
    const hit = this.textCache.get(url);
    if (!forceRefresh && hit && now < hit.expiresAt) {
      return hit.text;
    }

    const response = await this.fetchImpl(url, {
      headers: {
        Accept: "text/markdown, text/plain;q=0.9, */*;q=0.8",
        "User-Agent": USER_AGENT,
      },
    });
    if (!response.ok) {
      throw new Error(
        `Failed to fetch resource (${response.status} ${response.statusText}) from ${url}`
      );
    }

    const text = await response.text();
    this.textCache.set(url, { text, expiresAt: Date.now() + this.cacheTtlMs });
    return text;
  }

  /** Sample file manifest (data/samples.json), cached like the catalog. */
  async getSamples(forceRefresh = false): Promise<SamplesManifest> {
    const now = Date.now();
    if (!forceRefresh && this.samplesCached && now < this.samplesCached.expiresAt) {
      return this.samplesCached.data;
    }

    const response = await this.fetchImpl(this.samplesUrl, {
      headers: {
        Accept: "application/json",
        "User-Agent": USER_AGENT,
      },
    });
    if (!response.ok) {
      throw new Error(
        `Failed to fetch Awesome AECO sample files (${response.status} ${response.statusText}) from ${this.samplesUrl}`
      );
    }

    const data = (await response.json()) as SamplesManifest;
    if (!data || !Array.isArray(data.files)) {
      throw new Error(`Invalid samples payload received from ${this.samplesUrl}`);
    }

    this.samplesCached = { data, expiresAt: Date.now() + this.cacheTtlMs };
    return data;
  }

  private async fetchCatalog(): Promise<Catalog> {
    const response = await this.fetchImpl(this.catalogUrl, {
      headers: {
        Accept: "application/json",
        "User-Agent": USER_AGENT,
      },
    });

    if (!response.ok) {
      throw new Error(
        `Failed to fetch Awesome AECO catalog (${response.status} ${response.statusText}) from ${this.catalogUrl}`
      );
    }

    const data = (await response.json()) as Catalog;
    if (!data || !Array.isArray(data.entries)) {
      throw new Error(
        `Invalid catalog payload received from ${this.catalogUrl}`
      );
    }

    return data;
  }
}
