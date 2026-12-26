/**
 * Spillway's redirects (Marketing → Redirects) answered before any page, as on a Spillway-rendered site: 301 or 302 to
 * the target, with the query string kept. The list is cached and purged by the redirects.updated webhook.
 *
 * Members (README.md, Members): the signed-in member, if any, goes to `locals.member` (their session refreshed when due), and
 * what is rendered for them is private.
 */
import type { MiddlewareHandler } from 'astro';
import { redirectFor, redirectForMember } from './lib/spillway';
import { readMember } from './lib/members';
import { STATIC } from './lib/output';

const SKIP = ['/api/', '/_astro/', '/_image', '/_server-islands/'];

export const onRequest: MiddlewareHandler = async (context, next) => {
  // Static output: no requests to answer, only pages to write; src/pages/[...path].astro writes the redirects as pages.
  if (STATIC) return next();
  const { pathname } = context.url;
  context.locals.member = pathname.startsWith('/_astro/') ? null : await readMember(context.cookies);
  if (context.locals.member) {
    const response = await page(context, next);
    try {
      response.headers.set('cache-control', 'private, no-store');
    } catch {
      // a redirect's headers cannot change; it carries no page
    }
    return response;
  }
  return page(context, next);
};

const page = async (context: Parameters<MiddlewareHandler>[0], next: Parameters<MiddlewareHandler>[1]): Promise<Response> => {
  const { pathname, search } = context.url;
  const method = context.request.method;
  if ((method !== 'GET' && method !== 'HEAD') || SKIP.some((p) => pathname.startsWith(p))) return next();
  let hit = await redirectFor(pathname);
  if (!hit) {
    const response = await next();
    // No page there: a member may still be sent on from an old link into a members-only section.
    if (response.status === 404 && context.locals.member) hit = await redirectForMember(context.locals.member, pathname);
    if (!hit) return response;
  }
  const target = search && !hit.to.includes('?') ? `${hit.to}${search}` : hit.to;
  return new Response(null, { status: hit.status, headers: { location: target, 'cache-control': 'no-store' } });
};
