/**
 * POST /api/revalidate: the target of the webhook rules in Spillway (Site settings → Notifications). Point one rule per
 * event at it (entity.published, entity.unpublished, entity.deleted, menu.updated, redirects.updated, site.updated,
 * brand.published) with the secret SPILLWAY_WEBHOOK_SECRET.
 *
 * createRevalidateEndpoint checks the X-Spillway-Signature HMAC over the raw body (401 when it does not match) and
 * acknowledges test sends; onEvent gets what affectedByWebhook found the event touched (the page's path and Spillway's
 * cache tags) and purges exactly those pages from the cache, plus the site settings, brand, menus and redirects.
 */
import type { APIRoute } from 'astro';
import { createRevalidateEndpoint, deployHook } from '@spillway-cms/astro/server';
import { purge } from '../../lib/cache';
import { SHELL_TAG } from '../../lib/spillway';

export const POST: APIRoute = async (context) => {
  const secret = process.env.SPILLWAY_WEBHOOK_SECRET;
  if (!secret) return Response.json({ error: 'SPILLWAY_WEBHOOK_SECRET is not set' }, { status: 503 });
  const endpoint = createRevalidateEndpoint({
    secret,
    onEvent: async (payload, affected) => {
      const dropped = purge([...affected.tags, SHELL_TAG], affected.paths);
      console.log(`[spillway] ${payload.event}: purged ${dropped} cached entries (paths ${affected.paths.join(', ') || '-'})`);
      // Optional: a deploy hook rebuilds the site so the next build writes a newly published brand into the stylesheet.
      if (payload.event === 'brand.published' && process.env.DEPLOY_HOOK_URL) {
        try {
          await deployHook(process.env.DEPLOY_HOOK_URL)(payload, affected);
        } catch (err) {
          console.warn(`[spillway] the deploy hook failed: ${err instanceof Error ? err.message : String(err)}`);
        }
      }
    },
  });
  return endpoint(context);
};
