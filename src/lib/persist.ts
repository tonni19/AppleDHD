import { checkedFromLabels, stripLegacyMarkup } from './checklist';
import { iso, isISO, todayISO } from './date';
import { DEFAULT_BUDGET, DEFAULT_SETTINGS, emptyData } from './defaults';
import { storage } from './storage';
import type { BudgetNote, Goal, ListNote, NoteKind, PeriodEntry, PersistedData, PickedTab, Repeat, Scope, SectionKey, Session, Settings, Spend, Step, Sticky, Task, Timer, WeekStart } from './types';
import { PICKED_TABS, SECTION_KEYS } from './types';
import { settle } from './shape';
import { uid } from './uid';

/** 3 made a task's manual position per day, with 0 meaning "never placed". */
export const SCHEMA_VERSION = 3;

export const KEY = 'appledhd.data';
/** The pre-versioning key: a bare AppState blob with UI state mixed into it. */
const LEGACY_KEY = 'appledhd-state-v1';

interface Envelope {
  v: number;
  data: PersistedData;
}

// ---------------------------------------------------------------- coercion

const rec = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' ? v as Record<string, unknown> : {});
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const str = (v: unknown, fb = ''): string => (typeof v === 'string' ? v : fb);
const num = (v: unknown, fb = 0): number => {
  const n = typeof v === 'number' ? v : parseFloat(String(v));
  return Number.isFinite(n) ? n : fb;
};
const bool = (v: unknown, fb = false): boolean => (typeof v === 'boolean' ? v : fb);
const id = (v: unknown): string => (typeof v === 'string' && v ? v : typeof v === 'number' ? String(v) : uid());

const asScope = (v: unknown): Scope => (v === 'day' || v === 'week' || v === 'month' ? v : 'week');
const isWeekStart = (v: unknown): v is WeekStart => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 6;

// ---------------------------------------------------------------- records

function toRepeat(raw: unknown): Repeat | null {
  const o = rec(raw);
  const every = o.every;
  if (every !== 'day' && every !== 'week' && every !== 'month') return null;
  const days = weekdays(o.days);
  return { every, until: isISO(o.until) ? o.until : null, ...(every === 'week' && days.length ? { days } : {}) };
}

const clock = (v: unknown): string | null => (typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d/.test(v) ? v.slice(0, 5) : null);
const weekdays = (v: unknown): number[] => [...new Set(arr(v).filter(isWeekStart))].sort();
/** Minutes that make sense, or nothing. */
const minutes = (v: unknown, most: number): number | undefined => {
  const n = Math.round(num(v, 0));
  return n > 0 ? Math.min(most, n) : undefined;
};

function toStep(raw: unknown): Step | null {
  const o = rec(raw);
  const text = str(o.text).trim();
  return text ? { id: id(o.id), text, doneOn: isISO(o.doneOn) ? o.doneOn : null } : null;
}

function toSession(raw: unknown): Session | null {
  const o = rec(raw);
  const time = clock(o.time);
  const length = minutes(o.minutes, 1440);
  return isISO(o.date) && time && length ? { id: id(o.id), date: o.date, time, minutes: length, done: bool(o.done) } : null;
}

function toTask(raw: unknown): Task | null {
  const o = rec(raw);
  if (!isISO(o.date)) return null;
  const title = str(o.title).trim();
  if (!title) return null;
  const dayOrder = Object.fromEntries(
    Object.entries(rec(o.dayOrder)).filter((e): e is [string, number] => isISO(e[0]) && typeof e[1] === 'number'),
  );
  const steps = arr(o.steps).map(toStep).filter((x): x is Step => !!x);
  const sessions = arr(o.sessions).map(toSession).filter((x): x is Session => !!x);
  const worked = minutes(o.worked, 60000);
  return settle({
    id: id(o.id),
    title,
    cat: str(o.cat, 'mild'),
    date: o.date,
    time: clock(o.time),
    endDate: isISO(o.endDate) ? o.endDate : undefined,
    endTime: clock(o.endTime) ?? undefined,
    due: o.due === true ? true : undefined,
    effort: minutes(o.effort, 60000),
    ...(worked ? { worked } : {}),
    fixed: o.fixed === true ? true : undefined,
    someday: o.someday === true ? true : undefined,
    ...(steps.length ? { steps } : {}),
    ...(sessions.length ? { sessions } : {}),
    done: bool(o.done),
    note: str(o.note) || undefined,
    remind: o.remind === null || o.remind === undefined ? null : num(o.remind, 0),
    repeat: toRepeat(o.repeat),
    doneDates: arr(o.doneDates).filter(isISO),
    skipDates: arr(o.skipDates).filter(isISO),
    order: num(o.order, 0),
    ...(Object.keys(dayOrder).length ? { dayOrder } : {}),
    createdAt: num(o.createdAt, Date.now()),
  });
}

