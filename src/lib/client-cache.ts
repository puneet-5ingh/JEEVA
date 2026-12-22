/**
 * Small in-memory cache for storefront data fetched in the browser (reviews, questions, cards).
 * A section that is shown again during the same visit uses what was already loaded instead of
 * asking the server again. Entries expire after `ttlMs`.
 */
const store = new Map<string, { at: number; value: unknown }>();
const inflight = new Map<string, Promise<unknown>>();

export async function cachedJson<T>(url: string, ttlMs = 2 * 60 * 1000): Promise<T> {
  const hit = store.get(url);
  if (hit && Date.now() - hit.at < ttlMs) return hit.value as T;
  const pending = inflight.get(url);
  if (pending) return pending as Promise<T>;
  const request = fetch(url)
    .then(async (response) => {
      if (!response.ok) throw new Error(`Request failed (${response.status})`);
      const value = (await response.json()) as T;
      store.set(url, { at: Date.now(), value });
      return value;
    })
    .finally(() => inflight.delete(url));
  inflight.set(url, request);
  return request;
}

export function forgetCached(prefix: string) {
  for (const key of store.keys()) if (key.startsWith(prefix)) store.delete(key);
}
