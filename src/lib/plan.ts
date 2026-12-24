import { addDays, iso, parseISO } from './date';
import { isOpen, nextStep, rowId, tasksForDate } from './logic';
import { daysOf, isOvernight, lengthOf, toClock, toMin } from './shape';
import type { BestTime, Settings, Task, Timer } from './types';

/*
 * Time as room rather than as a list: what fills a day, what is left of it, what
 * to do now, and where work towards a deadline could go. Plain sums on this
 * device. Nothing here changes the planner; it only ever suggests.
 */

/** Something with a start and no end is drawn, and planned around, as this long. */
export const POINT = 30;
/** Work is planned in pieces of about this long, and never in scraps. */
const PIECE = 60;
const LONGEST_PIECE = 90;
const SHORTEST_PIECE = 25;
/** Room to breathe on either side of planned work, where there is any. */
const BREATHER = 15;
const QUARTER = 15;
const DAY = 1440;

type Hours = Pick<Settings, 'dayStart' | 'dayEnd'>;
type Planning = Pick<Settings, 'dayStart' | 'dayEnd' | 'dailyLimit' | 'restDays' | 'bestTime'>;

export const minuteOf = (ms: number): number => { const d = new Date(ms); return d.getHours() * 60 + d.getMinutes(); };

// ---------------------------------------------------------------- a day as blocks

export interface Block {
  key: string;
  task: Task;
  /** Minutes since midnight. */
  start: number;
  end: number;
  /** The morning after: the rest of something that began the evening before. */
  tail: boolean;
  /** It has no end of its own, so its length is only assumed. */
  guessed: boolean;
  /** Which column it sits in, of how many, when things overlap. */
  lane: number;
  lanes: number;
}

/** Everything on a day that has a start, side by side where it overlaps. */
export function blocksOn(tasks: Task[], date: string): Block[] {
  const out: Block[] = [];
  const push = (task: Task, start: number, end: number, tail: boolean, guessed: boolean) =>
    out.push({ key: `${task.id}|${task.date}${tail ? '|tail' : ''}`, task, start, end, tail, guessed, lane: 0, lanes: 1 });

  tasksForDate(tasks, date).forEach(t => {
    if (!t.time || t.due || daysOf(t) > 1) return;
    const start = toMin(t.time);
    const length = lengthOf(t);
    push(t, start, Math.min(DAY, start + (length ?? POINT)), false, length === null);
  });
  tasksForDate(tasks, addDays(date, -1)).forEach(t => {
    if (isOvernight(t) && t.endTime && toMin(t.endTime) > 0) push(t, 0, toMin(t.endTime), true, false);
  });

  out.sort((a, b) => a.start - b.start || b.end - a.end || a.task.createdAt - b.task.createdAt);
  // A group is everything that touches, directly or through something else; it shares one set of columns.
  let group: Block[] = [];
  let until = -1;
  const close = () => { const lanes = Math.max(0, ...group.map(b => b.lane)) + 1; group.forEach(b => { b.lanes = lanes; }); group = []; };
  out.forEach(b => {
    if (b.start >= until) { close(); until = -1; }
    const taken = new Set(group.filter(x => x.end > b.start).map(x => x.lane));
    while (taken.has(b.lane)) b.lane++;
    group.push(b);
    until = Math.max(until, b.end);
  });
  close();
  return out;
}

/** What belongs to a day without a place in its hours: all day, several days, due by some time. */
export const loose = (tasks: Task[], date: string): Task[] => tasksForDate(tasks, date).filter(t => !t.time || t.due || daysOf(t) > 1);

export interface Gap { start: number; end: number }

/** The free stretches of a day, from `from` on, of at least `least` minutes. */
export function freeOn(tasks: Task[], date: string, hours: Hours, from = 0, least = QUARTER): Gap[] {
  const out: Gap[] = [];
  let at = Math.max(from, toMin(hours.dayStart));
  const end = toMin(hours.dayEnd);
  blocksOn(tasks, date).filter(b => !b.task.done).forEach(b => {
    if (b.start - at >= least) out.push({ start: at, end: Math.min(b.start, end) });
    at = Math.max(at, b.end);
  });
  if (end - at >= least) out.push({ start: at, end });
  return out.filter(g => g.end - g.start >= least);
}

