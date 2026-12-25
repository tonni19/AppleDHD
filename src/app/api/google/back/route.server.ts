import { ask, cookieOf, keepCookie, mailOf, markCookie, originOf, reply, SCOPE, seal, unseal, VISIT, visitCookie } from '@/server/google';

/** And back again, with a slip that is good for one permission. */
export async function GET(request: Request) {
  const origin = originOf(request), q = new URL(request.url).searchParams, over = visitCookie('');
  const home = (how: string, cookies: string[] = []) => reply(302, null, { to: `${origin}/?sync=${how}`, cookies: [over, ...cookies] });
  const visit = unseal<{ mark: string; check: string }>(cookieOf(request, VISIT)), code = q.get('code');
  if (!visit || q.get('state') !== visit.mark || !code) return home('no');
  try {
    const { status, is } = await ask({ grant_type: 'authorization_code', code, code_verifier: visit.check, redirect_uri: `${origin}/api/google/back` });
    if (status !== 200) return home('failed');
    if (!(is.scope ?? '').split(' ').includes(SCOPE)) return home('box');
    if (!is.refresh_token) return home('failed');
    return home('in', [keepCookie(seal({ key: is.refresh_token, email: mailOf(is.id_token) })), markCookie(true)]);
  } catch {
    return home('failed');
  }
}
