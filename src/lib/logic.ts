import { addDays, atTime, daysBetween, daysInMonth, endOfMonth, hhmm, iso, parseISO, startOfMonth, startOfWeek } from './date';
import { daysOf, spanOf, toClock, toMin } from './shape';
import type { Budget, Goal, PeriodEntry, Scope, Spend, Step, Task, WeekStart } from './types';

// ---------------------------------------------------------------- tasks

/** Does one turn of this task begin on this date? */
function startsOn(task: Task, date: string): boolean {
  if (!task.repeat) return task.date === date;
  if (date < task.date) return false;
  if (task.repeat.until && date > task.repeat.until) return false;
  if (task.skipDates.includes(date)) return false;

  if (task.repeat.every === 'day') return true;
  if (task.repeat.every === 'week') {
    return task.repeat.days ? task.repeat.days.includes(parseISO(date).getDay()) : daysBetween(task.date, date) % 7 === 0;
  }
  // Monthly keeps the day of the month, so a task on the 31st simply does not
  // occur in shorter months rather than drifting into the next one.
  return parseISO(date).getDate() === parseISO(task.date).getDate();
}

/**
 * The first day of the turn that covers this date, or null when none does.
 *
 * A one-off runs from its date to its last day. A repeating one does the same
 * from each date it comes round to, minus any occurrence deleted individually.
 */
export function startOf(task: Task, date: string): string | null {
  if (task.someday) return null;
  for (let back = 0; back < daysOf(task); back++) {
    const start = addDays(date, -back);
    if (startsOn(task, start)) return start;
  }
  return null;
}

export const occursOn = (task: Task, date: string): boolean => startOf(task, date) !== null;

/**
 * One occurrence, shaped exactly like a task.
 *
 * Returning the same shape is deliberate: every row, dot and counter in the app
 * works on tasks, and none of them needs to learn what a repeat is. `date` is
 * the day this turn began, which is what ticks and removals are kept under, and
 * `done` is this turn's state.
 */
export function occurrenceOn(task: Task, date: string): Task {
  const start = startOf(task, date);
  if (!task.repeat || !start) return task;
  return {
    ...task,
    date: start,
    ...(task.endDate ? { endDate: addDays(start, spanOf(task)) } : {}),
    done: task.doneDates.includes(start),
    order: task.dayOrder?.[date] ?? 0,
  };
}

const SESSION_MARK = '#';

/** The rows for the time set aside for something due later. A finished task keeps only the ones that happened. */
export function sessionRows(task: Task): Task[] {
  if (!task.sessions) return [];
  return task.sessions.filter(s => s.done || !task.done).map(s => {
    const end = toMin(s.time) + s.minutes;
    const row: Task = {
      id: task.id + SESSION_MARK + s.id, title: task.title, cat: task.cat, date: s.date, time: s.time, endTime: toClock(end), done: s.done, remind: task.remind,
      repeat: null, doneDates: [], skipDates: [], order: 0, createdAt: task.createdAt, session: s.id,
    };
    if (end >= 1440) row.endDate = addDays(s.date, 1);
    if (task.note) row.note = task.note;
    if (task.steps) row.steps = task.steps;
    return row;
  });
}

/** Which task, and which session of it, a row stands for. */
export function rowId(id: string): { task: string; session: string | null } {
  const at = id.indexOf(SESSION_MARK);
  return at < 0 ? { task: id, session: null } : { task: id.slice(0, at), session: id.slice(at + 1) };
}

/** Sorted for display: anything placed by hand, then all-day items, then by time. */
export function tasksForDate(tasks: Task[], date: string): Task[] {
  return tasks
    .flatMap(t => [...(occursOn(t, date) ? [occurrenceOn(t, date)] : []), ...sessionRows(t).filter(s => s.date === date)])
    .sort(compareTasks);
}

/** Still wants doing. A class or a birthday happens by itself, so it never does. */
export const isOpen = (t: Task): boolean => !t.done && !t.fixed;

/** What is left to do, then what is finished, each keeping its own order. */
export function openFirst(list: Task[]): Task[] {
  return [...list.filter(t => !t.done), ...list.filter(t => t.done)];
}

