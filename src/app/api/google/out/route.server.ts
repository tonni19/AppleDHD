import { keepCookie, markCookie, ours, reply } from '@/server/google';

/** Forgets the permission on this device. Google is not told: it would take it back from all of them. */
export async function POST(request: Request) {
  return ours(request) ? reply(200, {}, { cookies: [keepCookie(''), markCookie(false)] }) : reply(403, {});
}
