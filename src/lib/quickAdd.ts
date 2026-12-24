import { addDays, daysInMonth, DOW_LONG, iso, isISO, parseISO } from './date';
import type { CatKey } from './constants';
import type { Repeat, RepeatEvery } from './types';

/**
 * Reads a task written the way you would say it:
 *
 *   "dsa exam friday 9am !!"      → dsa exam · this friday · 9:00 · very important
 *   "gym every monday 6:30pm"     → gym · repeats weekly from monday
 *   "pay rent on 1 january"       → pay rent · 1 Jan · all day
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

export function readQuickAdd(input: string, today: string): QuickAdd {
  let rest = ` ${input.trim().replace(/\s+/g, ' ')} `;
  const out: QuickAdd = { title: '', date: null, time: null, cat: null, repeat: null, found: false };

  /** Tries a pattern; when `accept` agrees to the match, those words leave the title. */
  const take = (source: string, accept: (m: RegExpMatchArray) => boolean) => {
    const m = rest.match(new RegExp(`(?<=\\s)${source}(?=\\s)`, 'iu'));
    if (!m || m.index === undefined || !accept(m)) return false;
    rest = `${rest.slice(0, m.index)}${rest.slice(m.index + m[0].length)}`.replace(/\s+/g, ' ');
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

  // Repeats ------------------------------------------------------------
  if (!take(`every (${DAY})`, m => every('week', nextDow(today, dowOf(m[1]))))
    && !take('(?:every ?day|daily)', () => every('day', null))
    && !take('(?:every week|weekly)', () => every('week', null))) {
    take('(?:every month|monthly)', () => every('month', null));
  }

  // The day ------------------------------------------------------------
  const setDate = (d: string | null) => { if (!d) return false; out.date = d; return true; };
  if (!out.date) {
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
  void (take('(?:at |by |@ ?)?(\\d{1,2})(?:[:.](\\d{2}))? ?(am|pm|a\\.m\\.|p\\.m\\.)', m => setTime(clock(m[1], m[2], m[3])))
    || take('(?:at |by |@ ?)?(\\d{1,2}):(\\d{2})', m => setTime(clock(m[1], m[2], undefined)))
    || take('(?:at |by )?(?:noon|midday)', () => setTime('12:00'))
    || take('(?:at |by )?midnight', () => setTime('23:59')));

  // A dangling "on" or "at" left by the phrase that followed it.
  out.title = rest.trim().replace(/^[\s,·-]+|[\s,·-]+$/g, '').replace(/ (?:on|at|by|for)$/i, '').trim();
  if (!out.title) {
    // Nothing but a date is not a task: hand the words back untouched.
    return { title: input.trim(), date: null, time: null, cat: null, repeat: null, found: false };
  }
  return out;
}
