/**
 * A small in-memory cache for what the site reads from Spillway, keyed by name and tagged with Spillway's cache tags
 * (`entity:<id>`, `type:page`, `site:<id>`, `menu:main`, ...) and the page's path. src/pages/api/revalidate.ts purges it
 * when a webhook says something changed; entries also expire after SPILLWAY_CACHE_SECONDS (300 by default, 0 turns the
 * cache off) so a missed webhook heals itself.
 *
 * It lives in this server process. With more than one instance, or a CDN in front, purge those from the webhook too
 * (`affected.tags` carries the tags Spillway sends in its Cache-Tag header).
 */
interface Entry {
  value: unknown;
  tags: Set<string>;
  expires: number;
}

const store = new Map<string, Entry>();
/** How many times something was purged: a read under way at a purge may hold the old answer, and is not stored. */
let purges = 0;

function ttlMs(): number {
  const raw = Number(process.env.SPILLWAY_CACHE_SECONDS ?? 300);
  return Number.isFinite(raw) && raw > 0 ? raw * 1000 : 0;
}

/**
 * The cached value under `key`, or what `load` answers, stored with its tags unless `keep` is false. Errors are never
 * cached.
 */
export async function cached<T>(key: string, load: () => Promise<{ value: T; tags: string[]; keep?: boolean }>): Promise<T> {
  const ttl = ttlMs();
  const hit = store.get(key);
  if (hit && hit.expires > Date.now()) return hit.value as T;
  const before = purges;
  const { value, tags, keep = true } = await load();
  if (ttl > 0 && keep && purges === before) store.set(key, { value, tags: new Set(tags), expires: Date.now() + ttl });
  return value;
}

/** Drops every entry carrying one of `tags` or tagged with one of `paths` (as `path:<path>`). Returns how many went. */
export function purge(tags: string[], paths: string[] = []): number {
  const wanted = new Set([...tags, ...paths.map((p) => `path:${p}`)]);
  let dropped = 0;
  purges += 1;
  for (const [key, entry] of store) {
    if ([...entry.tags].some((t) => wanted.has(t))) {
      store.delete(key);
      dropped += 1;
    }
  }
  return dropped;
}

/** Empties the cache. */
export function purgeAll(): void {
  purges += 1;
  store.clear();
}
