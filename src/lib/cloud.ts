import { KEY, serialise } from './persist';
import { build, type Entries, flatten, type Flat, join, merge, same, stamp, type SyncState } from './sync';
import type { PersistedData } from './types';
import { uid } from './uid';

/**
 * The same planner on every device a person signs in on. It goes from this browser
 * straight to their own Google Drive, into the folder Drive keeps for this app: each
 * device has one file there with all it knows, and reads the files of the others.
 */
export interface Device { id: string; name: string; seen: number; here: boolean }
export interface CloudView {
  can: boolean;
  on: boolean;
  at: 'out' | 'busy' | 'good' | 'failed';
  /** Why the last round came to nothing, or why it stopped. */
  why: string;
  email: string;
  last: number | null;
  devices: Device[];
}
/** What the planner's own store does for this. */
export interface Held {
  now: () => PersistedData;
  /** What another window of the same browser saved in the meantime, taken on first. */
  fresh: () => PersistedData;
  /** Puts what came from another device in its place and saves it. False when it could not be saved. */
  take: (next: PersistedData) => Promise<boolean>;
  /** Saves what is still waiting. */
  settle: () => Promise<boolean>;
  touched: () => number;
}

const NOTES = 'appledhd.sync';
const AGAIN = 'google wants you to sign in again';
const LATER = 'google could not be reached. it is tried again by itself';
const DAY = 86400000;
export const OFF: CloudView = { can: false, on: false, at: 'out', why: '', email: '', last: null, devices: [] };

interface Notes { email: string; file: string; sent: number; owed: boolean; on: boolean; again: boolean; seen: Record<string, string>; state: SyncState }
interface Remote { id: string; name: string; at: string }
/** Google said no. `ended`: only signing in again helps. */
class Refused extends Error {
  readonly ended: boolean;
  constructor(why: string, ended = false) { super(why); this.ended = ended; }
}
const wait = (ms: number) => new Promise<void>(done => setTimeout(done, ms));
const pipe = async (b: BufferSource, through: CompressionStream | DecompressionStream) => new Response(new Blob([b]).stream().pipeThrough(through)).arrayBuffer();

function deviceName(): string {
  const a = navigator.userAgent;
  const on = /iPhone/.test(a) ? 'iphone' : /iPad/.test(a) || (/Macintosh/.test(a) && navigator.maxTouchPoints > 1) ? 'ipad' : /Android/.test(a) ? 'android' : /Windows/.test(a) ? 'windows' : /Mac/.test(a) ? 'mac' : /CrOS/.test(a) ? 'chromebook' : 'linux';
  const by = /Edg/.test(a) ? 'edge' : /OPR|Opera/.test(a) ? 'opera' : /Firefox|FxiOS/.test(a) ? 'firefox' : /Chrome|CriOS/.test(a) ? 'chrome' : /Safari/.test(a) ? 'safari' : 'a browser';
  return `${by} on ${on}`;
}

export class Cloud {
  private view: CloudView = { ...OFF, can: true };
  private readonly watchers = new Set<() => void>();
  private notes: Notes | null = null;
  private shadow: Flat = {};
  private pass = { text: '', until: 0 };
  private soon: ReturnType<typeof setTimeout> | undefined;
  private often: ReturnType<typeof setInterval> | undefined;
  private busy = false;
  private more = false;
  private taking = false;
  private missed = 0;
  private looked = 0;
  /** The notes were put down by this window at least once. */
  private kept = false;
  private readonly held: Held;
  private readonly say: (text: string) => void;
  private readonly drive: string;

  constructor(held: Held, say: (text: string) => void, drive: string) {
    this.held = held;
    this.say = say;
    this.drive = drive;
  }

  subscribe = (f: () => void) => { this.watchers.add(f); return () => { this.watchers.delete(f); }; };
  snapshot = () => this.view;
  private show(patch: Partial<CloudView>) { this.view = { ...this.view, ...patch }; this.watchers.forEach(f => f()); }

  // ------------------------------------------------------------ what is remembered
  private read(): Notes | null {
    try {
      const n = JSON.parse(localStorage.getItem(NOTES) ?? 'null') as Notes | null;
      return n?.state?.dev && n.state.all ? n : null;
    } catch { return null; }
  }
  /** What is noted down here may never run ahead of the planner that is saved: next time the difference would look like something that was deleted. */
  private async keep() {
    if (!this.notes || !(await this.held.settle())) return;
    try { localStorage.setItem(NOTES, JSON.stringify(this.notes)); this.kept = true; } catch (e) { console.warn('sync:', e); }
  }
  private begin(email: string): Notes {
    const data = this.held.now();
    this.shadow = flatten(data);
    return { email, file: '', sent: 0, owed: false, on: true, again: true, seen: {}, state: join(uid(), data) };
  }
  private marked = () => document.cookie.split('; ').includes('appledhd_in=1');