/** Something done every single day: worth doing, but no news on a calendar or a list of what is ahead. */
export const isDaily = (t: Task): boolean => t.repeat?.every === 'day';

/** The background of a week: daily habits, and classes that come round by themselves. */
export const isRoutine = (t: Task): boolean => isDaily(t) || (!!t.fixed && !!t.repeat);

/** Every occurrence in a window, bucketed by date. Something that takes days is in the bucket of each of them. */
export function occurrencesInRange(tasks: Task[], from: string, to: string): Map<string, Task[]> {
  const out = new Map<string, Task[]>();
  const push = (date: string, task: Task) => {
    if (date < from || date > to) return;
    const list = out.get(date);
    if (list) list.push(task);
    else out.set(date, [task]);
  };

  tasks.forEach(task => {
    sessionRows(task).forEach(s => push(s.date, s));
    if (task.someday) return;
    const days = daysOf(task);
    const spread = (start: string) => {
      for (let i = 0; i < days; i++) {
        const date = addDays(start, i);
        if (date >= from && date <= to) push(date, occurrenceOn(task, date));
      }
    };
    if (!task.repeat) { spread(task.date); return; }

    const last = task.repeat.until && task.repeat.until < to ? task.repeat.until : to;
    const first = addDays(from, 1 - days);
    let guard = 0;
    for (let start = task.date > first ? task.date : first; start <= last && guard++ < 400; start = addDays(start, 1)) {
      if (startsOn(task, start)) spread(start);
    }
  });

  out.forEach(list => list.sort(compareTasks));
  return out;
}

/** The next occurrences of a task after a moment, for countdowns and reminders. */
export function nextOccurrences(task: Task, afterMs: number, limit: number, horizonDays: number): Task[] {
  if (task.someday) return [];
  if (!task.repeat) {
    return !task.done && atTime(task.date, task.time) > afterMs ? [task] : [];
  }

  const out: Task[] = [];
  const startISO = iso(new Date(afterMs));
  let cursor = task.date > startISO ? task.date : startISO;
  const last = addDays(startISO, horizonDays);
  let guard = 0;

  while (cursor <= last && out.length < limit && guard++ < 400) {
    if (startsOn(task, cursor) && !task.doneDates.includes(cursor) && atTime(cursor, task.time) > afterMs) {
      out.push(occurrenceOn(task, cursor));
    }
    cursor = addDays(cursor, 1);
  }
  return out;
}

export interface ReminderTime {
  /** Unique per occurrence, so each one gets its own notification. */
  key: string;
  taskId: string;
  /** The occurrence's date, so tapping the notification can open that day. */
  date: string;
  title: string;
  body: string;
  at: number;
}

/** All-day tasks have no time of their own; their reminders use a gentle morning hour instead of midnight. */
const ALL_DAY_REMINDER = '09:00';

// Wording for the notification body. Warm, short, and never guilt-tripping —
// a reminder should feel like a friend tapping your shoulder, not an alarm.
const LINES_NOW = [
  "it's time. you've got this.",
  'your gentle nudge. one small step is enough.',
  "hello from past you. it's time!",
  'no need to be perfect, just begin.',
  'right now is the moment. go gently.',
  "you planned for this. let's do it.",
];
const LINES_SOON = [
  "a good moment to wrap up what you're doing.",
  'grab some water and get ready.',
  'stretch, breathe, then head over.',
  "a heads-up so it doesn't sneak up on you.",
  'finish your thought, then get going.',
];
const LINES_HOUR = [
  'plenty of time to get ready, no rush.',
  'a calm heads-up so you can plan around it.',
  'a nice time to set out what you need.',
  'still time for a snack first.',
];
const LINES_DAY = [
  'future you will be glad you know.',
  'tonight is a good time to get anything you need ready.',
  "one sleep away. you're on top of this.",
  'a little heads-up, so tomorrow feels easy.',
];

/** Picks a line from a set, the same one every time for the same reminder, varied across reminders. */
function pick(lines: string[], key: string): string {
  let h = 0;
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0;
  return lines[h % lines.length];
}

