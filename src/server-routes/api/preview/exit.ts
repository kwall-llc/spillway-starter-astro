import { createPreviewExitEndpoint } from '@spillway-cms/astro/server';

/** GET /api/preview/exit: ends the preview and goes back to the live home page. */
export const GET = createPreviewExitEndpoint('/');
