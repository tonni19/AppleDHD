import { addDays, daysInMonth, DOW_LONG, iso, isISO, parseISO } from './date';
import { toClock, toMin } from './shape';
import type { CatKey } from './constants';
import type { Repeat, RepeatEvery } from './types';

/**
 * Reads a task written the way you would say it:
 *
 *   "dsa exam friday 9am !!"      → dsa exam · this friday · 9:00 · very important
 *   "gym every monday 6:30pm"     → gym · repeats weekly from monday
 *   "pay rent on 1 january"       → pay rent · 1 Jan · all day
 *   "class every mon and wed 10-11:30am"  → class · mondays and wednesdays · 10:00 to 11:30
 *   "essay due friday 5pm, takes 4 hours" → essay · due friday 5:00 PM · about 4 hr
 *   "trip 26 to 28 december"      → trip · 26 to 28 Dec
 *
 * Only plain, unmistakable phrases count. Anything else stays in the title, so
 * "read chapter 9" is never turned into nine o'clock.
 */
export interface QuickAdd {
  title: string;
  /** Null when the words did not mention one. */
  date: string | null;
  time: string | null;
  cat: CatKey | null;
  repeat: Repeat | null;
  endDate: string | null;
  endTime: string | null;
  /** It said "due", "by" or "before": the time is when it has to be finished. */
  due: boolean;
  /** Minutes it said it would take, when that is not already its start and end. */
  effort: number | null;
  someday: boolean;
  /** True when anything at all was understood beyond the title. */
  found: boolean;
}

const MONTH = 'jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?';
const DAY = 'sun(?:day)?|mon(?:day)?|tue(?:s(?:day)?)?|wed(?:nesday)?|thu(?:rs(?:day)?)?|fri(?:day)?|sat(?:urday)?';
const MONTH_KEYS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

const monthOf = (s: string) => MONTH_KEYS.indexOf(s.slice(0, 3).toLowerCase());
const dowOf = (s: string) => DOW_LONG.findIndex(d => d.startsWith(s.slice(0, 3).toLowerCase()));

/** The first such weekday on or after a date. */
function nextDow(from: string, dow: number): string {
  return addDays(from, (dow - parseISO(from).getDay() + 7) % 7);
}

/** A day and month without a year means the next time that date comes round. */
function comingDate(day: number, month: number, today: string): string | null {
  const year = parseISO(today).getFullYear();
  for (const y of [year, year + 1]) {
    const first = iso(new Date(y, month, 1));
    if (day < 1 || day > daysInMonth(first)) continue;
    const date = iso(new Date(y, month, day));
    if (date >= today) return date;
  }
  return null;
}

