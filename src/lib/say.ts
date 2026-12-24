import { addDays, daysBetween, DOW_LONG, DOW_SHORT, hhmm, howLong, parseISO, pretty, relativeDay, timeRange } from './date';
import { daysOf, isOvernight, spanOf } from './shape';
import type { Repeat, Task } from './types';

/** When a task is, in one short line. `on` is the day it is being shown under, which matters once it lasts longer than one. */
export function whenOf(t: Task, on: string = t.date): string {
  if (t.someday) return 'some day';
  const days = daysOf(t);
  if (days > 1) {
    const nth = `day ${daysBetween(t.date, on) + 1} of ${days}`;
    if (t.time && on === t.date) return `from ${hhmm(t.time)} · ${nth}`;
    if (t.endTime && on === addDays(t.date, spanOf(t)) && t.endTime !== '23:59') return `until ${hhmm(t.endTime)} · ${nth}`;
    return nth;
  }
  if (t.due) return t.time ? `due ${hhmm(t.time)}` : 'due this day';
  if (t.time && t.endTime) return timeRange(t.time, t.endTime) + (isOvernight(t) ? ' the next day' : '');
  if (t.time) return hhmm(t.time);
  if (t.fixed) return 'all day';
  return t.effort ? `any time · about ${howLong(t.effort)}` : 'any time';
}

/** The days it covers: "26 Dec", or "26 Dec to 28 Dec". */
export const datesOf = (t: Task, today: string): string => (daysOf(t) > 1 ? `${pretty(t.date)} to ${pretty(addDays(t.date, spanOf(t)))}` : relativeDay(t.date, today));

/** "every day", "every monday", "mon, wed and fri", "every weekday". */
export function repeatWords(r: Repeat, date: string): string {
  if (r.every === 'day') return 'every day';
  if (r.every === 'month') return 'every month';
  if (!r.days) return `every ${DOW_LONG[parseISO(date).getDay()]}`;
  if (r.days.join() === '1,2,3,4,5') return 'every weekday';
  if (r.days.length === 7) return 'every day';
  if (r.days.length === 1) return `every ${DOW_LONG[r.days[0]]}`;
  const names = r.days.map(d => DOW_SHORT[d]);
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/** "today", "tomorrow", or the weekday with its date. */
export function dayWord(date: string, today: string): string {
  const near = relativeDay(date, today);
  return /^(today|tomorrow|yesterday)$/.test(near) ? near : `${DOW_SHORT[parseISO(date).getDay()]} ${pretty(date)}`;
}