/**
 * Before version 3 every new task was numbered as it was added, so a day never
 * sorted by time the way it was meant to. Rearranging a day by hand numbered it
 * from 0, which is what tells the two apart: those days keep their order, and
 * the rest go back to sorting by time.
 */
function settleOrder(tasks: Task[]): Task[] {
  const arranged = new Set<string>();
  const days = new Map<string, number>();
  tasks.forEach(t => days.set(t.date, (days.get(t.date) ?? 0) + 1));
  tasks.forEach(t => { if (t.order === 0 && (days.get(t.date) ?? 0) > 1) arranged.add(t.date); });
  const placed = new Set(tasks.filter(t => arranged.has(t.date) && t.order > 0).map(t => t.date));

  return tasks.map(t => {
    if (!placed.has(t.date)) return { ...t, order: 0 };
    return t.repeat ? { ...t, order: 0, dayOrder: { [t.date]: t.order + 1 } } : { ...t, order: t.order + 1 };
  });
}

function toTimer(raw: unknown, goals: Goal[], tasks: Task[]): Timer | null {
  const o = rec(raw);
  const startedAt = num(o.startedAt, 0);
  if (startedAt <= 0) return null;
  const planned = minutes(o.minutes, 480) ?? null;
  if (goals.some(g => g.id === o.goalId)) return { goalId: o.goalId as string, taskId: null, date: null, minutes: planned, startedAt };
  const taskId = str(o.taskId);
  return isISO(o.date) && tasks.some(t => t.id === taskId.split('#')[0]) ? { goalId: null, taskId, date: o.date, minutes: planned, startedAt } : null;
}

function toGoal(raw: unknown): Goal | null {
  const o = rec(raw);
  const name = str(o.name).trim();
  if (!name) return null;
  const perDay = Math.max(0.25, num(o.perDay, 1));

  // v1 recorded a bare list of ticked dates; credit each one the full daily target.
  const log: Record<string, number> = {};
  if (Array.isArray(o.ticks)) {
    o.ticks.forEach(d => { if (isISO(d)) log[d] = perDay; });
  }
  Object.entries(rec(o.log)).forEach(([d, h]) => { if (isISO(d)) log[d] = Math.max(0, num(h, 0)); });

  const logged = Object.keys(log).sort();
  return {
    id: id(o.id),
    name,
    perDay,
    targetD: Math.max(1, Math.round(num(o.targetD, 1))),
    startDate: isISO(o.startDate) ? o.startDate : (logged[0] ?? ''),
    log,
    archived: bool(o.archived) || undefined,
    createdAt: num(o.createdAt, Date.now()),
  };
}

function toPeriod(raw: unknown): PeriodEntry | null {
  const o = rec(raw);
  if (!isISO(o.start)) return null;
  return { id: id(o.id), start: o.start, end: isISO(o.end) ? o.end : null };
}

function toSpend(raw: unknown): Spend | null {
  const o = rec(raw);
  if (!isISO(o.date)) return null;
  const amount = num(o.amount, 0);
  if (!amount) return null;
  return { id: id(o.id), date: o.date, amount, label: str(o.label) || undefined };
}