  /** Once the planner has been read. `back`: how a visit to Google ended, when there was one. `lost`: there was no planner to read. */
  start(back: string | null, lost: boolean) {
    const data = this.held.fresh();
    this.notes = this.read();
    this.kept = this.notes !== null;
    if (this.notes) {
      this.shadow = flatten(build(this.notes.state.all, data));
      // A planner this browser threw away must not look like one in which everything was deleted.
      if (lost) this.notes = { ...this.begin(this.notes.email), state: join(this.notes.state.dev, data), file: this.notes.file };
      if (back === 'in') this.notes.on = true;
    } else if (this.marked()) {
      this.aside(data);
      this.notes = this.begin('');
    }
    const failed = back === 'box' ? "the box for appledhd's own folder in google drive was not ticked, so there is nowhere to keep the planner. try again and tick it"
      : back === 'no' ? 'you were not signed in. nothing was changed' : back === 'failed' ? 'google could not be reached. try again in a moment' : '';
    if (failed) this.say(failed);
    if (!this.notes) { this.show({ why: failed }); return; }
    if (!this.notes.on) { this.show({ at: 'failed', why: failed || AGAIN, email: this.notes.email }); return; }
    this.show({ on: true, at: back === 'in' ? 'busy' : 'good', email: this.notes.email });
    this.run();
    void this.round().then(ok => { if (ok && back === 'in') this.say(this.view.devices.length > 1 ? 'signed in. your devices now share one planner' : 'signed in. do the same on your other devices'); });
  }
  stop = () => { clearTimeout(this.soon); clearInterval(this.often); };
  private aside(data: PersistedData) { try { localStorage.setItem(`${KEY}.before-sync`, serialise(data)); } catch { /* no room for a copy is no reason to stop */ } }

  // ------------------------------------------------------------ the clockwork
  private run() {
    clearInterval(this.often);
    this.often = setInterval(() => {
      const rest = this.missed ? Math.min(600_000, 15_000 * 2 ** this.missed) : 30_000;
      if (document.visibilityState === 'visible' && Date.now() - this.looked > rest) void this.round();
    }, 5000);
  }
  /** Told after every change. */
  changed = () => { if (this.view.on && !this.taking) { clearTimeout(this.soon); this.soon = setTimeout(() => void this.round(), 1200); } };
  /** The page came to the front, or went away. */
  front = (yes: boolean) => {
    if (!this.view.on) return;
    if (yes) { if (Date.now() - this.looked > 8000) void this.round(); return; }
    this.note();
    if (this.notes?.owed) void this.round();
  };
  look = () => { this.show({ at: 'busy' }); void this.round(); };

  /** Notes down what was changed here since the last time. What another window already wrote down is not written down again. */
  private note() {
    const n = this.notes;
    if (!n) return;
    const now = flatten(this.held.now()), was = { ...this.shadow }, { all } = n.state;
    for (const k of Object.keys(now)) if (all[k] && 'v' in all[k] && same(all[k].v, now[k])) was[k] = now[k];
    for (const k of Object.keys(was)) if (!(k in now) && !(all[k] && 'v' in all[k])) delete was[k];
    const next = stamp(n.state, was, now, Date.now());
    this.shadow = now;
    if (next !== n.state) { n.state = next; n.owed = true; }
  }

