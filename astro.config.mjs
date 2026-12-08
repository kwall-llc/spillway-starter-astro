import { defineConfig } from 'astro/config';
import node from '@astrojs/node';
import { spillway } from '@spillway-cms/astro';
import { normalizeBasePath } from '@spillway-cms/client';
import { localizeStaticMedia, staticMediaOptionsFromEnv } from '@spillway-cms/client/static-media';
import { fileURLToPath } from 'node:url';

// .env holds SPILLWAY_URL, SPILLWAY_TOKEN and the secrets (create-spillway wrote it; .env.example explains each). They are
// read from process.env at run time and never written into the build: `npm start` loads .env, a host sets them itself.
try {
  process.loadEnvFile('.env');
} catch {
  // no .env: the environment provides the values
}

const output = (process.env.SPILLWAY_OUTPUT ?? '').trim().toLowerCase();
if (output && output !== 'server' && output !== 'static') {
  throw new Error(`SPILLWAY_OUTPUT is "${process.env.SPILLWAY_OUTPUT}": set it to static for plain files, or leave it out (server) for a Node server.`);
}
const STATIC = output === 'static';

// The routes only a server answers: the webhook, previews, search suggestions and members' sign-in. They live in
// src/server-routes/, at the paths they answer, and are added with server output only.
const SERVER_ROUTES = { '/api/revalidate': 'api/revalidate', '/api/preview': 'api/preview/index', '/api/preview/exit': 'api/preview/exit', '/api/search/suggest': 'api/search/suggest', '/auth/login': 'auth/login', '/auth/callback': 'auth/callback', '/auth/logout': 'auth/logout' };
const serverRoutes = {
  name: 'server-routes',
  hooks: {
    'astro:config:setup': ({ injectRoute }) => {
      for (const [pattern, file] of Object.entries(SERVER_ROUTES)) injectRoute({ pattern, entrypoint: `./src/server-routes/${file}.ts` });
    },
  },
};

// Static output: once every page is in dist/, the media they use are copied from Spillway into dist/media and the pages
// point at the copies, under the base path, so they show even when the Spillway site is locked (README.md, Static output).
// SPILLWAY_STATIC_MEDIA=remote leaves every image at Spillway's address instead.
const staticMedia = {
  name: 'spillway-static-media',
  hooks: {
    'astro:build:done': async ({ dir }) => {
      const options = staticMediaOptionsFromEnv(fileURLToPath(dir));
      if (options) await localizeStaticMedia(options);
    },
  },
};

if (STATIC) await checkStaticBuild();

// Server output on the Node adapter (the default): every page is rendered on request from Spillway's content and cached
// in memory (src/lib/cache.ts) until a webhook says it changed. Static output (SPILLWAY_OUTPUT=static, README.md): every
// page is read from Spillway at build time and written to dist/ as <path>.html, under SPILLWAY_BASE_PATH.
// `spillway()` registers the `spillway:client` module.
export default defineConfig({
  ...(STATIC ? { output: 'static', base: normalizeBasePath(process.env.SPILLWAY_BASE_PATH) || undefined, build: { format: 'file' } } : { output: 'server', adapter: node({ mode: 'standalone' }) }),
  site: process.env.SITE_URL || undefined,
  // SPILLWAY_SITE picks one site of a multisite instance (with SPILLWAY_TOKEN); the site key is not a secret.
  integrations: [spillway(process.env.SPILLWAY_SITE ? { site: process.env.SPILLWAY_SITE } : {}), ...(STATIC ? [staticMedia] : [serverRoutes])],
});

/**
 * A static build reads every page from Spillway while it builds, so it stops at once, with the reason, when it cannot;
 * and it names the settings only a server uses.
 */
async function checkStaticBuild() {
  const url = (process.env.SPILLWAY_URL || 'http://localhost:3000').replace(/\/+$/, '');
  if (process.env.SPILLWAY_SITE) {
    throw new Error("Static output: SPILLWAY_SITE needs SPILLWAY_TOKEN, which a static build does not use. Set SPILLWAY_URL to the site's own address instead.");
  }
  try {
    // A locked site's host gives the build a short-lived lock pass in SPILLWAY_LOCK_PASS; every read sends it.
    const lock = process.env.SPILLWAY_LOCK_PASS ? { 'x-spillway-lock-pass': process.env.SPILLWAY_LOCK_PASS } : {};
    const res = await fetch(`${url}/api/public/site`, { headers: { accept: 'application/json', ...lock }, signal: AbortSignal.timeout(15_000) });
    if (res.status === 401) throw new Error(`it answered 401: the site is locked (Site settings → Site lock)${process.env.SPILLWAY_LOCK_PASS ? ' and the lock pass was refused' : '; a static build of a locked site needs a lock pass in SPILLWAY_LOCK_PASS'}`);
    if (!res.ok) throw new Error(`it answered ${res.status}`);
  } catch (err) {
    throw new Error(`Static output: the build reads every page from Spillway, and ${url} could not be read (${err instanceof Error ? err.message : String(err)}). Check SPILLWAY_URL.`);
  }
  if (process.env.SPILLWAY_TOKEN) console.warn('[spillway] static output: SPILLWAY_TOKEN is not used. The build reads what Spillway shows a visitor; previews need server output.');
  if (process.env.SPILLWAY_MEMBERS_CLIENT_ID) console.warn('[spillway] static output: SPILLWAY_MEMBERS_CLIENT_ID is not used. Members sign in on the Spillway site; signing in here needs server output.');
}
