/**
 * JEEVA read cache (cache-aside) for storefront data.
 *
 * - Every read asks the cache first. A fresh entry is returned at once (hit).
 * - On a miss the loader reads the database, the result is saved with a TTL and returned.
 * - Request coalescing (single flight): while one loader runs for a key, every other request for the same key
 *   waits for that same promise, so a burst of traffic after an expiry makes one database query, not hundreds
 *   (cache stampede protection). TTLs also get a little random jitter so many keys do not expire together.
 * - Invalidation by tag: entries carry tags such as `product:<id>`, `variant:<id>` or `lists`. When the database
 *   changes (stock, price, status, media...), lib/db.ts calls invalidateTags for the touched rows, so stale
 *   details are deleted and the next request reloads them.
 * - A load that started before an invalidation never writes its (old) result back: each tag has a generation
 *   number and a result is only stored when no tag of it changed while the load was running.
 * - Writes inside a transaction are only visible after commit, so tags are invalidated at once and again a
 *   moment later ("delayed double delete"), which also clears anything cached from a read in between.
 *
 * The store lives in this server process (one web container). Size is capped (least recently used goes first).
 */

type Entry = { value: unknown; expires: number; tags: string[] };

type CacheState = {
  entries: Map<string, Entry>;
  inflight: Map<string, Promise<unknown>>;
  tagKeys: Map<string, Set<string>>;
  tagGen: Map<string, number>;
  stats: { hits: number; misses: number; coalesced: number; invalidations: number; errors: number };
};

const MAX_ENTRIES = 1500;
const SECOND_DELETE_MS = 1500;

const g = globalThis as unknown as { __jeevaCache?: CacheState };
const state: CacheState = (g.__jeevaCache ??= {
  entries: new Map(),
  inflight: new Map(),
  tagKeys: new Map(),
  tagGen: new Map(),
  stats: { hits: 0, misses: 0, coalesced: 0, invalidations: 0, errors: 0 },
});

/** Ready-made TTLs (seconds) for storefront data. */
export const TTL = {
  product: 60,
  list: 45,
  catalogue: 60,
  navigation: 300,
} as const;

/** Turn cache off with JEEVA_CACHE=off (for debugging). */
const enabled = () => process.env.JEEVA_CACHE !== "off";

const gen = (tag: string) => state.tagGen.get(tag) ?? 0;

function remove(key: string) {
  const entry = state.entries.get(key);
  if (!entry) return;
  state.entries.delete(key);
  for (const tag of entry.tags) {
    const keys = state.tagKeys.get(tag);
    keys?.delete(key);
    if (keys && keys.size === 0) state.tagKeys.delete(tag);
  }
}

function store(key: string, value: unknown, ttlSeconds: number, tags: string[]) {
  remove(key);
  // ±10% jitter so keys written together do not all expire in the same second
  const ttl = ttlSeconds * 1000 * (0.9 + Math.random() * 0.2);
  state.entries.set(key, { value, expires: Date.now() + ttl, tags });
  for (const tag of tags) {
    let keys = state.tagKeys.get(tag);
    if (!keys) state.tagKeys.set(tag, (keys = new Set()));
    keys.add(key);
  }
  while (state.entries.size > MAX_ENTRIES) {
    const oldest = state.entries.keys().next().value;
    if (oldest === undefined) break;
    remove(oldest);
  }
}

export type CacheOptions<T> = {
  ttl: number;
  /** Tags known before loading (for lists: "lists"). */
  tags?: string[];
  /** Extra tags worked out from the loaded value (for a product: its id and its variant ids). */
  tagsFrom?: (value: NonNullable<T>) => string[];
  /** Seconds to keep an empty result (null/undefined). 0 = do not cache empties. Default 10. */
  emptyTtl?: number;
};

/** Read through the cache: hit → cached value; miss → one shared load from the database, saved with a TTL. */
export async function cached<T>(key: string, load: () => Promise<T>, options: CacheOptions<T>): Promise<T> {
  if (!enabled()) return load();
  const now = Date.now();
  const hit = state.entries.get(key);
  if (hit && hit.expires > now) {
    state.stats.hits += 1;
    // keep recently used keys at the back of the LRU order
    state.entries.delete(key);
    state.entries.set(key, hit);
    return hit.value as T;
  }
  const running = state.inflight.get(key);
  if (running) {
    state.stats.coalesced += 1;
    return running as Promise<T>;
  }
  state.stats.misses += 1;
  const baseTags = ["all", ...(options.tags ?? [])];
  const startGens = new Map(baseTags.map((tag) => [tag, gen(tag)]));
  const promise = (async () => {
    try {
      const value = await load();
      const tags = [...new Set([...baseTags, ...(value == null ? [] : options.tagsFrom?.(value as NonNullable<T>) ?? [])])];
      // Only store when nothing this value depends on was invalidated while it loaded.
      const fresh = tags.every((tag) => gen(tag) === (startGens.get(tag) ?? 0));
      const ttl = value == null ? options.emptyTtl ?? 10 : options.ttl;
      if (fresh && ttl > 0) store(key, value, ttl, tags);
      return value;
    } catch (error) {
      state.stats.errors += 1;
      throw error;
    } finally {
      state.inflight.delete(key);
    }
  })();
  state.inflight.set(key, promise);
  return promise;
}

function dropTags(tags: string[]) {
  for (const tag of tags) {
    state.tagGen.set(tag, gen(tag) + 1);
    const keys = state.tagKeys.get(tag);
    if (!keys) continue;
    for (const key of [...keys]) remove(key);
  }
}

/** Delete every entry with any of these tags, now and once more after the surrounding transaction commits. */
export function invalidateTags(tags: string[]) {
  const unique = [...new Set(tags.filter(Boolean))];
  if (!unique.length) return;
  state.stats.invalidations += 1;
  dropTags(unique);
  setTimeout(() => dropTags(unique), SECOND_DELETE_MS).unref?.();
}

/** Empty the whole cache (owner tool). */
export function clearCache() {
  invalidateTags(["all"]);
  state.entries.clear();
  state.tagKeys.clear();
}

export function cacheStats() {
  const { hits, misses, coalesced, invalidations, errors } = state.stats;
  const reads = hits + misses + coalesced;
  return {
    entries: state.entries.size,
    loading: state.inflight.size,
    hits,
    misses,
    coalesced,
    invalidations,
    errors,
    hitRate: reads ? Math.round(((hits + coalesced) / reads) * 1000) / 10 : 0,
    enabled: enabled(),
  };
}

/** Stable cache key from parts (objects are written with sorted keys). */
export function cacheKey(...parts: unknown[]): string {
  const norm = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(norm);
    if (value && typeof value === "object") {
      return Object.fromEntries(Object.entries(value as Record<string, unknown>).filter(([, v]) => v !== undefined && v !== "").sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => [k, norm(v)]));
    }
    return value;
  };
  return parts.map((part) => (typeof part === "string" ? part : JSON.stringify(norm(part)))).join("|");
}
