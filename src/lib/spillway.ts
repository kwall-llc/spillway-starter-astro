/**
 * Everything the pages read from Spillway, through the cache in ./cache.ts. `spillway:client` is the client the
 * integration in astro.config.mjs configures from SPILLWAY_URL and SPILLWAY_TOKEN; it is server code, so never import
 * this file from a client-side script.
 */
import type { AstroCookies } from 'astro';
import { client as configured } from 'spillway:client';
import { SpillwayError, previewFromRequest, type PreviewState } from '@spillway-cms/astro';
import { languageLinks, localizedPath, splitLocalePath, type LanguageLink, type PublicBrand, type PublicMenu, type PublicRedirect, type PublicRender, type PublicSite } from '@spillway-cms/client';
import { memberClient, type MemberSession } from '@spillway-cms/client/members';
import { cached } from './cache';
import { BASE_PATH, STATIC } from './output';

/** The client; a static build reads what the public API shows a visitor, without the token (astro.config.mjs says so). */
// A locked site: the host gives a static build a short-lived lock pass that reads only what a visitor of the open site sees.
// Sent as a header (not the client's lockPass option), so this file works with @spillway-cms packages from before it.
const LOCK_PASS = process.env.SPILLWAY_LOCK_PASS;
export const client = STATIC ? configured.with({ token: undefined, site: undefined, ...(LOCK_PASS ? { headers: { 'x-spillway-lock-pass': LOCK_PASS } } : {}) }) : configured;

/** This front end's own address with its base path, for canonical links, the sitemap and robots.txt. */
export const SITE_URL = withBase((process.env.SITE_URL || 'http://localhost:4321').replace(/\/+$/, ''));

function withBase(url: string): string {
  return BASE_PATH && !url.endsWith(BASE_PATH) ? `${url}${BASE_PATH}` : url;
}

/** Tag of the entries every webhook purges: the site settings, the brand, the menus, the redirects and the path list. */
export const SHELL_TAG = 'shell';

/** Query parameters that open a preview rather than reach the page's blocks. */
const PREVIEW_PARAMS = new Set(['release', 'workstream', 'token', 'preview', 'secret']);

/** The query parameters a page's blocks read (exposed filters, a pager, a calendar month). */
export function blockParams(url: URL): Record<string, string> {
  return Object.fromEntries([...url.searchParams].filter(([k]) => !PREVIEW_PARAMS.has(k)));
}

/** The page at `path`, or null when Spillway has none. A preview skips the cache; so does a page whose blocks read the query. */
export async function loadPage(path: string, preview: PreviewState | null = null, params: Record<string, string> = {}): Promise<PublicRender | null> {
  const fetchPage = async (query: Record<string, string>) => {
    try {
      return await client.render(path, { previewState: preview, params: query });
    } catch (err) {
      // Not found. A members-only page throws on, for the page to ask for a sign-in (README.md, Members); never cached.
      if (err instanceof SpillwayError && err.status === 404) return null;
      throw err;
    }
  };
  if (preview) return fetchPage(params);
  const page = await cached(`render:${path}`, async () => {
    const value = await fetchPage({});
    // A 404 is not kept: the page may be published any moment.
    return { value, tags: value ? [...value.cacheTags, `path:${path}`] : [], keep: value !== null };
  });
  // Exposed filters, a pager or a calendar read the query string: render this request on its own (Spillway caches it briefly).
  return page?.queryDependent && Object.keys(params).length ? fetchPage(params) : page;
}

/** The site settings (name, locales, search), cached; null when Spillway does not answer. */
export function loadSite(preview: PreviewState | null = null): Promise<PublicSite | null> {
  const load = () => client.withPreview(preview).site();
  return (preview ? load() : cached('site', async () => ({ value: await load(), tags: [SHELL_TAG] }))).catch(() => null);
}

/** The site settings, the brand and the main and footer menus in `locale`, each null when Spillway does not answer it. */
export async function loadShell(preview: PreviewState | null = null, locale?: string): Promise<{ site: PublicSite | null; brand: PublicBrand | null; main: PublicMenu | null; footer: PublicMenu | null; utility: PublicMenu | null }> {
  const c = preview ? client.withPreview(preview) : client;
  const read = <T>(key: string, load: () => Promise<T>): Promise<T | null> =>
    (preview ? load() : cached(key, async () => ({ value: await load(), tags: [SHELL_TAG] }))).catch(() => null);
  const opts = locale ? { locale } : {};
  const [site, brand, main, footer, utility] = await Promise.all([
    loadSite(preview),
    read('brand', () => c.brand()),
    read(`menu:main:${locale ?? ''}`, () => c.menu('main', opts)),
    read(`menu:footer:${locale ?? ''}`, () => c.menu('footer', opts)),
    // The top bar's links, for the Top bar and main bar layout (a site without the menu gets null).
    read(`menu:utility:${locale ?? ''}`, () => c.menu('utility', opts)),
  ]);
  return { site, brand, main, footer, utility };
}

// ---------- Locales and search ----------

/** The locale a path is in, and whether it is that locale's search page (/search, /es/search). */
export function routeOf(site: PublicSite | null, path: string): { locale: string; search: boolean } {
  const local = site ? splitLocalePath(site, path) : { locale: 'en', path };
  return { locale: local.locale, search: local.path === '/search' };
}

