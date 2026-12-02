/**
 * Members (README.md, Members): sign-in through the Spillway site's OpenID Connect provider, with this front end registered
 * under Site settings → Accounts → Front ends. On while SPILLWAY_MEMBERS_CLIENT_ID and MEMBER_SESSION_SECRET are set.
 *
 * The session is one cookie, sealed with MEMBER_SESSION_SECRET and HttpOnly. src/middleware.ts reads it (refreshing it when
 * its access token is about to expire) into `Astro.locals.member`; a member's pages read Spillway with their own access token,
 * never through the shared cache, so members-only pages render for them.
 */
import type { AstroCookies } from 'astro';
import { client } from 'spillway:client';
import { SpillwayError, type PublicRender } from '@spillway-cms/client';
import { MEMBER_SESSION_MAX_AGE, createMemberAuth, memberClient, memberCookieNames, memberCookieOptions, type MemberAuth, type MemberSession } from '@spillway-cms/client/members';
import { SITE_URL } from './spillway';

const SPILLWAY_URL = (process.env.SPILLWAY_URL || 'http://localhost:3000').replace(/\/+$/, '');

export const members: MemberAuth | null =
  process.env.SPILLWAY_MEMBERS_CLIENT_ID && process.env.MEMBER_SESSION_SECRET
    ? createMemberAuth({
        issuer: SPILLWAY_URL,
        clientId: process.env.SPILLWAY_MEMBERS_CLIENT_ID,
        clientSecret: process.env.SPILLWAY_MEMBERS_CLIENT_SECRET || undefined,
        redirectUri: `${SITE_URL}/auth/callback`,
        postLogoutRedirectUri: `${SITE_URL}/`,
        secret: process.env.MEMBER_SESSION_SECRET,
      })
    : null;

export const secureCookies = SITE_URL.startsWith('https://');
/** The cookies' names: `__Host-` prefixed over https, so no other site, not even a sibling subdomain, can plant one. */
export const { session: SESSION_COOKIE, flow: FLOW_COOKIE } = memberCookieNames(secureCookies);
export const cookieOptions = (maxAge: number) => memberCookieOptions(maxAge, secureCookies);

/** The member signed in on this request (refreshed and the cookie set again when due), or null. */
export async function readMember(cookies: AstroCookies): Promise<MemberSession | null> {
  const raw = cookies.get(SESSION_COOKIE)?.value;
  if (!members || !raw) return null;
  const current = await members.session(raw).catch(() => undefined);
  if (current === undefined) return null; // Spillway did not answer: a visitor for now, the cookie stays
  if (!current) {
    cookies.delete(SESSION_COOKIE, { path: '/', secure: secureCookies });
    return null;
  }
  if (current.refreshed) cookies.set(SESSION_COOKIE, current.sessionCookie, cookieOptions(MEMBER_SESSION_MAX_AGE));
  return current.session;
}

/**
 * A page as the member sees it, never cached: the page; 'members' when it needs a sign-in; 'forbidden' when it is for other
 * members; null when there is none.
 */
export async function loadMemberPage(member: MemberSession | null, path: string, params: Record<string, string>): Promise<PublicRender | 'members' | 'forbidden' | null> {
  try {
    return await (member ? memberClient(client, member) : client.with({ token: undefined, site: undefined })).render(path, { params });
  } catch (err) {
    if (err instanceof SpillwayError && err.code === 'members_only') return err.status === 403 ? 'forbidden' : 'members';
    // The sign-in ended at Spillway (signed out, removed, deactivated): treated as a visitor until the session is cleared.
    if (err instanceof SpillwayError && err.code === 'invalid_token') return 'members';
    if (err instanceof SpillwayError && err.status === 404) return null;
    throw err;
  }
}