function toBudgetNote(raw: unknown): BudgetNote | null {
  const o = rec(raw);
  const text = str(o.text).trim();
  if (!text) return null;
  return { id: id(o.id), date: isISO(o.date) ? o.date : '', text, done: bool(o.done) };
}

function toSticky(raw: unknown, index: number): Sticky | null {
  const o = rec(raw);
  const text = str(o.text);
  // Blank is allowed: a sticky created and not yet written on should survive the
  // app being backgrounded mid-thought.
  return {
    id: id(o.id),
    text,
    color: Math.max(0, Math.round(num(o.color, index))),
    order: num(o.order, index),
  };
}

function toList(raw: unknown): ListNote | null {
  const o = rec(raw);
  const title = str(o.title).trim();
  const text = str(o.text);
  const stickies = arr(o.stickies).map(toSticky).filter((x): x is Sticky => !!x);
  if (!title && !text && !stickies.length) return null;
  // Everything written before boards existed is a page.
  const kind: NoteKind = o.kind === 'board' ? 'board' : 'page';
  // Two older shapes to carry forward: `- [x]` written inline in the text, and
  // the brief spell where ticks were keyed by the item's own words.
  const legacy = stripLegacyMarkup(text);
  const rawChecked = arr(o.checked);
  const asNumbers = rawChecked.filter((x): x is number => typeof x === 'number');
  const asLabels = rawChecked.filter((x): x is string => typeof x === 'string');

  const checked = asNumbers.length ? asNumbers
    : asLabels.length ? checkedFromLabels(legacy.text, asLabels)
    : legacy.checked;

  return {
    id: id(o.id),
    title: title || 'untitled note',
    kind,
    color: Math.max(0, Math.round(num(o.color, 0))),
    text: legacy.text,
    checked,
    stickies: stickies.sort((a, b) => a.order - b.order),
    updatedAt: num(o.updatedAt, Date.now()),
  };
}

/** The planned part of the day has to be at least three hours long, and end after it starts. */
function toHours(o: Record<string, unknown>): Pick<Settings, 'dayStart' | 'dayEnd'> {
  const dayStart = clock(o.dayStart) ?? DEFAULT_SETTINGS.dayStart;
  const dayEnd = clock(o.dayEnd) ?? DEFAULT_SETTINGS.dayEnd;
  return Number(dayEnd.slice(0, 2)) - Number(dayStart.slice(0, 2)) >= 3 ? { dayStart, dayEnd } : { dayStart: DEFAULT_SETTINGS.dayStart, dayEnd: DEFAULT_SETTINGS.dayEnd };
}

/** Always two different ones, so the bar never has a hole in it. */
function toTabs(raw: unknown): PickedTab[] {
  const picked = arr(raw).filter((t): t is PickedTab => PICKED_TABS.includes(t as PickedTab));
  return [...new Set([...picked, ...DEFAULT_SETTINGS.tabs])].slice(0, 2);
}