/** The notification body: when it is, then something kind. */
export function reminderBody(leadMinutes: number, time: string | null, key: string, about: { due?: boolean; step?: string } = {}): string {
  const when = time ? ` at ${hhmm(time)}` : '';
  const due = about.due ? 'due ' : '';
  // The smallest way in, when there is one, says more than any encouragement.
  const line = (lines: string[]) => (about.step ? `first step: ${about.step}` : pick(lines, key));
  if (leadMinutes <= 0) return about.due ? `this is when it is due. ${line(LINES_NOW)}` : line(LINES_NOW);
  if (leadMinutes < 60) return `${due}in ${leadMinutes} minutes. ${line(LINES_SOON)}`;
  if (leadMinutes < 1440) {
    const hours = Math.round(leadMinutes / 60);
    return `${due}in ${hours === 1 ? 'an hour' : `${hours} hours`}. ${line(LINES_HOUR)}`;
  }
  return `${due}tomorrow${when}. ${line(LINES_DAY)}`;
}

/**
 * Every reminder due within the horizon, one per occurrence — a repeating task
 * reminds every time it comes round, not only on its first date. Occurrences
 * whose reminder time has already passed are left out.
 */
export function upcomingReminders(tasks: Task[], nowMs: number, horizonDays: number): ReminderTime[] {
  const out: ReminderTime[] = [];
  tasks.flatMap(t => [t, ...sessionRows(t)]).forEach(task => {
    if (task.remind === null) return;
    const lead = task.remind * 60000;
    const timed = task.time ? task : { ...task, time: ALL_DAY_REMINDER };
    // Looking from one lead time ahead keeps only occurrences whose reminder is still to come.
    nextOccurrences(timed, nowMs + lead, 64, horizonDays).forEach(occ => {
      const key = task.repeat ? `${task.id}:${occ.date}` : task.id;
      out.push({
        key,
        taskId: task.id,
        date: occ.date,
        title: task.title,
        body: reminderBody(task.remind ?? 0, task.time, key, { due: task.due, step: nextStep(occ)?.text }),
        at: atTime(occ.date, occ.time) - lead,
      });
    });
  });
  return out;
}

/** The first step not ticked yet, for this turn of the task. */
export function nextStep(t: Task): Step | null {
  return t.steps?.find(s => !stepDone(t, s)) ?? null;
}

/** A repeating task's steps start afresh every time; anything else is ticked once. */
export const stepDone = (t: Task, s: Step): boolean => (t.repeat ? s.doneOn === t.date : s.doneOn !== null);

export function compareTasks(a: Task, b: Task): number {
  // A manual position always beats the automatic ordering, and a task nobody has
  // placed (order 0) goes after the ones somebody did. On an untouched day every
  // order is 0, so it falls through to all-day-first, then time.
  if (a.order !== b.order) {
    if (!a.order) return 1;
    if (!b.order) return -1;
    return a.order - b.order;
  }
  if (!a.time && b.time) return -1;
  if (a.time && !b.time) return 1;
  if (a.time && b.time && a.time !== b.time) return a.time.localeCompare(b.time);
  return a.createdAt - b.createdAt;
}

/**
 * The task whose colour represents the whole day in the calendar.
 *
 * This follows the user's own ordering rather than picking the most urgent
 * item itself, so dragging something to the top changes what the month shows.
 * Returns null when every task on the day is done.
 */
export function leadTask(tasks: Task[]): Task | null {
  return tasks.slice().sort(compareTasks).find(isOpen) ?? null;
}

/**
 * Every task due within the horizon, nearest first. A repeating task — a daily
 * habit, say — could otherwise flood the list with one row per day, so each
 * task contributes at most a few occurrences; the caller decides how many of
 * the combined, sorted result to actually show.
 */
export function upcomingTasks(tasks: Task[], nowMs: number, horizonDays: number): Task[] {
  const PER_TASK_CAP = 3;
  return tasks
    .filter(t => !isRoutine(t))
    .flatMap(t => nextOccurrences(t, nowMs, PER_TASK_CAP, horizonDays))
    .sort((a, b) => atTime(a.date, a.time) - atTime(b.date, b.time));
}

/**
 * One-off tasks whose day went by without a tick, most recent first.
 *
 * These used to disappear from every list the moment midnight passed. Repeating
 * tasks are left out on purpose: the next one is already coming.
 */
