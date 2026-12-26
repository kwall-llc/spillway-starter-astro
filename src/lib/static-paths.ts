/**
 * Static output (README.md, Static output): the paths src/pages/[...path].astro writes. Every published path, every
 * redirect in Spillway (written as a page that sends the browser on), each language's search page (its results read in
 * the browser) and the 404 page. A build that cannot read them stops with the reason. With server output there are none
 * to list: every path renders on request.
 */
import { siteLocales } from '@spillway-cms/client';
import { client, searchPath } from './spillway';
import { STATIC } from './output';

async function staticPaths(): Promise<{ params: { path: string | undefined } }[]> {
  let paths: string[];
  let searches: string[];
  try {
    const site = await client.site();
    paths = (await client.paths({ hidden: true })).map((p) => p.path);
    searches = siteLocales(site).map((locale) => searchPath(site, locale));
  } catch (err) {
    throw new Error(`Static output: Spillway's published paths could not be read (${err instanceof Error ? err.message : String(err)}). A static build needs them; check SPILLWAY_URL.`);
  }
  const redirects = await client.redirects().catch(() => []);
  const all = new Set([...paths, ...redirects.map((r) => r.from), ...searches, '/404']);
  return [...all].filter((p) => p.startsWith('/')).map((p) => ({ params: { path: p === '/' ? undefined : p.slice(1) } }));
}

export const getStaticPaths = STATIC ? staticPaths : undefined;