/** The language switcher for a page: its translations, or each language's home page. Empty for a site with one locale. */
export function pageLanguages(site: PublicSite | null, page: PublicRender | null, locale: string): LanguageLink[] {
  if (!site) return [];
  return page ? languageLinks(site, { locale: page.locale, path: page.path, alternates: page.seo.alternates }) : languageLinks(site, { locale, alternates: [] });
}

/** The language switcher on the search page: the search page of each language, with the same words. */
export function searchLanguages(site: PublicSite | null, locale: string, q: string): LanguageLink[] {
  if (!site) return [];
  return languageLinks(site, { locale, alternates: [] }).map((l) => ({ ...l, href: `${localizedPath(site, l.locale, '/search')}${q ? `?q=${encodeURIComponent(q)}` : ''}`, translated: true }));
}

/** The search page in a locale. */
export function searchPath(site: PublicSite | null, locale: string): string {
  return site ? localizedPath(site, locale, '/search') : '/search';
}

/** Search and suggestions read as a visitor: without the token, which would also find drafts. */
export const visitor = client.with({ token: undefined, site: undefined });

/** One search result: the page and the passage that matched, with the matched words marked. */
export interface SearchHit {
  id: string;
  title: string;
  href: string;
  snippet: { text: string; hit: boolean }[];
}

/** Spillway marks the matched words in a search snippet «like this»; the parts, for a <mark> around each match. */
export function snippetParts(snippet: string): SearchHit['snippet'] {
  const parts: SearchHit['snippet'] = [];
  for (const [i, text] of snippet.split(/[«»]/).entries()) if (text) parts.push({ text, hit: i % 2 === 1 });
  return parts;
}

/** The published pages matching `q` in `locale`, ten a page; `error` when Spillway could not answer. */
export async function searchSite(q: string, locale: string, page: number): Promise<{ results: SearchHit[]; total: number; pages: number; error?: string }> {
  if (!q) return { results: [], total: 0, pages: 0 };
  try {
    const found = await visitor.search(q, { locale, page, limit: 10 });
    const results = found.items.filter((r) => r.path).map((r) => ({ id: r.id, title: r.title, href: r.path!, snippet: snippetParts(r.snippet) }));
    return { results, total: found.total, pages: Math.ceil(found.total / (found.limit || 10)) };
  } catch (err) {
    return { results: [], total: 0, pages: 0, error: err instanceof Error ? err.message : String(err) };
  }
}

/** Redirect matching as Spillway does it: case-insensitive, without a trailing slash or a query. */
export function normalizePath(raw: string): string {
  let p = raw;
  try {
    p = decodeURIComponent(p);
  } catch {
    // keep it as it is; a malformed escape never matches a stored path
  }
  const q = p.indexOf('?');
  if (q >= 0) p = p.slice(0, q);
  p = p.replace(/\/{2,}/g, '/').toLowerCase();
  if (!p.startsWith('/')) p = `/${p}`;
  if (p.length > 1) p = p.replace(/\/+$/, '');
  return p;
}

/** The redirect from `path` in a list of Spillway's. */
function matchRedirect(list: PublicRedirect[], path: string): PublicRedirect | undefined {
  const want = normalizePath(path);
  return list.find((r) => normalizePath(r.from) === want);
}

/** The redirect from `path` in Spillway's list (Marketing → Redirects), if there is one. */
export async function redirectFor(path: string): Promise<PublicRedirect | undefined> {
  // An older Spillway without the list, or Spillway is down: serve the page.
  const shared = await cached('redirects', async () => ({ value: await client.redirects(), tags: [SHELL_TAG, 'redirects'] })).catch(() => []);
  return matchRedirect(shared, path);
}

/**
 * The redirect from `path` for a signed-in member, who is also told of the redirects into and out of members-only sections:
 * read with their own access token and never cached. Asked only when there is no page at `path`, and no redirect in the shared list.
 */
export async function redirectForMember(member: MemberSession, path: string): Promise<PublicRedirect | undefined> {
  return matchRedirect(await memberClient(client, member).redirects().catch(() => []), path);
}

/** A URL on the Spillway site rewritten onto this front end (canonical links and alternates name the site's pages). */
export function onSite(href: string | undefined, origin: string): string | undefined {
  if (!href || !origin) return href;
  return href === origin || href.startsWith(`${origin}/`) ? SITE_URL + href.slice(origin.length) : href;
}

/** The page with its canonical link and hreflang alternates pointing at this front end instead of Spillway. */
export function withSiteUrls(page: PublicRender): PublicRender {
  const origin = page.site.origin;
  return {
    ...page,
    seo: {
      ...page.seo,
      ...(page.seo.canonical ? { canonical: onSite(page.seo.canonical, origin) } : {}),
      alternates: page.seo.alternates.map((a) => ({ ...a, href: onSite(a.href, origin) ?? a.href })),
    },
  };
}

// ---------- Previews ----------
// Only /api/preview starts a preview. A draft preview's cookie is signed with SPILLWAY_PREVIEW_SECRET (the client's
// previewSecret) and expires after an hour, so a cookie someone writes by hand, say `preview=1` for the latest drafts
// through this site's token, is ignored. A release share link is checked by Spillway on every request.

/** The preview this request is in, from the cookie /api/preview set; null for a visitor. */
export function readPreview(cookies: AstroCookies): PreviewState | null {
  return previewFromRequest({ cookies }, { secret: client.options.previewSecret });
}