export function slippedTasks(tasks: Task[], today: string, withinDays = 30): Task[] {
  const from = addDays(today, -withinDays);
  return tasks
    .filter(t => !t.repeat && !t.someday && isOpen(t) && lastDay(t) < today && lastDay(t) >= from)
    .sort((a, b) => lastDay(b).localeCompare(lastDay(a)) || compareTasks(a, b));
}

/** The last day it is listed on. */
export const lastDay = (t: Task): string => addDays(t.date, daysOf(t) - 1);

/** Kept for some day, the newest thought first. */
export const somedayTasks = (tasks: Task[]): Task[] => tasks.filter(t => t.someday && !t.done).sort((a, b) => b.createdAt - a.createdAt);

// ---------------------------------------------------------------- goals

export interface GoalStats {
  /** Days with any hours logged. */
  daysDone: number;
  hoursDone: number;
  targetHours: number;
  /** Progress against the hour target, capped at 100. */
  pct: number;
  todayHours: number;
  finishBy: string;
  /** Hours the plan expects by today; negative difference means behind. */
  expectedByNow: number;
  complete: boolean;
  /** Hours a day that would still reach the target in time; null once the days have run out. */
  paceFromHere: number | null;
}

export function goalStats(goal: Goal, today: string): GoalStats {
  const entries = Object.entries(goal.log).filter(([, h]) => h > 0);
  const hoursDone = entries.reduce((n, [, h]) => n + h, 0);
  const targetHours = round2(goal.perDay * goal.targetD);
  const start = goal.startDate || today;
  const finishBy = addDays(start, goal.targetD - 1);
  const elapsed = Math.min(goal.targetD, Math.max(0, daysBetween(start, today) + 1));
  const daysLeft = daysBetween(today, finishBy) + 1;
  // What is already done today is part of today's share, not taken off the days to come.
  const before = hoursDone - (goal.log[today] ?? 0);

  return {
    daysDone: entries.length,
    hoursDone: round2(hoursDone),
    targetHours,
    pct: targetHours > 0 ? Math.min(100, Math.round((hoursDone / targetHours) * 100)) : 0,
    todayHours: round2(goal.log[today] ?? 0),
    finishBy,
    expectedByNow: round2(goal.perDay * elapsed),
    complete: targetHours > 0 && hoursDone >= targetHours,
    paceFromHere: daysLeft > 0 ? round2(Math.max(0, targetHours - before) / daysLeft) : null,
  };
}

/** "1 hr", "1.5 hrs". */
export const hrs = (n: number) => `${n} ${n === 1 ? 'hr' : 'hrs'}`;

/** Hours are logged to the hundredth, so a quarter of an hour stays a quarter. */
export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

// ---------------------------------------------------------------- cycle

export interface CycleInfo {
  /** Average gap between logged starts, or the manual override, else 28. */
  length: number;
  /** Average logged duration in days, else 5. */
  duration: number;
  lastStart: string | null;
  ongoing: PeriodEntry | null;
  nextStart: string | null;
  /** 1-based day of the current cycle, null when nothing is logged. */
  dayOfCycle: number | null;
  /** Negative when the next one was due and has not been logged: it is late. */
  daysUntilNext: number | null;
  /** True once enough history exists for the average to mean something. */
  estimated: boolean;
}

const DEFAULT_LENGTH = 28;
const DEFAULT_DURATION = 5;
/** Past this many days late, a missed log is likelier than a late period, so predictions move on. */
const LATE_LIMIT = 21;
/** Nobody's period runs this long; an entry still open after it was simply never closed. */
export const LONGEST_PERIOD = 14;