function toSettings(raw: unknown, legacyCycle: number | null): Settings {
  const o = rec(raw);
  const sections = { ...DEFAULT_SETTINGS.sections };
  const savedSections = rec(o.sections);
  SECTION_KEYS.forEach((k: SectionKey) => { sections[k] = bool(savedSections[k], true); });

  const collapsed = { ...DEFAULT_SETTINGS.collapsed };
  const savedCollapsed = rec(o.collapsed);
  SECTION_KEYS.forEach((k: SectionKey) => { collapsed[k] = bool(savedCollapsed[k], DEFAULT_SETTINGS.collapsed[k]); });

  const cycleRaw = o.cycleLength;
  const cycleLength = cycleRaw === null || cycleRaw === undefined
    ? legacyCycle
    : Math.min(60, Math.max(15, Math.round(num(cycleRaw, 28))));

  return {
    currency: str(o.currency, DEFAULT_SETTINGS.currency) || DEFAULT_SETTINGS.currency,
    look: o.look === 'matcha' || o.look === 'blueberry' ? o.look : 'peach',
    weekStart: isWeekStart(o.weekStart) ? o.weekStart : 0,
    upcomingDays: Math.min(60, Math.max(7, Math.round(num(o.upcomingDays, DEFAULT_SETTINGS.upcomingDays)))),
    cardOpacity: Math.min(1, Math.max(0.4, num(o.cardOpacity, DEFAULT_SETTINGS.cardOpacity))),
    // The artwork is not user-chosen, so it always follows the app. Taking it from
    // the file would also let a backup point the app at an address on the internet.
    artworkUrl: DEFAULT_SETTINGS.artworkUrl,
    artworkEnabled: bool(o.artworkEnabled, true),
    sections,
    collapsed,
    haptics: bool(o.haptics, true),
    notifications: bool(o.notifications, true),
    cycleLength,
    pinnedNote: typeof o.pinnedNote === 'string' ? o.pinnedNote : null,
    guideSeen: bool(o.guideSeen),
    streak: bool(o.streak, true),
    ...toHours(o),
    dailyLimit: Math.min(720, Math.max(30, Math.round(num(o.dailyLimit, DEFAULT_SETTINGS.dailyLimit)))),
    // A week of nothing but rest days would leave nowhere to plan anything.
    restDays: weekdays(o.restDays).slice(0, 6),
    bestTime: o.bestTime === 'morning' || o.bestTime === 'afternoon' || o.bestTime === 'evening' ? o.bestTime : null,
    remindBy: o.remindBy === undefined ? DEFAULT_SETTINGS.remindBy : o.remindBy === null ? null : Math.max(0, num(o.remindBy, 10)),
    tabs: toTabs(o.tabs),
    wrapped: isISO(o.wrapped) ? o.wrapped : null,
    slimSide: bool(o.slimSide),
    showKeys: bool(o.showKeys),
  };
}

// ---------------------------------------------------------------- streak

const MAX_ACTIVE_DAYS = 800;

function normaliseDays(days: string[]): string[] {
  return Array.from(new Set(days)).sort().slice(-MAX_ACTIVE_DAYS);
}

/**
 * Seeds the streak for data saved before streaks existed.
 *
 * Only dates the data itself can vouch for count: goal hours logged, spending
 * recorded, repeating tasks ticked, tasks created and notes edited. Nothing is
 * invented, so someone who used the app every day last week keeps that credit
 * instead of opening the update to a streak of zero.
 */
function backfillActiveDays(body: Record<string, unknown>): string[] {
  const today = todayISO();
  const days: string[] = [];
  const dayOf = (ms: unknown) => (typeof ms === 'number' && ms > 0 ? iso(new Date(ms)) : null);

  arr(body.goals).forEach(g => {
    Object.entries(rec(rec(g).log)).forEach(([d, h]) => { if (isISO(d) && num(h, 0) > 0) days.push(d); });
  });
  arr(body.spends).forEach(sp => { const d = rec(sp).date; if (isISO(d)) days.push(d); });
  arr(body.tasks).forEach(t => {
    const o = rec(t);
    arr(o.doneDates).forEach(d => { if (isISO(d)) days.push(d); });
    const made = dayOf(o.createdAt);
    if (made) days.push(made);
  });
  arr(body.lists).forEach(l => { const d = dayOf(rec(l).updatedAt); if (d) days.push(d); });

  return normaliseDays(days.filter(d => d <= today));
}

// ---------------------------------------------------------------- migration

/**
 * Normalises any previously stored shape into the current `PersistedData`.
 * Written defensively: this parses data the user cannot afford to lose, so a bad
 * field drops that one record rather than throwing the whole planner away.
 */
