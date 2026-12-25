import { createCipheriv, createDecipheriv, createHash, hkdfSync, randomBytes } from 'node:crypto';

/**
 * Signing in with Google. This is all the server ever does, and it never sees a
 * planner: it swaps Google's slip for a permission, hands the browser a pass that
 * is good for an hour, and keeps nothing. What has to last is sealed in a cookie
 * that only this server can open and no script on the page can read. The planner
 * itself goes straight from the browser to the person's own Google Drive.
 */
export const SCOPE = 'https://www.googleapis.com/auth/drive.appdata';
const given = process.env.VERCEL ? undefined : process.env.DHD_GOOGLE;
export const DOOR = given ? `${given}/auth` : 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN = given ? `${given}/token` : 'https://oauth2.googleapis.com/token';

export const id = () => process.env.GOOGLE_CLIENT_ID ?? '';
const secret = () => process.env.GOOGLE_CLIENT_SECRET ?? '';

/** Holds the visit to Google together: which one it was, and the proof that it was ours. */
export const VISIT = 'appledhd_visit';
/** The lasting permission, sealed. */
export const KEEP = 'appledhd_google';
/** Says to the page that there is one, and nothing else. */
export const MARK = 'appledhd_in';
const YEAR = 400 * 86400;

export const any = () => randomBytes(32).toString('base64url');
export const digest = (s: string) => createHash('sha256').update(s).digest('base64url');

const lock = () => Buffer.from(hkdfSync('sha256', secret(), 'appledhd', 'the sign-in cookie', 32));
export function seal(what: unknown): string {
  const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', lock(), iv);
  const body = Buffer.concat([c.update(JSON.stringify(what), 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]).toString('base64url');
}
export function unseal<T>(text: string | undefined): T | null {
  if (!text) return null;
  try {
    const b = Buffer.from(text, 'base64url'), d = createDecipheriv('aes-256-gcm', lock(), b.subarray(0, 12), { authTagLength: 16 });
    d.setAuthTag(b.subarray(12, 28));
    return JSON.parse(Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8')) as T;
  } catch {
    return null;
  }
}

export function cookieOf(request: Request, name: string): string | undefined {
  const found = (request.headers.get('cookie') ?? '').split('; ').find(c => c.startsWith(`${name}=`));
  return found?.slice(name.length + 1);
}
export const visitCookie = (value: string) => `${VISIT}=${value}; Path=/api/google; Max-Age=${value ? 600 : 0}; HttpOnly; Secure; SameSite=Lax`;
export const keepCookie = (value: string) => `${KEEP}=${value}; Path=/api/google; Max-Age=${value ? YEAR : 0}; HttpOnly; Secure; SameSite=Strict`;
export const markCookie = (on: boolean) => `${MARK}=${on ? 1 : ''}; Path=/; Max-Age=${on ? YEAR : 0}; Secure; SameSite=Lax`;

/** The address the visitor is at. What the server calls itself may be another name for the same place, where the cookie would be missing. */
export function originOf(request: Request): string {
  const h = request.headers, own = new URL(request.url);
  return `${h.get('x-forwarded-proto')?.split(',')[0] ?? own.protocol.slice(0, -1)}://${h.get('x-forwarded-host') ?? h.get('host') ?? own.host}`;
}

/** Nothing of this may stay in a cache or travel on in the address of the page before. */
export function reply(status: number, body: unknown, more: { cookies?: string[]; to?: string } = {}): Response {
  const headers = new Headers({ 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' });
  more.cookies?.forEach(c => headers.append('Set-Cookie', c));
  if (more.to) headers.set('Location', more.to);
  else headers.set('Content-Type', 'application/json');
  return new Response(more.to ? null : JSON.stringify(body), { status, headers });
}
/** Only our own page may ask for a pass. The cookie already stays at home on requests from elsewhere; this says it once more. */
export const ours = (request: Request) => ['same-origin', null].includes(request.headers.get('sec-fetch-site')) && request.headers.get('x-appledhd') === '1';

export interface Tokens { access_token?: string; refresh_token?: string; expires_in?: number; scope?: string; id_token?: string; error?: string }
export async function ask(form: Record<string, string>): Promise<{ status: number; is: Tokens }> {
  const r = await fetch(TOKEN, { method: 'POST', body: new URLSearchParams({ ...form, client_id: id(), client_secret: secret() }), cache: 'no-store', signal: AbortSignal.timeout(15000) });
  return { status: r.status, is: (await r.json().catch(() => ({}))) as Tokens };
}
/** Straight from Google over a safe line, so the address in it needs no further proof. */
export function mailOf(token: string | undefined): string {
  try {
    return String((JSON.parse(Buffer.from((token ?? '').split('.')[1], 'base64url').toString('utf8')) as { email?: string }).email ?? '');
  } catch {
    return '';
  }
}
