// Writes the Spillway site's published brand (GET /api/public/brand) into the project with @spillway-cms/brand: the
// stylesheet with the --sw-* variables and fonts, and its version (the layout compares it with the live brand).
// Runs before every build (prebuild) and by hand with `npm run brand`. When Spillway cannot be reached it keeps the files
// it has, so a build never fails for it.
//
// Using Tailwind v4? Write brandStylesheet(brand, { tailwind: 'v4' }) below and import this file after
// @import "tailwindcss"; then bg-primary, text-primary-700, font-heading and rounded-brand follow the brand.
import fs from 'node:fs';
import { brandStylesheet, fetchBrand } from '@spillway-cms/brand';

const CSS = 'src/styles/spillway-brand.css';
const JSON_FILE = 'src/styles/spillway-brand.json';

for (const file of ['.env']) {
  try {
    process.loadEnvFile(file); // never overrides a variable that is already set
  } catch {
    // no such file
  }
}

const url = process.env.SPILLWAY_URL;
if (!url) {
  console.warn(`[brand] SPILLWAY_URL is not set; keeping ${CSS}`);
} else {
  try {
    const site = process.env.SPILLWAY_SITE ? { site: process.env.SPILLWAY_SITE, token: process.env.SPILLWAY_TOKEN } : {};
    // A host building a locked site's front end gives the build a short-lived lock pass (SPILLWAY_LOCK_PASS).
    const brand = await fetchBrand(url, { ...site, ...(process.env.SPILLWAY_LOCK_PASS ? { headers: { 'x-spillway-lock-pass': process.env.SPILLWAY_LOCK_PASS } } : {}), requestInit: { signal: AbortSignal.timeout(15_000) } });
    const css = brandStylesheet(brand);
    if (fs.existsSync(CSS) && fs.readFileSync(CSS, 'utf8') === css) {
      console.log(`[brand] version ${brand.version} unchanged`);
    } else {
      fs.writeFileSync(CSS, css);
      fs.writeFileSync(JSON_FILE, JSON.stringify({ version: brand.version }, null, 2) + '\n');
      console.log(`[brand] version ${brand.version} written to ${CSS}`);
    }
  } catch (err) {
    console.warn(`[brand] could not fetch the brand from ${url} (${err instanceof Error ? err.message : err}); keeping ${CSS}`);
  }
}
