import { formsMode, frontEndUrl, normalizeBasePath, rewriteHtmlUrls } from '@spillway-cms/client';

/**
 * How this site is built (README.md, Static output). By default it is a Node server: pages render on request through the
 * cache, the webhook purges it, members sign in here and previews work. With `SPILLWAY_OUTPUT=static`, `astro build`
 * writes plain files to dist/ for any static host instead (astro.config.mjs): every page is read from Spillway at build
 * time, and the routes in src/server-routes/ are left out.
 */
export const STATIC = (process.env.SPILLWAY_OUTPUT ?? '').trim().toLowerCase() === 'static';

/** The Spillway site (SPILLWAY_URL in .env). */
export const SPILLWAY_URL = (process.env.SPILLWAY_URL || 'http://localhost:3000').replace(/\/+$/, '');

/** With static output, the path this site is served under (`SPILLWAY_BASE_PATH=/site`); '' for the root. */
export const BASE_PATH = STATIC ? normalizeBasePath(process.env.SPILLWAY_BASE_PATH) : '';

/**
 * With static output, where the Form block posts (`SPILLWAY_FORMS`): to the Spillway site (the default), or `same-origin` for a
 * host that forwards `/api/forms/*` to the site itself, as Spillway's hosted front ends do (it sets this for every build).
 */
export const FORMS = STATIC ? formsMode(process.env.SPILLWAY_FORMS) : 'site';

/**
 * A link on this site: with static output, a page's path gets the base path and Spillway's own paths (the account area,
 * media, form posts) go to the Spillway site, which has no proxy here. With server output it is unchanged.
 */
export function href(path: string): string {
  return STATIC ? frontEndUrl(path, { basePath: BASE_PATH, origin: SPILLWAY_URL, forms: FORMS }) : path;
}

/** `href` over the links in HTML Spillway wrote (a menu). */
export function htmlLinks(html: string): string {
  return STATIC ? rewriteHtmlUrls(html, { basePath: BASE_PATH, origin: SPILLWAY_URL, forms: FORMS }) : html;
}