export function cycleInfo(periods: PeriodEntry[], override: number | null, today: string): CycleInfo {
  const sorted = periods.slice().sort((a, b) => a.start.localeCompare(b.start));
  const last = sorted[sorted.length - 1] ?? null;

  const gaps: number[] = [];
  for (let i = 1; i < sorted.length; i++) {
    const g = daysBetween(sorted[i - 1].start, sorted[i].start);
    if (g >= 15 && g <= 60) gaps.push(g);
  }
  const measured = gaps.length ? Math.round(gaps.reduce((a, b) => a + b, 0) / gaps.length) : null;
  const length = override ?? measured ?? DEFAULT_LENGTH;

  const durations = sorted
    .filter(p => p.end)
    .map(p => daysBetween(p.start, p.end as string) + 1)
    .filter(d => d >= 1 && d <= 14);
  const duration = durations.length
    ? Math.round(durations.reduce((a, b) => a + b, 0) / durations.length)
    : DEFAULT_DURATION;

  const ongoing = last && !last.end ? last : null;

  let nextStart: string | null = null;
  if (last) {
    nextStart = addDays(last.start, length);
    // A prediction a few days in the past is a late period and has to say so.
    // One that is weeks in the past was probably never logged: roll forward.
    if (daysBetween(nextStart, today) > LATE_LIMIT) {
      let guard = 0;
      while (nextStart < today && guard++ < 200) nextStart = addDays(nextStart, length);
    }
  }

  return {
    length,
    duration,
    lastStart: last ? last.start : null,
    ongoing,
    nextStart,
    dayOfCycle: last ? daysBetween(last.start, today) + 1 : null,
    daysUntilNext: nextStart ? daysBetween(today, nextStart) : null,
    estimated: measured !== null,
  };
}

export type CycleMark = 'logged' | 'predicted';

/**
 * The last day to shade for an entry. An open entry runs to today only if it is
 * the newest one and has not been open implausibly long; otherwise it was never
 * closed, and it is drawn at the usual length instead of flooding the month.
 */
export function shownEnd(p: PeriodEntry, all: PeriodEntry[], duration: number, today: string): string {
  if (p.end) return p.end;
  const usual = addDays(p.start, duration - 1);
  const next = all.map(x => x.start).filter(s => s > p.start).sort()[0];
  if (next) return usual < next ? usual : addDays(next, -1);
  if (today < p.start) return p.start;
  return daysBetween(p.start, today) < LONGEST_PERIOD ? today : usual;
}

/** The logged period a date falls inside, if any. */
export function periodOn(periods: PeriodEntry[], date: string, duration: number, today: string): PeriodEntry | null {
  return periods.find(p => date >= p.start && date <= shownEnd(p, periods, duration, today)) ?? null;
}

/** The period that "it ended on this day" would close: the latest one that could still be running then. */
export function periodEndingOn(periods: PeriodEntry[], date: string): PeriodEntry | null {
  const last = periods.filter(p => p.start <= date).sort((a, b) => b.start.localeCompare(a.start))[0];
  return last && daysBetween(last.start, date) < LONGEST_PERIOD ? last : null;
}

/**
 * Cycle shading for a date window. Logged periods always win over predictions,
 * and predictions only run forward from the most recent logged start.
 */
export function cycleDayMap(
  periods: PeriodEntry[],
  info: CycleInfo,
  today: string,
  from: string,
  to: string,
): Record<string, CycleMark> {
  const out: Record<string, CycleMark> = {};
  if (!periods.length) return out;

  const last = periods.reduce((a, b) => (a.start > b.start ? a : b));
  // Predict forward from the last logged start until past the window.
  let cursor = last.start;
  let guard = 0;
  while (cursor <= to && guard++ < 60) {
    for (let i = 0; i < info.duration; i++) {
      const d = addDays(cursor, i);
      if (d >= from && d <= to && d > today) out[d] = 'predicted';
    }
    cursor = addDays(cursor, info.length);
  }

  // Logged days overwrite predictions.
  periods.forEach(p => {
    const end = shownEnd(p, periods, info.duration, today);
    for (let d = p.start; d <= end; d = addDays(d, 1)) {
      if (d >= from && d <= to) out[d] = 'logged';
    }
  });

  return out;
}

// ---------------------------------------------------------------- budget

/**
 * What the budget allows on one day. A monthly amount is spread over the days
 * that month really has: dividing by 30 turned 3,000 a month into 3,100 in
 * December and 2,800 in February.
 */
export function perDayBudget(budget: Budget, date: string): number {
  const a = Number(budget.amount) || 0;
  return budget.scope === 'day' ? a : budget.scope === 'week' ? a / 7 : a / daysInMonth(date);
}

export interface Range {
  from: string;
  to: string;
  days: number;
}