function clock(h: string, m: string | undefined, half: string | undefined): string | null {
  let hour = Number(h);
  const min = Number(m ?? 0);
  if (min > 59) return null;
  if (half) {
    if (hour < 1 || hour > 12) return null;
    hour = (hour % 12) + (half.toLowerCase().startsWith('p') ? 12 : 0);
  } else if (hour > 23) return null;
  return `${String(hour).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
}

const blank = (title: string): QuickAdd => ({ title, date: null, time: null, cat: null, repeat: null, endDate: null, endTime: null, due: false, effort: null, someday: false, found: false });

const CLOCK = '(\\d{1,2})(?:[:.](\\d{2}))? ?(am|pm|a\\.m\\.|p\\.m\\.)';
const TO = ' ?(?:-|–|to|until|till) ?';

export function readQuickAdd(input: string, today: string): QuickAdd {
  let rest = ` ${input.trim().replace(/\s+/g, ' ')} `;
  const out: QuickAdd = blank('');

  /** Tries a pattern; when `accept` agrees to the match, those words leave the title. */
  const take = (source: string, accept: (m: RegExpMatchArray) => boolean) => {
    const m = rest.match(new RegExp(`(?<=\\s)${source}(?=[\\s,;])`, 'iu'));
    if (!m || m.index === undefined || !accept(m)) return false;
    rest = `${rest.slice(0, m.index)}${rest.slice(m.index + m[0].length)}`.replace(/\s+/g, ' ').replace(/ ([,;])/g, '$1');
    out.found = true;
    return true;
  };
  const every = (e: RepeatEvery, date: string | null) => {
    out.repeat = { every: e, until: null };
    if (date) out.date = date;
    return true;
  };

  // Urgency ------------------------------------------------------------
  if (!take('!{2,}', () => { out.cat = 'vimp'; return true; })) {
    take('!', () => { out.cat = 'important'; return true; });
  }

  // How long -----------------------------------------------------------
  // Before the clock, so "for 2 hours" is never read as two o'clock.
  let length: number | null = null;
  take('(?:(?:it )?takes?(?: me)?(?: about)?|about|for(?: about)?) (?:(\\d{1,3}(?:\\.\\d{1,2})?)|an?) ?(hours?|hrs?|h|minutes?|mins?|m)(?: (?:and )?(\\d{1,2}|a half)(?: ?(?:minutes?|mins?|m))?)?', m => {
    const n = m[1] ? Number(m[1]) : 1;
    const inHours = m[2].toLowerCase().startsWith('h');
    const minutes = Math.round(inHours ? n * 60 : n) + (m[3] ? (m[3] === 'a half' ? 30 : inHours ? Number(m[3]) : 0) : 0);
    if (minutes <= 0 || minutes > 6000) return false;
    length = minutes;
    return true;
  });

  // Repeats ------------------------------------------------------------
  const several = (names: string) => {
    const days = [...new Set((names.match(new RegExp(DAY, 'gi')) ?? []).map(dowOf))].sort();
    out.repeat = { every: 'week', until: null, days };
    let first = today;
    while (!days.includes(parseISO(first).getDay())) first = addDays(first, 1);
    out.date = first;
    return true;
  };
  if (!take(`every ((?:${DAY})(?:(?:, ?and |, ?| and | ?& ?| )(?:${DAY}))+)`, m => several(m[1]))
    && !take('every (?:weekday|working day)', () => several('mon tue wed thu fri'))
    && !take('every weekend', () => several('sat sun'))
    && !take(`every (${DAY})`, m => every('week', nextDow(today, dowOf(m[1]))))
    && !take('(?:every ?day|daily)', () => every('day', null))
    && !take('(?:every week|weekly)', () => every('week', null))) {
    take('(?:every month|monthly)', () => every('month', null));
  }

  // Several days -------------------------------------------------------
  const setDays = (from: string | null, to: string | null) => {
    if (!from || !to || to <= from) return false;
    out.date = from;
    out.endDate = to;
    return true;
  };
  const after = (from: string, dow: number) => nextDow(addDays(from, 1), dow);
  if (!out.repeat) {
    void (take(`(?:from )?(\\d{1,2})(?:st|nd|rd|th)?${TO}(\\d{1,2})(?:st|nd|rd|th)? (${MONTH})`, m => {
      const to = comingDate(Number(m[2]), monthOf(m[3]), today);
      return setDays(to && Number(m[1]) < Number(m[2]) ? addDays(to, Number(m[1]) - Number(m[2])) : null, to);
    })
      || take(`(?:from )?(\\d{1,2})(?:st|nd|rd|th)? (${MONTH})${TO}(\\d{1,2})(?:st|nd|rd|th)? (${MONTH})`, m => {
        const from = comingDate(Number(m[1]), monthOf(m[2]), today);
        return setDays(from, from && comingDate(Number(m[3]), monthOf(m[4]), from));
      })
      || take(`(?:from )?(${MONTH}) (\\d{1,2})(?:st|nd|rd|th)?${TO}(\\d{1,2})(?:st|nd|rd|th)?`, m => {
        const from = comingDate(Number(m[2]), monthOf(m[1]), today);
        return setDays(from, from && comingDate(Number(m[3]), monthOf(m[1]), from));
      })
      || take(`(?:from )?(${DAY})${TO}(${DAY})`, m => {
        const from = nextDow(today, dowOf(m[1]));
        return setDays(from, after(from, dowOf(m[2])));
      })
      || take(`(?:from )?(today|tomorrow)${TO}(${DAY})`, m => {
        const from = m[1].toLowerCase() === 'today' ? today : addDays(today, 1);
        return setDays(from, after(from, dowOf(m[2])));
      }));
  }

  // The day ------------------------------------------------------------
  if (!out.date && !out.repeat) take('some ?day', () => { out.someday = true; return true; });
  // "due", "by" and "before" say that it is a deadline, whatever kind of day follows.
  const deadline = () => {
    const m = rest.match(new RegExp(`(?<=\\s)(?:due(?: (?:on|by|at))?|by|before) (?=today|tonight|tomorrow|tmrw|next|noon|midnight|\\d|${MONTH}|(?:${DAY})(?![\\p{L}\\d]))`, 'iu'));
    if (!m || m.index === undefined || out.repeat || out.endDate) return;
    const without = `${rest.slice(0, m.index)}${rest.slice(m.index + m[0].length)}`;
    const kept = rest;
    rest = without;
    return () => { if (out.date || out.time) out.due = true; else rest = kept; };
  };
  const settleDeadline = deadline();
  const setDate = (d: string | null) => { if (!d) return false; out.date = d; return true; };
  if (!out.date && !out.someday) {
    void (take('(?:day after tomorrow)', () => setDate(addDays(today, 2)))
      || take('(?:tomorrow|tmrw|tmr)', () => setDate(addDays(today, 1)))
      || take('(?:today)', () => setDate(today))
      || take('(?:tonight)', () => { out.time = '20:00'; return setDate(today); })
      || take('in (\\d{1,3}) days?', m => setDate(addDays(today, Number(m[1]))))
      || take('(?:on )?(\\d{4}-\\d{2}-\\d{2})', m => setDate(isISO(m[1]) ? m[1] : null))
      || take(`(?:on (?:the )?|by )?(\\d{1,2})(?:st|nd|rd|th)?(?: of)? (${MONTH})`, m => setDate(comingDate(Number(m[1]), monthOf(m[2]), today)))
      || take(`(?:on |by )?(${MONTH}) (\\d{1,2})(?:st|nd|rd|th)?`, m => setDate(comingDate(Number(m[2]), monthOf(m[1]), today)))
      // "next friday" is the one after this coming friday; a bare weekday is the nearest one that is not today.
      || take(`next (${DAY})`, m => setDate(addDays(nextDow(addDays(today, 1), dowOf(m[1])), 7)))
      || take('next week', () => setDate(addDays(today, 7)))
      // Short names need a cue word: "sat" and "sun" are ordinary words, and "mon" is a typo.
      || take(`(?:on|by|this|coming) (${DAY})`, m => setDate(nextDow(addDays(today, 1), dowOf(m[1]))))
      || take(`(${DOW_LONG.join('|')})`, m => setDate(nextDow(addDays(today, 1), dowOf(m[1])))));
  }

  // The time -----------------------------------------------------------
  const setTime = (t: string | null) => { if (!t) return false; out.time = t; return true; };
  const setTimes = (from: string | null, to: string | null) => {
    if (!from || !to || from === to) return false;
    out.time = from;
    out.endTime = to;
    return true;
  };
  void (!out.someday && (take(`(?:from |at )?(\\d{1,2})(?:[:.](\\d{2}))? ?(am|pm|a\\.m\\.|p\\.m\\.)?${TO}${CLOCK}`, m => {
    const to = clock(m[4], m[5], m[6]);
    if (m[3]) return setTimes(clock(m[1], m[2], m[3]), to);
    // "3-5pm" is both in the afternoon, "11-1pm" is not: the half that makes it the shorter one.
    const half = clock(m[1], m[2], m[6]);
    return setTimes(half && to && toMin(half) < toMin(to) ? half : clock(m[1], m[2], m[6].toLowerCase().startsWith('p') ? 'am' : 'pm'), to);
  })
    || take(`(?:from |at )?(\\d{1,2}):(\\d{2})${TO}(\\d{1,2}):(\\d{2})`, m => setTimes(clock(m[1], m[2], undefined), clock(m[3], m[4], undefined)))
    || take('(?:at |by |@ ?)?(\\d{1,2})(?:[:.](\\d{2}))? ?(am|pm|a\\.m\\.|p\\.m\\.)', m => setTime(clock(m[1], m[2], m[3])))
    || take('(?:at |by |@ ?)?(\\d{1,2}):(\\d{2})', m => setTime(clock(m[1], m[2], undefined)))
    || take('(?:at |by )?(?:noon|midday)', () => setTime('12:00'))
    || take('(?:at |by )?midnight', () => setTime('23:59'))));
  settleDeadline?.();

  if (out.due) { out.endTime = null; out.effort = length; }
  else if (length !== null) {
    if (out.time && !out.endTime) out.endTime = toClock(toMin(out.time) + length);
    else if (!out.endTime) out.effort = length;
  }

  // A dangling "on" or "at" left by the phrase that followed it.
  out.title = rest.trim().replace(/^[\s,·-]+|[\s,·-]+$/g, '').replace(/ (?:on|at|by|for|from|due)$/i, '').replace(/[\s,·-]+$/g, '').trim();
  if (!out.title) {
    // Nothing but a date is not a task: hand the words back untouched.
    return blank(input.trim());
  }
  return out;
}
