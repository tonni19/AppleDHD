import { ask, cookieOf, KEEP, keepCookie, markCookie, ours, reply, unseal } from '@/server/google';

/** A pass for the person's own Drive that is good for an hour. */
export async function POST(request: Request) {
  if (!ours(request)) return reply(403, {});
  const kept = unseal<{ key: string; email: string }>(cookieOf(request, KEEP));
  const ended = () => reply(401, {}, { cookies: [keepCookie(''), markCookie(false)] });
  if (!kept) return ended();
  try {
    const { status, is } = await ask({ grant_type: 'refresh_token', refresh_token: kept.key });
    if (status === 200 && is.access_token) return reply(200, { pass: is.access_token, lasts: is.expires_in ?? 0, email: kept.email });
    return is.error === 'invalid_grant' ? ended() : reply(502, {});
  } catch {
    return reply(502, {});
  }
}
