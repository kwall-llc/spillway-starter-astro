/** GET /auth/login?returnTo=/path: off to the Spillway site's sign-in, coming back to /auth/callback (README.md, Members). */
import type { APIRoute } from 'astro';
import { MEMBER_FLOW_MAX_AGE } from '@spillway-cms/client/members';
import { cookieOptions, members, FLOW_COOKIE } from '../../lib/members';

export const GET: APIRoute = async ({ url, cookies, redirect }) => {
  if (!members) return new Response('Members are not set up on this site.', { status: 404 });
  const { url: to, flowCookie } = await members.signIn({ returnTo: url.searchParams.get('returnTo') ?? '/' });
  cookies.set(FLOW_COOKIE, flowCookie, cookieOptions(MEMBER_FLOW_MAX_AGE));
  return redirect(to, 302);
};
