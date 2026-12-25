import { emptyData } from './defaults';
import { migrate, SCHEMA_VERSION } from './persist';
import type { PersistedData } from './types';

/**
 * One planner on several devices.
 *
 * The planner is looked at as many small things, each with a name of its own:
 * "tasks/x/title", "goals/y/log/2026-12-25". Every one remembers when it was last
 * changed, and on which device. Each device keeps a file with all it knows, and
 * reads the files of the others; of two versions of the same thing the later one
 * counts. So no device ever writes over another's file, the order in which they
 * meet does not matter, and being offline for a week is no different from a minute.
 */

/** Without `v` the thing was taken away. `b` is only on what is written on a page: the last version of it from another device that this one grew out of. */
export interface Entry { v?: unknown; t: number; d: string; b?: number }
export type Entries = Record<string, Entry>;
export interface SyncState { dev: string; clock: number; all: Entries }
export type Flat = Record<string, unknown>;

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);
const esc = (s: string) => s.replaceAll('~', '~0').replaceAll('/', '~1');
const unesc = (s: string) => s.replaceAll('~1', '/').replaceAll('~0', '~');
const parent = (key: string) => key.slice(0, Math.max(0, key.lastIndexOf('/')));

/** How the rows of each list are taken apart. Together: fields that only make sense as one. Each: objects whose every key is a thing of its own. Marks: lists of days. */
const KINDS: Record<string, { together?: [string, string[]]; each?: string[]; marks?: string[]; rows?: string }> = {
  tasks: { together: ['when', ['date', 'time', 'endDate', 'endTime', 'due', 'someday', 'repeat']], each: ['dayOrder'], marks: ['doneDates', 'skipDates'] },
  goals: { each: ['log'] },
  periods: { together: ['span', ['start', 'end']] },
  spends: {},
  budgetNotes: {},
  lists: { together: ['page', ['text', 'checked']], rows: 'stickies' },
};
/** What belongs to the device and not to the person. */
const HERE = ['cardOpacity', 'artworkUrl', 'artworkEnabled', 'collapsed', 'haptics', 'notifications', 'slimSide', 'showKeys'];

/** The same value, whatever order its fields were written in. */
export function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => same(x, b[i]));
  if (!isObj(a) || !isObj(b)) return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every(k => k in b && same(a[k], b[k]));
}

/** The planner in small things. */
export function flatten(data: PersistedData): Flat {
  const root = JSON.parse(JSON.stringify(data)) as Obj;
  const out: Flat = {};
  for (const [list, kind] of Object.entries(KINDS)) {
    for (const row of root[list] as Obj[]) {
      const at = `${list}/${esc(String(row.id))}`;
      out[at] = true;
      const group: Obj = {};
      for (const [k, v] of Object.entries(row)) {
        // What is not there and what is off are the same thing.
        if (k === 'id' || v === null || v === false) continue;
        if (kind.together?.[1].includes(k)) group[k] = v;
        else if (kind.each?.includes(k)) Object.entries(v as Obj).forEach(([x, y]) => { out[`${at}/${k}/${esc(x)}`] = y; });
        else if (kind.marks?.includes(k)) (v as string[]).forEach(x => { out[`${at}/${k}/${esc(x)}`] = true; });
        else if (kind.rows === k) {
          for (const s of v as Obj[]) {
            const under = `${at}/${k}/${esc(String(s.id))}`;
            out[under] = true;
            Object.entries(s).forEach(([x, y]) => { if (x !== 'id' && y !== null && y !== false) out[`${under}/${x}`] = y; });
          }
        } else out[`${at}/${k}`] = v;
      }
      if (kind.together) out[`${at}/${kind.together[0]}`] = group;
    }
  }
  out.budget = root.budget;
  out.timer = root.timer ?? null;
  (root.activeDays as string[]).forEach(d => { out[`activeDays/${d}`] = true; });
  for (const [k, v] of Object.entries(root.settings as Obj)) {
    if (HERE.includes(k)) continue;
    if (k === 'sections') Object.entries(v as Obj).forEach(([x, y]) => { out[`settings/sections/${x}`] = y; });
    else out[`settings/${k}`] = v ?? null;
  }
  return out;
}

const later = (a: Entry, b: Entry) => a.t > b.t || (a.t === b.t && a.d > b.d);
const live = (e: Entry | undefined): e is Entry => !!e && 'v' in e;

/** Whatever belonged to something that was taken away goes with it. */
function prune(all: Entries): Entries {
  const out: Entries = {};
  for (const [key, e] of Object.entries(all)) {
    let up = parent(key), gone = false;
    while (up && !gone) { gone = up in all && !live(all[up]); up = parent(up); }
    if (!gone) out[key] = e;
  }
  return out;
}

/** Notes down what changed between two moments on this device. The clock never runs backwards, even when the device's own does. */
export function stamp(s: SyncState, was: Flat, now: Flat, time: number): SyncState {
  const changed = Object.keys(now).filter(k => !(k in was) || !same(was[k], now[k]));
  const gone = Object.keys(was).filter(k => !(k in now) && (!(parent(k) in was) || parent(k) in now));
  if (!changed.length && !gone.length) return s;
  const clock = Math.max(s.clock + 1, time);
  const all = { ...s.all };
  for (const k of changed) {
    const old = s.all[k];
    all[k] = { v: now[k], t: clock, d: s.dev, ...(isPage(k) ? { b: !old ? 0 : old.d === s.dev ? old.b ?? 0 : old.t } : {}) };
  }
  for (const k of gone) all[k] = { t: clock, d: s.dev };
  return { dev: s.dev, clock, all: prune(all) };
}

