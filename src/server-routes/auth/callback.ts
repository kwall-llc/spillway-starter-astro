/** GET /auth/callback: the code from the Spillway site becomes the member's session cookie (README.md, Members). */
import type { APIRoute } from 'astro';
import { MEMBER_SESSION_MAX_AGE, MemberAuthError } from '@spillway-cms/client/members';
import { cookieOptions, members, SESSION_COOKIE, FLOW_COOKIE, secureCookies } from '../../lib/members';

export const GET: APIRoute = async ({ request, cookies, redirect }) => {
  if (!members) return new Response('Members are not set up on this site.', { status: 404 });
  try {
    const { sessionCookie, returnTo } = await members.callback(request.url, cookies.get(FLOW_COOKIE)?.value);
    cookies.set(SESSION_COOKIE, sessionCookie, cookieOptions(MEMBER_SESSION_MAX_AGE));
    cookies.delete(FLOW_COOKIE, { path: '/', secure: secureCookies });
    return redirect(returnTo, 303);
  } catch (err) {
    const message = err instanceof MemberAuthError ? err.message : 'Signing in did not work. Try again.';
    return new Response(`<!doctype html><title>Sign in</title><p>${message.replace(/[<&]/g, '')}</p><p><a href="/auth/login">Sign in again</a></p>`, { status: 400, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
  }
};