  /** Once around, in one window at a time: the others wait for their turn and start from what it left. */
  async round(): Promise<boolean> {
    if (!this.view.on) return true;
    if (this.busy) { this.more = true; return false; }
    this.busy = true;
    clearTimeout(this.soon);
    this.looked = Date.now();
    if (this.view.at !== 'good') this.show({ at: 'busy' });
    try {
      let ok: boolean;
      do { this.more = false; ok = navigator.locks ? await navigator.locks.request(NOTES, () => this.once()) : await this.once(); } while (this.more && this.view.on);
      return ok;
    } finally { this.busy = false; }
  }
  private async once(): Promise<boolean> {
    this.held.fresh();
    const theirs = this.read(), mine = this.notes;
    if (theirs && mine && theirs.state.dev === mine.state.dev) this.notes = { ...theirs, state: merge(theirs.state, mine.state.all), owed: theirs.owed || mine.owed };
    const n = this.notes;
    if (!n) return true;
    // Another window signed out in the meantime.
    if (!theirs && this.kept) { this.stop(); this.notes = null; this.kept = false; this.show({ on: false, at: 'out', why: '', email: '', last: null, devices: [] }); return true; }
    try {
      const l = await this.list();
      if (n.email !== this.view.email) this.show({ email: n.email });
      if (n.file && !l.some(f => f.id === n.file) && await this.gone(n.file)) { await this.end('the copy in google drive was deleted, so syncing stopped. your planner is still here'); return true; }
      const came: [Remote, Entries][] = [];
      for (const f of l) if ((f.id !== n.file || n.again) && n.seen[f.id] !== f.at) { const all = await this.get(f.id); if (all) came.push([f, all]); }
      // Not under somebody's hands: a page being written or a task being carried stays as it is until they pause.
      for (let i = 0; came.length && i < 120 && Date.now() - this.held.touched() < 2000; i++) await wait(500);
      this.note();
      for (const [f, all] of came) { n.state = merge(n.state, all); n.seen[f.id] = f.at; }
      if (came.length) { this.note(); await this.take(); }
      n.again = false;
      for (const id of Object.keys(n.seen)) if (!l.some(f => f.id === id)) delete n.seen[id];
      // What came from the others is passed on now and then as well, so nothing hangs on one device's file alone.
      if (n.owed || !n.file || Date.now() - n.sent > DAY) {
        n.owed = false;
        try { await this.put(n); } catch (e) { n.owed = true; throw e; }
        n.sent = Date.now();
      }
      await this.keep();
      this.missed = 0;
      const others = l.filter(f => f.id !== n.file).map(f => ({ id: f.id, name: f.name, seen: Date.parse(f.at) || Date.now(), here: false })).sort((a, b) => b.seen - a.seen);
      this.show({ at: 'good', why: '', last: Date.now(), devices: [{ id: 'here', name: deviceName(), seen: Date.now(), here: true }, ...others] });
      return true;
    } catch (e) {
      console.warn('sync:', e);
      if (e instanceof Refused && e.ended) { n.on = false; this.stop(); this.show({ on: false, at: 'failed', why: AGAIN }); }
      else { this.missed++; this.show({ at: 'failed', why: e instanceof Refused ? e.message : LATER }); }
      await this.keep();
      return false;
    }
  }
  private async take() {
    const n = this.notes!, next = build(n.state.all, this.held.now()), now = flatten(next);
    if (same(now, this.shadow)) return;
    this.taking = true;
    try { this.shadow = now; await this.held.take(next); } finally { this.taking = false; }
  }

  // ------------------------------------------------------------ signing in and out
  /** The page leaves for Google's and comes back; `start` picks it up from there. */
  signIn = () => { this.show({ at: 'busy', why: '' }); void this.held.settle().then(() => { this.aside(this.held.now()); /* a route of ours that leads away from here */ window.open('/api/google/in/', '_self'); }); };
  /** The planner stays, here and in Drive; only this device stops following the others. */
  signOut = async () => { this.note(); if (this.notes?.owed) await this.round(); await this.end(''); };
  /** Takes every device's file out of Drive. The planner stays on the devices, which find theirs gone and stop syncing. */
  remove = async () => {
    this.show({ at: 'busy' });
    try {
      for (const f of await this.list()) await this.call('DELETE', `/drive/v3/files/${f.id}`, { miss: true });
      await this.end('the copy in google drive is deleted. your planner is still here');
    } catch (e) { console.warn('sync:', e); this.show({ at: 'failed', why: 'it could not be deleted now. try again' }); }
  };
  private async end(text: string) {
    this.stop();
    this.notes = null; this.kept = false; this.shadow = {}; this.pass = { text: '', until: 0 };
    try { localStorage.removeItem(NOTES); } catch { /* nothing was kept then */ }
    await fetch('/api/google/out/', { method: 'POST', headers: { 'x-appledhd': '1' } }).catch(() => undefined);
    this.show({ on: false, at: 'out', why: text, email: '', last: null, devices: [] });
    if (text) this.say(text);
  }