/** What else is going on at the time of this one. */
export function overlapping(tasks: Task[], probe: Task): Task[] {
  const others = tasks.filter(t => t.id !== rowId(probe.id).task);
  const mine = blocksOn([probe], probe.date)[0];
  if (!mine) return [];
  return blocksOn(others, probe.date).filter(b => !b.task.done && b.start < mine.end && b.end > mine.start).map(b => b.task);
}

/** The next stretch of free time long enough, from now on. */
export function nextFree(tasks: Task[], length: number, settings: Planning, nowMs: number, fromDate?: string): { date: string; time: string } | null {
  const today = iso(new Date(nowMs));
  const first = fromDate && fromDate > today ? fromDate : today;
  for (let i = 0; i < 21; i++) {
    const date = addDays(first, i);
    if (i && settings.restDays.includes(parseISO(date).getDay())) continue;
    for (const g of freeOn(tasks, date, settings, date === today ? minuteOf(nowMs) + 5 : 0)) {
      const start = Math.ceil(g.start / QUARTER) * QUARTER;
      if (g.end - start >= length) return { date, time: toClock(start) };
    }
  }
  return null;
}

// ---------------------------------------------------------------- work before a deadline

export interface Slot { date: string; time: string; minutes: number }

export interface Plan {
  slots: Slot[];
  /** Minutes that found no room. */
  short: number;
}

/** Minutes of planned work on a day, whatever it is for. */
export const plannedOn = (tasks: Task[], date: string): number =>
  tasks.reduce((n, t) => n + (t.done ? 0 : (t.sessions ?? []).reduce((m, s) => m + (s.date === date ? s.minutes : 0), 0)), 0);

/** How much work is still to do on something due. */
export function workLeft(t: Task): number {
  const inSessions = (t.sessions ?? []).reduce((n, s) => n + (s.done ? s.minutes : 0), 0);
  return Math.max(0, (t.effort ?? 0) - Math.max(t.worked ?? 0, inSessions));
}

const PREFERRED: Record<BestTime, number> = { morning: 9 * 60, afternoon: 14 * 60, evening: 18 * 60 + 30 };

/**
 * Finds time for something due: pieces of about an hour, one a day from today,
 * in time that is free, never more a day than was asked for, and nothing on a
 * rest day. The day it is due is kept in reserve and only used when the days
 * before it are not enough. What found no room is said, not hidden.
 */
