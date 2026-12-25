import { any, digest, DOOR, id, originOf, reply, SCOPE, seal, visitCookie } from '@/server/google';

/** Off to Google's own page. */
export async function GET(request: Request) {
  const mark = any(), check = any(), origin = originOf(request);
  if (!id()) return reply(302, null, { to: `${origin}/?sync=off` });
  const to = new URL(DOOR);
  to.search = new URLSearchParams({
    client_id: id(), redirect_uri: `${origin}/api/google/back`, response_type: 'code', scope: `openid email ${SCOPE}`,
    state: mark, code_challenge: digest(check), code_challenge_method: 'S256',
    // Asked every time: only then does Google give a permission that lasts.
    access_type: 'offline', prompt: 'consent',
  }).toString();
  return reply(302, null, { to: to.toString(), cookies: [visitCookie(seal({ mark, check }))] });
}