  // ------------------------------------------------------------ talking to Google
  private async permission(fresh: boolean): Promise<string> {
    if (!fresh && this.pass.text && this.pass.until > Date.now() + 60_000) return this.pass.text;
    const r = await fetch('/api/google/pass/', { method: 'POST', headers: { 'x-appledhd': '1' }, cache: 'no-store' });
    if (r.status === 401) throw new Refused(AGAIN, true);
    if (!r.ok) throw new Error(`the sign-in answered ${r.status}`);
    const is = await r.json() as { pass: string; lasts: number; email: string }, n = this.notes;
    this.pass = { text: is.pass, until: Date.now() + is.lasts * 1000 };
    // Somebody else signed in here: this device joins them with the planner it has, as a new one.
    if (n && n.email && n.email !== is.email) Object.assign(n, this.begin(is.email)); else if (n) n.email = is.email;
    return this.pass.text;
  }
  private async call(how: string, at: string, o: { body?: BodyInit; kind?: string; miss?: boolean } = {}): Promise<Response> {
    for (let i = 0; ; i++) {
      const headers: Record<string, string> = { Authorization: `Bearer ${await this.permission(i > 0)}` };
      if (o.body) headers['Content-Type'] = o.kind ?? 'application/octet-stream';
      const r = await fetch(this.drive + at, { method: how, headers, body: o.body, cache: 'no-store' });
      if (r.ok || (o.miss && r.status === 404)) return r;
      if (r.status === 401) { if (i === 0) continue; throw new Refused(AGAIN, true); }
      if ((await r.text()).includes('storageQuotaExceeded')) throw new Refused('your google drive is full, so changes wait here until there is room');
      throw new Error(`drive answered ${r.status} to ${how}`);
    }
  }
  private async list(): Promise<Remote[]> {
    const l: Remote[] = [];
    let page: string | undefined;
    do {
      const q = new URLSearchParams({ spaces: 'appDataFolder', pageSize: '100', q: "name contains 'appledhd-' and trashed = false", fields: 'nextPageToken,files(id,name,description,modifiedTime)', ...(page ? { pageToken: page } : {}) });
      const is = await (await this.call('GET', `/drive/v3/files?${q}`)).json() as { files?: { id: string; description?: string; modifiedTime?: string }[]; nextPageToken?: string };
      for (const f of is.files ?? []) l.push({ id: f.id, name: f.description ?? 'another device', at: f.modifiedTime ?? '' });
      page = is.nextPageToken;
    } while (page);
    return l;
  }
  private async gone(id: string): Promise<boolean> {
    const r = await this.call('GET', `/drive/v3/files/${id}?fields=id,trashed`, { miss: true });
    return r.status === 404 || (await r.json() as { trashed?: boolean }).trashed === true;
  }
  /** What a device knows, or null when its file is not one of ours or went away in between. */
  private async get(id: string): Promise<Entries | null> {
    const r = await this.call('GET', `/drive/v3/files/${id}?alt=media`, { miss: true });
    if (r.status === 404) return null;
    const body = await r.arrayBuffer();
    try {
      const { all } = JSON.parse(new TextDecoder().decode(await pipe(body, new DecompressionStream('deflate-raw')))) as { all?: unknown };
      if (!all || typeof all !== 'object') return null;
      return Object.fromEntries(Object.entries(all as Record<string, unknown>).filter((e): e is [string, Entries[string]] => { const x = e[1] as Entries[string] | null; return typeof x?.t === 'number' && typeof x.d === 'string'; }));
    } catch (e) { console.warn('sync:', e); return null; }
  }
  private async put(n: Notes) {
    const body = await pipe(new TextEncoder().encode(JSON.stringify({ ...n.state, v: 1, app: 'appledhd' })), new CompressionStream('deflate-raw'));
    if (n.file) { await this.call('PATCH', `/upload/drive/v3/files/${n.file}?uploadType=media&fields=id`, { body }); return; }
    const edge = `appledhd${uid()}`, about = JSON.stringify({ name: `appledhd-${n.state.dev}`, description: deviceName(), parents: ['appDataFolder'] });
    const whole = new Blob([`--${edge}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${about}\r\n--${edge}\r\nContent-Type: application/octet-stream\r\n\r\n`, body, `\r\n--${edge}--\r\n`]);
    n.file = (await (await this.call('POST', '/upload/drive/v3/files?uploadType=multipart&fields=id', { body: await whole.arrayBuffer(), kind: `multipart/related; boundary=${edge}` })).json() as { id: string }).id;
  }
}