export function planWork(tasks: Task[], task: Task, settings: Planning, nowMs: number): Plan {
  const today = iso(new Date(nowMs));
  // Its own unfinished sessions are being planned again, so they are not in the way.
  const around = tasks.map(t => (t.id === task.id ? { ...t, sessions: t.sessions?.filter(s => s.done) } : t));
  const slots: Slot[] = [];
  let left = workLeft(task);
  if (!task.due || task.date < today || !left) return { slots, short: left };

  const days: string[] = [];
  for (let d = today; d <= task.date && days.length < 120; d = addDays(d, 1)) if (!settings.restDays.includes(parseISO(d).getDay())) days.push(d);

  const prefer = settings.bestTime ? PREFERRED[settings.bestTime] : 10 * 60;
  const place = (date: string, length: number): number | null => {
    const mine: Task[] = slots.filter(s => s.date === date).map((s, i) => ({ ...task, id: `-${i}`, due: undefined, sessions: undefined, date, time: s.time, endTime: toClock(toMin(s.time) + s.minutes) }));
    const dayEnd = date === task.date && task.time ? Math.min(toMin(settings.dayEnd), toMin(task.time)) : toMin(settings.dayEnd);
    const from = date === today ? minuteOf(nowMs) + QUARTER : 0;
    let best: number | null = null;
    let cost = Infinity;
    freeOn([...around, ...mine], date, settings, from).forEach(g => {
      const end = Math.min(g.end, dayEnd);
      const roomy = end - g.start >= length + 2 * BREATHER;
      const first = Math.ceil((g.start + (roomy && g.start > toMin(settings.dayStart) && g.start !== from ? BREATHER : 0)) / QUARTER) * QUARTER;
      const last = Math.floor((end - length - (roomy && end < dayEnd ? BREATHER : 0)) / QUARTER) * QUARTER;
      if (last < first) return;
      const at = Math.max(first, Math.min(last, prefer));
      // Squeezed in against something else only when nowhere better is left.
      const here = Math.abs(at - prefer) + (roomy ? 0 : 600);
      if (here < cost) { best = at; cost = here; }
    });
    return best;
  };

  for (const round of [days.filter(d => d < task.date), days]) {
    for (let found = true; left > 0 && found;) {
      found = false;
      for (const date of round) {
        if (left <= 0) break;
        const room = settings.dailyLimit - plannedOn(around, date) - slots.reduce((n, s) => n + (s.date === date ? s.minutes : 0), 0);
        // The end of the work joins the piece before it rather than being a scrap of its own.
        const want = left <= LONGEST_PIECE && left - PIECE < SHORTEST_PIECE ? left : Math.min(left, PIECE);
        for (const length of [want, 45, SHORTEST_PIECE + 5]) {
          if (length > want || length > room) continue;
          const at = place(date, length);
          if (at === null) continue;
          slots.push({ date, time: toClock(at), minutes: length });
          left -= length;
          found = true;
          break;
        }
      }
    }
  }
  return { slots: slots.sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time)), short: left };
}

/** Due later, still open, with planned time that went by unused. */
export function missedWork(tasks: Task[], today: string, nowMin: number, timer: Timer | null = null): Task[] {
  return tasks.filter(t => t.due && !t.done && t.date >= today && t.sessions?.some(s =>
    !s.done && timer?.taskId !== `${t.id}#${s.id}` && (s.date < today || (s.date === today && toMin(s.time) + s.minutes <= nowMin))));
}

// ---------------------------------------------------------------- now

export interface NowState {
  /**
   * timing  the timer is running
   * now     something is on at this moment
   * pick    nothing is on, and this would be a good thing to do
   * soon    nothing to do but wait for the next thing
   * clear   everything for today is done
   * free    there was never anything today
   */
  kind: 'timing' | 'now' | 'pick' | 'soon' | 'clear' | 'free';
  task: Task | null;
  /** When this ends, or when the time for it runs out. Minutes since midnight. */
  until: number | null;
  next: Block | null;
  /** How many other things could be done instead. */
  others: number;
}

const WEIGHT: Record<string, number> = { vimp: 0, important: 1, mild: 2 };

/**
 * The one thing to show first. Choosing where to begin is the hardest part of a
 * list, so the app offers one answer, and another when asked. `passed` holds the
 * rows already waved away.
 */
