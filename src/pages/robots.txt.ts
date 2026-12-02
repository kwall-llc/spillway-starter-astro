import type { APIRoute } from 'astro';
import { SITE_URL } from '../lib/spillway';

/** /robots.txt: everything may be crawled except the API routes; the sitemap is on this front end's address. */
export const GET: APIRoute = () =>
  new Response(`User-agent: *\nAllow: /\nDisallow: /api/\n\nSitemap: ${SITE_URL}/sitemap.xml\n`, { headers: { 'content-type': 'text/plain; charset=utf-8' } });
