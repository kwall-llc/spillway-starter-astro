# spillway-starter-astro

An Astro front end on a [Spillway CMS](https://spillwaycms.com) site, made with `create-spillway`. Editors keep working in Spillway's admin; this site renders the published pages with Spillway's own block library on the server, keeps them in memory and drops them the moment a webhook says they changed.

## Set up

1. Install and start it. `npm ci` installs the exact versions `package-lock.json` pins, the ones this starter was tested with; `npm install` when you add or update a package. The lockfile is npm's: pnpm, yarn or bun would resolve fresh versions without the pinning. The `overrides` in `package.json` give `svgo`, which Astro brings, current versions of `css-select` and `css-what` without known advisories; remove them once `svgo` asks for `css-select` 7 and `css-what` 8.1 itself.

   ```bash
   npm ci
   npm run dev        # http://localhost:4321
   ```

2. Check `.env` (written for you; `.env.example` explains every value). `SPILLWAY_URL` is your Spillway site's address. The webhook and preview secrets were generated for you; keep the file out of version control.
3. In Spillway, under **Site settings → Notifications**, add a rule with the channel **Webhook** for each of the events published, unpublished, deleted, menu changed, redirects changed, site settings changed and brand published (`entity.published`, `entity.unpublished`, `entity.deleted`, `menu.updated`, `redirects.updated`, `site.updated`, `brand.published`), all pointing at `https://<this front end>/api/revalidate` with the secret `SPILLWAY_WEBHOOK_SECRET`. **Test send** on a rule should show as delivered in the **Outbox** below the rules. If you gave `create-spillway` the address this front end will have (`--deploy-url`) and a token with `site.settings`, it added these rules for you; check them there.
4. For draft previews, create an API token under the account menu → **API tokens** with `content.view_drafts` and set it as `SPILLWAY_TOKEN`. Release share links work without it. Previews need `SPILLWAY_PREVIEW_SECRET`.

## What is in it

| File | What it does |
| --- | --- |
| `astro.config.mjs` | Server output on the Node adapter (or static output, below), the `spillway()` integration (the `spillway:client` module), the routes in `src/server-routes/`, and with static output the copy of the media into `dist/media` |
| `src/lib/output.ts` | Server or static output (`SPILLWAY_OUTPUT`), the base path, and `href()` for links with static output |
| `src/lib/spillway.ts` | Pages, the site settings, the brand, menus and redirects read through the cache; canonical links on `SITE_URL`; the signed preview cookie |
| `src/lib/cache.ts` | The in-memory cache, tagged with Spillway's cache tags and the path; `SPILLWAY_CACHE_SECONDS` bounds it |
| `src/pages/[...path].astro` | Every path: the page's blocks (with the query string for exposed filters and pagers), the search page at `/search`, or a 404 |
| `src/layouts/Layout.astro` | The head from the page's SEO data (title, description, canonical, hreflang, Open Graph, JSON-LD), the brand, the block stylesheet, the `main` and `footer` menus, the language switcher, the preview bar |
| `src/server-routes/api/search/suggest.ts`, `public/spillway-suggest.js` | Search suggestions while visitors type |
| `src/middleware.ts` | Spillway's redirects (301 and 302), before any page |
| `src/server-routes/api/revalidate.ts` | The webhook target: verifies `X-Spillway-Signature` and purges the paths and tags the event touched (`affectedByWebhook`) |
| `src/server-routes/api/preview/index.ts`, `exit.ts` | Starts a preview from a release share link or `?preview=1&secret=`, and ends it |
| `src/pages/sitemap.xml.ts`, `robots.txt.ts` | `/sitemap.xml` from the published paths, without pages hidden from search engines, `/robots.txt` |
| `src/lib/static-paths.ts`, `public/spillway-search.js` | Static output only: the paths to write, and the search results read in the browser |
| `scripts/brand.mjs` | Writes the brand stylesheet (`src/styles/spillway-brand.css`) with `@spillway-cms/brand`; runs before every build |

Forms post straight to Spillway (the public form endpoint accepts posts from other origins) and media load from it.

## Search

`/search` (and `/es/search` and so on, on a site with several languages) is the search page: the published pages that match, ten a page, read from Spillway's search without `SPILLWAY_TOKEN`, so drafts never show. Spillway's Search block sends visitors there. While visitors type, `public/spillway-suggest.js` suggests pages from this site's `/api/search/suggest`, unless suggestions are off under **Site settings → Search**.

## Languages

On a site with more than one language (**Site settings → Languages**), every language but the default lives under its prefix (`/es/about`), as on Spillway, and the header has a language switcher: each language links to the translation of the page, or to that language's home page when the page has none. The `<html lang>`, the menus and the search page follow the page's language. The links come from `languageLinks` in `@spillway-cms/client` (`src/lib/spillway.ts`).

## Members

Members of the Spillway site sign in on this front end through the site's own OpenID Connect provider, and see the pages only members (or members of their groups) may see. Sign-up, password resets and two-step sign-in stay on Spillway's account pages, which send the member back here.

1. In Spillway, turn on accounts (Site settings → Accounts) and, under **Front ends**, add this front end: a public front end, with `<SITE_URL>/auth/callback` as its redirect URI and `<SITE_URL>/` as its post-logout redirect URI (`http://localhost:4321/auth/callback` and `http://localhost:4321/` while you develop). A confidential front end also gets a secret, shown once.
2. Set `SPILLWAY_MEMBERS_CLIENT_ID` (and `SPILLWAY_MEMBERS_CLIENT_SECRET` for a confidential front end) in the env file. `MEMBER_SESSION_SECRET` seals the session cookie; create-spillway wrote a random one. `SPILLWAY_URL` must be the site's own address, the provider's issuer.
3. Restart. The header has **Sign in**; a members-only page asks visitors to sign in, and shows a member what Spillway shows them.

A redirect from or to a members-only page is in Spillway's list only for those who may see it. A signed-in member who follows such an old link is sent on: when there is no page at the address, their list is read with their own access token, and never cached. A visitor gets the not-found page, unless `SPILLWAY_TOKEN` has the permission `content.view_members`; then they are sent on, and the page asks them to sign in.

The session is one `HttpOnly` cookie, sealed with `MEMBER_SESSION_SECRET`, holding the member's tokens; the browser cannot read it, and over https it is named `__Host-spillway_member`, so no other site, not even a sibling subdomain, can plant one. `src/middleware.ts` reads the session into `Astro.locals.member` (refreshing it when its access token is about to expire), and a member's pages are read with their own access token, never through the cache. The routes are `src/server-routes/auth/login.ts`, `callback.ts` and `logout.ts`; `src/lib/members.ts` holds the rest. Sign out ends the sign-in at Spillway too. The flow is `@spillway-cms/client/members`: the authorization code flow with PKCE, `state` and `nonce`, and the ID token checked against the site's keys, with no other dependency.

## Previews

- **A release share link**: `/api/preview?path=/about&release=<release id>&token=<share token>`. Spillway checks the token.
- **The latest drafts**: `/api/preview?path=/about&preview=1&secret=<SPILLWAY_PREVIEW_SECRET>`, read through `SPILLWAY_TOKEN`.

Both set the preview cookie (a draft preview's is signed with `SPILLWAY_PREVIEW_SECRET` and lasts an hour, so a cookie written by hand opens nothing; Spillway checks a share link on every request), and show the preview bar; **Exit preview** (`/api/preview/exit`) ends it. Preview pages are never cached.

## The brand

`src/styles/spillway-brand.css` holds the brand as Spillway publishes it (colors, fonts, type scale, spacing as `--sw-*` variables). `npm run brand` refreshes it, and every build does. When someone publishes a brand change, the `brand.published` webhook purges the cache and the layout uses the new brand until the next build writes it; set `DEPLOY_HOOK_URL` to have that webhook start the build.

With Tailwind v4, add `@tailwindcss/vite`, write `brandStylesheet(brand, { tailwind: 'v4' })` in `scripts/brand.mjs` and import `spillway-brand.css` after `@import "tailwindcss";`: `bg-primary`, `text-primary-700`, `font-heading` and `rounded-brand` then follow the brand.

## Deploy

```bash
npm run build
npm start          # node dist/server/entry.mjs with .env loaded; PORT and HOST set the address
```

Run it on any host with Node 22 (a container, Fly.io, Render, a VM) with the variables from `.env.example` and `SITE_URL` the public address, then point the webhook rules at it. The cache lives in the server process: with several instances or a CDN in front, purge those in `src/server-routes/api/revalidate.ts` too (`affected.tags` are the tags Spillway sends as `Cache-Tag`). For a serverless host, swap `@astrojs/node` for that host's adapter.

## Static output

With `SPILLWAY_OUTPUT=static`, `npm run build` writes plain files to `dist/` (Astro's static output, without the Node adapter) for a host that only serves files, such as a host that builds the front end and publishes what the build writes:

```bash
SPILLWAY_OUTPUT=static SPILLWAY_BASE_PATH=/site npm run build   # SPILLWAY_BASE_PATH is optional
npx serve dist                                                   # look at it locally
```

Every page is read from Spillway while it builds, as a visitor sees it: one file for each published path (`about.html`, `es/about.html`), for each redirect in Spillway (a page that sends the browser on), for each language's search page, and `404.html` for the rest (`src/lib/static-paths.ts`). The files stay as the build wrote them: there is no server to answer a webhook, and no time after which a page is read again. A page published, changed, unpublished or deleted later, and a change of who may see a page, show with the next build. So let every change start one: point all the webhook rules at your host's deploy hook instead of `/api/revalidate`. Where a change should show within seconds, use server output. The build stops with the reason when Spillway cannot be read, rather than writing a site without pages. It does not use `SPILLWAY_TOKEN`, and `SPILLWAY_SITE` needs it, so set `SPILLWAY_URL` to the site's own address. A locked site (Site settings → Site lock) answers a build only with a lock pass, a short-lived credential that reads the public API and media as a visitor of the open site would and nothing else: Spillway's hosted front ends give each build one in `SPILLWAY_LOCK_PASS`, and every read of the build sends it. Elsewhere, a person with Site settings can make one with `POST /api/site/lock/passes`.

What changes:

- **The routes in `src/server-routes/` are left out**, since they need a server: `/api/revalidate`, `/api/preview`, `/api/search/suggest` and the sign-in routes under `/auth`. `astro.config.mjs` adds them with server output only; put routes of your own that need a server there too, and list them in it. `src/middleware.ts` does nothing while the pages are written.
- **`SPILLWAY_BASE_PATH`**: the path the site is served under (`/site`). Astro's `base` puts it on its own files; `href()` in `src/lib/output.ts` and `renderPage(page, { links })` put it on the menus, the language switcher and the links in Spillway's blocks. `SITE_URL` is the address with or without it.
- **Forms post to Spillway**, as with server output; `renderPage(page, { links })` also points any link to Spillway's own paths (`/account`, `/media`) at `SPILLWAY_URL`. Spillway answers those posts from any origin. With `SPILLWAY_FORMS=same-origin` the forms post to this front end's own `/api/forms/<key>/submit` instead, for a host that forwards those posts to the site: Spillway's hosted front ends set it for every build, and their edge forwards the posts (a locked site's too, for a visitor who entered its password). A CAPTCHA's site key (Site settings → Forms) must list the front end's hostname as well as the site's: Cloudflare Turnstile, hCaptcha and reCAPTCHA refuse a widget on a hostname their key does not name.
- **Media are copied into the build.** Once every page is written, the `spillway-static-media` integration in `astro.config.mjs` (`astro:build:done`) fetches each image, file and font the pages use from Spillway once (with the lock pass, when there is one, and only from `SPILLWAY_URL`), saves it under `dist/media/<id>/<file>` (a resized copy under `dist/media/<id>/_<size>/<file>`) and points the pages at the copy, under the base path. The front end then serves its own media, so they show on a locked site too, behind the front end's own password. Only passive types are copied (PNG, JPEG, GIF, WebP and AVIF images, MP4 and WebM video, sound, PDF and fonts), each named with the extension of the type Spillway sent, and SVG images of up to 1 MB once they are cleaned (scripts, links and references to other hosts taken out); anything else (an SVG that cannot be cleaned, HTML, XML, scripts, stylesheets, other files), a file over `SPILLWAY_STATIC_MEDIA_MAX_MB` (50), files past the run's budgets (`SPILLWAY_STATIC_MEDIA_MAX_TOTAL_MB`, 500 in all; `SPILLWAY_STATIC_MEDIA_MAX_FILES`, 2,000; `SPILLWAY_STATIC_MEDIA_DEADLINE_SECONDS`, 900) and one Spillway does not serve stay at Spillway's address, with a warning in the build log. `SPILLWAY_STATIC_MEDIA=remote` keeps every one at Spillway's address. A changed image appears with the next build.
- **Search runs in the browser.** `public/spillway-suggest.js` asks Spillway's public `GET /api/search/suggest` for suggestions, and `public/spillway-search.js` shows the results on the search page from `GET /api/search`; Spillway lets any origin read both, and they show published pages only. Without JavaScript, the search page links to the search on the Spillway site.
- **Members sign in on the Spillway site.** Members-only pages are not in the build (the public API leaves them out). On a site with accounts on (Site settings → Accounts), the header links **Sign in** and **Account** to the site's own account pages, and a members-only page links to the site's sign-in, which returns to that page on the site.
- **Blocks that read the address** (a Collection's filters and pager, a calendar's month) show their first view: a file is the same for every query string.
- **Previews stay with Spillway**: the admin's Preview and release share links show Spillway's own render.

See [the headless docs](https://github.com/kwall-llc/spillway-cms/blob/main/docs/adapters.md) for the API and the adapters.