export function nowState(tasks: Task[], today: string, nowMs: number, timer: Timer | null, passed: ReadonlySet<string>): NowState {
  const now = minuteOf(nowMs);
  const list = tasksForDate(tasks, today);
  const blocks = blocksOn(tasks, today).filter(b => !b.task.done);
  const next = blocks.find(b => b.start > now) ?? null;

  if (timer?.taskId) {
    const { task: id } = rowId(timer.taskId);
    const task = tasksForDate(tasks, timer.date ?? today).find(t => t.id === timer.taskId) ?? tasks.find(t => t.id === id) ?? null;
    if (task) return { kind: 'timing', task, until: next?.start ?? null, next, others: 0 };
  }

  const on = blocks.filter(b => b.start <= now && now < b.end && !passed.has(b.task.id));
  // Of two things at once, the one that needs doing, and of those the one that began last.
  const current = on.filter(b => !b.task.fixed).pop() ?? on.pop();

  const soonest = next ? next.start - now : Infinity;
  const candidates = list.filter(t => isOpen(t) && !blocks.some(b => b.task.id === t.id && !b.tail && b.end > now));
  const fits = (t: Task) => (t.due || !t.effort || t.effort <= soonest ? 0 : 1);
  candidates.sort((a, b) =>
    fits(a) - fits(b)
    || (a.order || 999) - (b.order || 999)
    || Number(!!b.due) - Number(!!a.due)
    || (WEIGHT[a.cat] ?? 2) - (WEIGHT[b.cat] ?? 2)
    || (a.time ?? '').localeCompare(b.time ?? '')
    || a.createdAt - b.createdAt);
  const open = candidates.filter(t => !passed.has(t.id));

  if (current) return { kind: 'now', task: current.task, until: current.end, next, others: current.task.fixed ? 0 : open.length };
  // With ten minutes left before something, starting anything else only makes it late.
  if (open.length && soonest > 10) return { kind: 'pick', task: open[0], until: next?.start ?? null, next, others: candidates.length - 1 };
  if (next) return { kind: 'soon', task: next.task, until: next.start, next, others: open.length };
  if (candidates.length) return { kind: 'pick', task: candidates[0], until: null, next, others: 0 };
  return { kind: list.length ? 'clear' : 'free', task: null, until: null, next, others: 0 };
}

export type AgendaEntry =
  | { kind: 'block'; key: string; at: number; block: Block }
  | { kind: 'due'; key: string; at: number; task: Task }
  | { kind: 'free'; key: string; at: number; end: number };

/** What is ahead on a day, in order, with the free time between written out. */
export function agendaOn(tasks: Task[], date: string, hours: Hours, from: number): AgendaEntry[] {
  const out: AgendaEntry[] = [];
  blocksOn(tasks, date).filter(b => !b.task.done && !b.tail && b.end > from).forEach(b => out.push({ kind: 'block', key: b.key, at: b.start, block: b }));
  tasksForDate(tasks, date).filter(t => t.due && t.time && !t.done && !t.session).forEach(t => out.push({ kind: 'due', key: `due|${t.id}`, at: toMin(t.time as string), task: t }));
  if (out.length) freeOn(tasks, date, hours, from, POINT).forEach(g => out.push({ kind: 'free', key: `free|${g.start}`, at: g.start, end: g.end }));
  return out.sort((a, b) => a.at - b.at || (a.kind === 'free' ? 1 : 0) - (b.kind === 'free' ? 1 : 0));
}

/** A class or a meeting that is over. Nobody ticks it, so the clock says when it is behind you. */
export const goneBy = (t: Task, date: string, today: string, nowMin: number): boolean =>
  !!t.fixed && !!t.time && daysOf(t) === 1 && (date < today || (date === today && toMin(t.time) + (lengthOf(t) ?? POINT) <= nowMin));

// ---------------------------------------------------------------- guesses

/**
 * How guesses compare with what things really took: 1.5 means half as long again.
 * Null until a few finished, timed things can say anything at all.
 */
export function guessFactor(tasks: Task[]): number | null {
  const ratios = tasks
    .filter(t => t.done && (t.worked ?? 0) >= 5 && (t.effort ?? lengthOf(t) ?? 0) >= 5)
    .map(t => (t.worked as number) / (t.effort ?? lengthOf(t) as number))
    .sort((a, b) => a - b);
  return ratios.length < 3 ? null : Math.round(ratios[Math.floor(ratios.length / 2)] * 10) / 10;
}

/** How long to run the timer for: what is planned, or a short start when nothing says. */
export function timerLength(t: Task): number {
  const planned = lengthOf(t) ?? (t.due ? null : t.effort ?? null);
  if (planned === null) return 25;
  // With steps to go through, one round at a time is enough.
  return Math.max(5, Math.min(nextStep(t) ? 25 : 90, planned));
}
