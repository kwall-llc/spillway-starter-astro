/**
 * GET /api/preview: starts a preview and shows a page as it will be.
 *
 * - A release share link: /api/preview?path=/about&release=<release id>&token=<share token>. Spillway checks the token;
 *   the editor shares the link from the release in the admin.
 * - The latest drafts through this front end's token: /api/preview?path=/about&preview=1&secret=<SPILLWAY_PREVIEW_SECRET>.
 *   Needs SPILLWAY_TOKEN with content.view_drafts.
 *
 * It sets the preview cookie (a draft preview's is signed with SPILLWAY_PREVIEW_SECRET and lasts an hour) and opens the
 * page on this site, never another one; /api/preview/exit removes it.
 */
import { createPreviewEndpoint } from '@spillway-cms/astro/server';
import { client } from '../../../lib/spillway';

export const GET = createPreviewEndpoint({ client });
