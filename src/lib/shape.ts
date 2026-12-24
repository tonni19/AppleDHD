import { addDays, daysBetween, parseISO } from './date';
import type { Repeat, Task } from './types';

/*
 * What a task may look like.
 *
 * A task can be several things: something at a time, something that takes days,
 * something due, something for whenever. Each combination of fields has one
 * meaning, and `settle` is the only place that decides which, so the dialog, the
 * words, a dragged block and an old backup all end up with the same shape.
 */

const DAY = 1440;

export const toMin = (t: string): number => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));

/** Minutes since midnight as 'HH:MM'. Midnight at the end of a day is the start of the next. */
export function toClock(min: number): string {
  const m = ((Math.round(min) % DAY) + DAY) % DAY;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

/** Days after the first one that it still runs. */
export const spanOf = (t: Pick<Task, 'date' | 'endDate'>): number => (t.endDate ? Math.max(0, daysBetween(t.date, t.endDate)) : 0);

/** How long it runs from start to end, when it has both. */
export function lengthOf(t: Task): number | null {
  if (!t.time || !t.endTime) return null;
  return toMin(t.endTime) + spanOf(t) * DAY - toMin(t.time);
}

/** A night out or a night's sleep: it ends the next morning, but it belongs to the evening it began. */
export function isOvernight(t: Task): boolean {
  const length = lengthOf(t);
  return spanOf(t) === 1 && length !== null && length < DAY;
}

/** How many days it takes up in a list or a month. */
export const daysOf = (t: Task): number => (isOvernight(t) ? 1 : spanOf(t) + 1);

/** The weekdays a weekly repeat lands on. */
export const weekdaysOf = (t: Pick<Task, 'date' | 'repeat'>): number[] => (t.repeat?.days?.length ? t.repeat.days : [parseISO(t.date).getDay()]);

/** Drops fields that say nothing, so two equal tasks are equal. */
function tidy(t: Task): Task {
  const out = t as unknown as Record<string, unknown>;
  for (const k of ['endDate', 'endTime', 'due', 'effort', 'worked', 'fixed', 'someday', 'steps', 'sessions', 'session', 'note']) {
    const v = out[k];
    if (v === undefined || v === null || v === false || v === '' || (Array.isArray(v) && !v.length)) delete out[k];
  }
  return t;
}

/** Turns whatever was asked for into something that can happen. */
export function settle(raw: Task): Task {
  const t: Task = { ...raw };

  if (t.someday) {
    t.time = null;
    t.repeat = null;
    t.due = t.fixed = undefined;
    t.endDate = t.endTime = undefined;
    t.remind = null;
  }
  if (t.due) {
    t.repeat = null;
    t.fixed = undefined;
    t.endDate = t.endTime = undefined;
  } else t.sessions = undefined;

  if (!t.time) t.endTime = undefined;
  if (t.endDate && t.endDate <= t.date) t.endDate = undefined;
  // An end that is not after the start can only mean the next morning.
  if (t.time && t.endTime && !t.endDate && t.endTime <= t.time) t.endDate = addDays(t.date, 1);
  // Days with a start but no end time would have no length, so they run through the whole last day.
  if (t.time && t.endDate && !t.endTime) t.endTime = '23:59';
  // Something with a start and an end already says how long it takes.
  if (t.endTime) t.effort = undefined;

  if (t.repeat) t.repeat = settleRepeat(t);
  if (t.repeat && t.endDate && !isOvernight(t)) {
    // One turn has to be over before the next begins.
    const most = t.repeat.every === 'day' || t.repeat.days ? 0 : t.repeat.every === 'week' ? 6 : 27;
    if (spanOf(t) > most) t.endDate = most ? addDays(t.date, most) : undefined;
    if (!t.endDate && t.time && t.endTime && t.endTime <= t.time) t.endTime = undefined;
  }
  // The first day of "mondays and wednesdays" has to be one of them.
  if (t.repeat?.days) {
    const days = t.repeat.days;
    const span = spanOf(t);
    let first = t.date;
    while (!days.includes(parseISO(first).getDay())) first = addDays(first, 1);
    if (first !== t.date) {
      t.date = first;
      if (t.endDate) t.endDate = addDays(first, span);
      if (t.repeat.until && t.repeat.until < first) t.repeat.until = first;
    }
  }
  return tidy(t);
}

/** A repeat that stops before it starts would never happen at all, so it runs at least once. */
function settleRepeat(t: Task): Repeat {
  const r = t.repeat as Repeat;
  const days = r.every === 'week' ? [...new Set(r.days ?? [])].sort() : [];
  const own = days.length === 1 && days[0] === parseISO(t.date).getDay();
  return { every: r.every, until: r.until && r.until < t.date ? t.date : r.until, ...(days.length && !own ? { days } : {}) };
}