/** The day a planner was last used, as a moment: what two devices that never met are compared by. */
function fresh(data: PersistedData): number {
  const day = data.activeDays.at(-1);
  return Math.max(2, day ? Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8, 10)) : 0, ...data.tasks.map(t => t.createdAt), ...data.lists.map(l => l.updatedAt), ...data.goals.map(g => g.createdAt));
}

/**
 * A device joins with the planner it already has. Its rows are added to what the
 * others have. Settings that were never touched count for nothing, so a new
 * device takes on the ones that were chosen elsewhere.
 */
export function join(dev: string, data: PersistedData): SyncState {
  const now = flatten(data), plain = flatten(emptyData()), t = fresh(data);
  const all: Entries = {};
  for (const [k, v] of Object.entries(now)) {
    const row = k.split('/')[0] in KINDS;
    all[k] = { v, t: row ? t : k in plain && same(plain[k], v) ? 0 : 1, d: dev, ...(isPage(k) ? { b: 0 } : {}) };
  }
  return { dev, clock: t, all };
}

const isPage = (key: string) => key.startsWith('lists/') && key.endsWith('/page') && key.split('/').length === 3;
const textOf = (e: Entry) => String((e.v as Obj)?.text ?? '');

function copyOf(at: string, lost: Entry, title: Entry | undefined): Entries {
  const to = `${at}-${lost.t.toString(36)}`, { t, d } = lost;
  return {
    [to]: { v: true, t, d }, [`${to}/title`]: { v: `${String(title?.v ?? 'note')} (the other copy)`, t, d }, [`${to}/kind`]: { v: 'page', t, d },
    [`${to}/color`]: { v: 0, t, d }, [`${to}/page`]: { v: lost.v, t, d, b: 0 }, [`${to}/updatedAt`]: { v: lost.t, t, d },
  };
}

/** Puts together what two devices know. */
export function merge(mine: SyncState, theirs: Entries): SyncState {
  const all: Entries = { ...mine.all };
  const copies: [of: string, Entries][] = [];
  let clock = mine.clock;
  for (const [key, b] of Object.entries(theirs)) {
    const a = all[key];
    clock = Math.max(clock, b.t);
    if (!a) { all[key] = b; continue; }
    const [won, lost] = later(b, a) ? [b, a] : [a, b];
    all[key] = won;
    // Both were written without knowing of the other: the one that lost is kept as a note of its own.
    if (isPage(key) && live(won) && live(lost) && won.d !== lost.d && lost.t > (won.b ?? 0)) {
      const text = textOf(lost).trim();
      if (text && !textOf(won).includes(text)) copies.push([parent(key), copyOf(parent(key), lost, all[`${parent(key)}/title`])]);
    }
  }
  // Both devices may do this, each on its own, and come to the same copy. One that was thrown away since stays away.
  for (const [of, copy] of copies) if (live(all[of])) for (const [k, e] of Object.entries(copy)) if (!all[k] || later(e, all[k])) all[k] = e;
  return { dev: mine.dev, clock, all: prune(all) };
}

/** The planner that comes out of it. What is on this device keeps its place in the lists, and the device keeps the settings that are only its own. */
export function build(all: Entries, here: PersistedData): PersistedData {
  const root: Obj = { activeDays: [], budget: here.budget, timer: null };
  const settings: Obj = { ...here.settings, sections: { ...here.settings.sections } };
  const rows: Record<string, Record<string, Obj>> = {};
  const born: Record<string, number> = {};
  const keys = Object.keys(all).filter(k => live(all[k])).sort();
  for (const key of keys) {
    const [list, ...rest] = key.split('/');
    const v = all[key].v;
    if (list === 'budget' || list === 'timer') { root[list] = v; continue; }
    if (list === 'activeDays') { (root.activeDays as string[]).push(rest[0]); continue; }
    if (list === 'settings') { if (rest[0] === 'sections') (settings.sections as Obj)[rest[1]] = v; else settings[rest[0]] = v; continue; }
    const kind = KINDS[list];
    if (!kind) continue;
    const id = unesc(rest[0]), of = (rows[list] ??= {});
    if (rest.length === 1) { of[id] = { id }; born[key] = all[key].t; continue; }
    const row = of[id];
    if (!row) continue;
    const field = rest[1];
    if (rest.length === 2) { if (kind.together?.[0] === field) Object.assign(row, v); else row[field] = v; }
    else if (kind.each?.includes(field)) ((row[field] ??= {}) as Obj)[unesc(rest[2])] = v;
    else if (kind.marks?.includes(field)) ((row[field] ??= []) as string[]).push(unesc(rest[2]));
    else if (kind.rows === field) {
      const inner = ((row[field] ??= []) as Obj[]);
      if (rest.length === 3) inner.push({ id: unesc(rest[2]) });
      else { const s = inner.find(x => x.id === unesc(rest[2])); if (s) s[rest[3]] = v; }
    }
  }
  for (const list of Object.keys(KINDS)) {
    const of = rows[list] ?? {}, place = new Map((here[list as 'tasks'] as { id: string }[]).map((r, i) => [r.id, i]));
    const at = (id: string) => born[`${list}/${esc(id)}`];
    root[list] = Object.keys(of).sort((a, b) => {
      const x = place.get(a) ?? Infinity, y = place.get(b) ?? Infinity;
      return x !== y ? (x < y ? -1 : 1) : at(a) - at(b) || (a < b ? -1 : 1);
    }).map(id => of[id]);
  }
  // The same period, put down on two devices.
  const starts = new Map<unknown, Obj>();
  for (const p of root.periods as Obj[]) { const was = starts.get(p.start); if (!was) starts.set(p.start, p); else if (!was.end && p.end) was.end = p.end; }
  root.periods = [...starts.values()];
  root.settings = settings;
  return migrate({ v: SCHEMA_VERSION, data: root });
}