export function scopeRange(scope: Scope, today: string, weekStart: WeekStart): Range {
  if (scope === 'day') return { from: today, to: today, days: 1 };
  if (scope === 'week') {
    const from = startOfWeek(today, weekStart);
    return { from, to: addDays(from, 6), days: 7 };
  }
  const from = startOfMonth(today);
  const to = endOfMonth(today);
  return { from, to, days: daysBetween(from, to) + 1 };
}

export function spentIn(spends: Spend[], range: Range): number {
  return spends
    .filter(s => s.date >= range.from && s.date <= range.to)
    .reduce((n, s) => n + (Number(s.amount) || 0), 0);
}

export function spentOn(spends: Spend[], date: string): number {
  return spends.filter(s => s.date === date).reduce((n, s) => n + (Number(s.amount) || 0), 0);
}

/** Days of the current scope already elapsed, used for pacing. */
export function elapsedInRange(range: Range, today: string): number {
  if (today < range.from) return 0;
  if (today > range.to) return range.days;
  return daysBetween(range.from, today) + 1;
}

/** The keypad is a running adder, not an expression parser: it sums every signed number typed. */
export function calcTotal(calc: string): number {
  const parts = calc.match(/[+-]?\d*\.?\d+/g);
  if (!parts) return 0;
  return Math.round(parts.reduce((n, p) => n + (Number(p) || 0), 0) * 100) / 100;
}

export function money(n: number, currency: string): string {
  const v = Math.round(n * 100) / 100;
  const cents = Number.isInteger(v) ? 0 : 2;
  return currency + v.toLocaleString(undefined, { minimumFractionDigits: cents, maximumFractionDigits: cents });
}

// ---------------------------------------------------------------- calendar

export interface MonthCell {
  key: string;
  day: number;
  inMonth: boolean;
}

/** A 6-row grid so the calendar never changes height as months change. */
export function monthGrid(y: number, m: number, weekStart: WeekStart): MonthCell[] {
  const first = new Date(y, m, 1);
  const lead = (first.getDay() - weekStart + 7) % 7;
  const gridStart = addDays(iso(first), -lead);
  const cells: MonthCell[] = [];
  for (let i = 0; i < 42; i++) {
    const key = addDays(gridStart, i);
    const d = parseISO(key);
    cells.push({ key, day: d.getDate(), inMonth: d.getMonth() === m && d.getFullYear() === y });
  }
  return cells;
}

// ---------------------------------------------------------------- streak

export interface StreakInfo {
  /** Days shown up in the current run, counting today if done, otherwise up to yesterday. */
  current: number;
  best: number;
  activeToday: boolean;
  /** Yesterday was the day off, and the run is still going. */
  rested: boolean;
}

/** One day off in any seven does not end a run. */
const REST_EVERY = 7;

/**
 * The run of days you showed up, ending today, or yesterday when today has not
 * been used yet.
 *
 * One missed day a week is a day off, not a failure: a counter that falls to
 * zero over a single bad day is a reason to stop opening the app. The day off
 * itself is not counted, so the number is always days that really happened.
 */
export function streakInfo(activeDays: string[], today: string): StreakInfo {
  const days = new Set(activeDays.filter(d => d <= today));
  const activeToday = days.has(today);
  const yesterday = addDays(today, -1);

  let current = 0;
  let rest: string | null = null;
  for (let cursor = activeToday ? today : yesterday; ; cursor = addDays(cursor, -1)) {
    if (days.has(cursor)) { current++; continue; }
    if (!days.has(addDays(cursor, -1)) || (rest && daysBetween(cursor, rest) < REST_EVERY)) break;
    rest = cursor;
  }

  let best = 0;
  let run = 0;
  rest = null;
  Array.from(days).sort().forEach((day, i, all) => {
    const gap = i ? daysBetween(all[i - 1], day) : 0;
    const off = addDays(day, -1);
    if (gap === 2 && (!rest || daysBetween(rest, off) >= REST_EVERY)) { run++; rest = off; }
    else if (gap === 1) run++;
    else { run = 1; rest = null; }
    if (run > best) best = run;
  });

  return { current, best: Math.max(best, current), activeToday, rested: current > 0 && !days.has(yesterday) && days.has(addDays(today, -2)) };
}