export function migrate(raw: unknown): PersistedData {
  const root = rec(raw);
  // v2 wraps the data in an envelope; v1 stored the AppState blob at the top level.
  const body = typeof root.v === 'number' ? rec(root.data) : root;

  // v1 held one period object with the cycle length folded into it.
  const legacyPeriod = rec(body.period);
  const legacyCycle = legacyPeriod.cycle !== undefined
    ? Math.min(60, Math.max(15, Math.round(num(legacyPeriod.cycle, 28))))
    : null;

  const periods = arr(body.periods).map(toPeriod).filter((p): p is PeriodEntry => !!p);
  if (!periods.length && isISO(legacyPeriod.start)) {
    const p = toPeriod(legacyPeriod);
    if (p) periods.push(p);
  }

  const budgetRaw = rec(body.budget);
  const tasks = arr(body.tasks).map(toTask).filter((t): t is Task => !!t);
  const goals = arr(body.goals).map(toGoal).filter((g): g is Goal => !!g);

  return {
    tasks: num(root.v, 1) < 3 ? settleOrder(tasks) : tasks,
    goals,
    periods: periods.sort((a, b) => a.start.localeCompare(b.start)),
    budget: {
      scope: asScope(budgetRaw.scope),
      amount: Math.max(0, num(budgetRaw.amount, DEFAULT_BUDGET.amount)),
      saving: Math.max(0, num(budgetRaw.saving, DEFAULT_BUDGET.saving)),
    },
    spends: arr(body.spends).map(toSpend).filter((s): s is Spend => !!s),
    // v1 called these `notes`; the key is now explicit about which notes they are.
    budgetNotes: arr(body.budgetNotes ?? body.notes).map(toBudgetNote).filter((n): n is BudgetNote => !!n),
    lists: arr(body.lists).map(toList).filter((l): l is ListNote => !!l),
    activeDays: Array.isArray(body.activeDays)
      ? normaliseDays(body.activeDays.filter(isISO))
      : backfillActiveDays(body),
    settings: toSettings(body.settings, legacyCycle),
    timer: toTimer(body.timer, goals, tasks),
  };
}

// ---------------------------------------------------------------- io

export interface Loaded {
  data: PersistedData;
  /**
   * Set when something was saved but could not be read. The planner starts empty,
   * and this untouched copy is kept so it can be handed back to its owner.
   */
  broken: string | null;
}

/** Where an unreadable planner is set aside, so the next save cannot overwrite it. */
const BROKEN_KEY = 'appledhd.unreadable';

/**
 * Reads the saved planner. Rejects when the storage itself fails, because
 * carrying on with an empty planner would then save over the real one.
 */
export async function loadData(): Promise<Loaded> {
  let broken: string | null = null;
  for (const key of [KEY, LEGACY_KEY]) {
    const raw = await storage.get(key);
    if (!raw) continue;
    try {
      const parsed: unknown = JSON.parse(raw);
      if (isPlanner(parsed)) return { data: migrate(parsed), broken };
    } catch {
      // Not JSON: fall through and set it aside.
    }
    broken ??= raw;
  }
  if (broken) await storage.set(BROKEN_KEY, broken).catch(() => undefined);
  // A fresh install simply starts empty: no setup, no sample data.
  return { data: emptyData(), broken };
}

export async function saveData(data: PersistedData): Promise<void> {
  const envelope: Envelope = { v: SCHEMA_VERSION, data };
  await storage.set(KEY, JSON.stringify(envelope));
}

/** Reads a planner another window just saved, or null when it is not one. */
export function parseSaved(raw: string | null): PersistedData | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    return isPlanner(parsed) ? migrate(parsed) : null;
  } catch {
    return null;
  }
}

/** Serialised backup for the export/import feature. */
export function serialise(data: PersistedData): string {
  return JSON.stringify({ v: SCHEMA_VERSION, app: 'appledhd', exportedAt: new Date().toISOString(), data }, null, 2);
}

/**
 * Whether this is a planner at all. `migrate` forgives anything, which is right
 * for a damaged record and wrong for a file somebody picked by mistake: any
 * stray JSON would "restore" as an empty planner over the real one.
 */
function isPlanner(raw: unknown): boolean {
  const root = rec(raw);
  const body = typeof root.v === 'number' ? rec(root.data) : root;
  return Array.isArray(body.tasks) && ['goals', 'budget', 'lists', 'settings', 'spends'].some(k => k in body);
}

/** Reads a backup file. Throws when the file is not one. */
export function deserialise(text: string): PersistedData {
  const raw: unknown = JSON.parse(text);
  if (!isPlanner(raw)) throw new Error('not an AppleDHD backup');
  return migrate(raw);
}
