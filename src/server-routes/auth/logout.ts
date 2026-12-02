/** POST /auth/logout (a form on this site): the sign-in ends at Spillway too, which sends the browser back here. */
import type { APIRoute } from 'astro';

import { members, SESSION_COOKIE, secureCookies } from '../../lib/members';

export const POST: APIRoute = async ({ request, url, cookies, locals, redirect }) => {
  const origin = request.headers.get('origin');
  if (origin && origin !== url.origin) return new Response('Not allowed', { status: 403 });
  const to = members ? await members.signOut(locals.member ?? null) : '/';
  cookies.delete(SESSION_COOKIE, { path: '/', secure: secureCookies });
  return redirect(to, 303);
};
