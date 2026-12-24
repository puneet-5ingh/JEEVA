
// Short-lived memory of owner-dashboard query results, per reporting period. One visit renders the
// top of the dashboard and then each lower section separately (as it scrolls into view); this lets
// them share one read of the database instead of repeating it. In-flight reads are shared too.
const TTL_MS = 30_000;
const store = new Map<string, { at: number; value: Promise<unknown> }>();

export function cached<T>(key: string, part: string, read: () => Promise<T>): Promise<T> {
  const id = `${key}::${part}`;
  const now = Date.now();
  const hit = store.get(id);
  if (hit && now - hit.at < TTL_MS) return hit.value as Promise<T>;
  const value = read();
  store.set(id, { at: now, value });
  value.catch(() => store.delete(id));
  if (store.size > 500) for (const [k, v] of store) if (now - v.at >= TTL_MS) store.delete(k);
  return value;
}

/** Forget the results for one period so the next read is fresh (the Refresh button). */
export function clearCached(key: string) {
  for (const id of store.keys()) if (id.startsWith(`${key}::`)) store.delete(id);
}
