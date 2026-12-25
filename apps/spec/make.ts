/**
 * Writes vectors.json: questions with the answers the web app gives.
 *
 * The Windows, Android and iPhone apps are written separately, each in its
 * system's own language. This file is what keeps them the same planner: every
 * one of them runs these cases and has to give these answers.
 *
 *   npm run vectors
 *
 * Moments are written as local time ("2026-12-25T08:00"), so the answers do not
 * depend on where they are checked. The bigger sets of tasks are written once,
 * under "sets", and `{"set":2}` in a question stands for the third of them.
 */
import { writeFileSync } from 'node:fs';
import * as A from '@/lib/actions';
import * as C from '@/lib/checklist';
import * as D from '@/lib/date';
import { emptyData } from '@/lib/defaults';
import * as L from '@/lib/logic';
import { migrate } from '@/lib/persist';
import { revert } from '@/lib/undo';
import * as N from '@/lib/plan';
import { readQuickAdd } from '@/lib/quickAdd';
import * as W from '@/lib/say';
import * as S from '@/lib/shape';
import * as Y from '@/lib/sync';
import type { Goal, PeriodEntry, PersistedData, Settings, Task, Timer } from '@/lib/types';

const TODAY = '2026-12-25';
const cases: { f: string; a: unknown[]; r: unknown }[] = [];
const add = (f: string, a: unknown[], r: unknown) => { cases.push({ f, a, r: r === undefined ? null : r }); };

const ms = (local: string) => new Date(local).getTime();
// What is made here is stamped with one moment, so the file only changes when an answer does.
Date.now = () => ms(`${TODAY}T08:00`);
const local = (n: number) => { const d = new Date(n); return `${D.iso(d)}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };

// The same "random" planner every time.
let seed = 20261225;
const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const int = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1));
const pick = <T,>(xs: T[]): T => xs[int(0, xs.length - 1)];

// ---------------------------------------------------------------- dates
for (const [d, n] of [['2026-12-31', 1], ['2028-02-28', 1], ['2027-03-01', -1], ['2026-03-28', 2], ['2026-10-24', 2], [TODAY, -400]] as const) add('addDays', [d, n], D.addDays(d, n));
for (const [a, b] of [['2026-12-25', '2027-01-01'], ['2026-03-01', '2026-11-01'], ['2026-06-01', '2026-01-01'], [TODAY, TODAY]] as const) add('daysBetween', [a, b], D.daysBetween(a, b));
for (const s of ['2026-02-29', '2028-02-29', '2026-13-01', '2026-1-1', 'x', '', '2026-12-25']) add('isISO', [s], D.isISO(s));
for (const s of ['2026-09-05', '2027-01-01']) { add('pretty', [s], D.pretty(s)); add('prettyFull', [s], D.prettyFull(s)); }
for (const t of ['00:00', '00:30', '11:59', '12:00', '13:05', '23:59']) add('hhmm', [t], D.hhmm(t));
for (const n of [-2, -1, 0, 1, 2, 30]) add('relativeDay', [D.addDays(TODAY, n), TODAY], D.relativeDay(D.addDays(TODAY, n), TODAY));
for (let w = 0; w < 7; w++) add('startOfWeek', [TODAY, w], D.startOfWeek(TODAY, w as 0));
for (const [d, t, now] of [[TODAY, '08:30', '08:00'], [TODAY, '08:01', '08:00'], [TODAY, '10:00', '08:00'], [TODAY, '09:00', '08:00'], ['2026-12-26', '07:00', '08:00'], ['2026-12-26', '08:00', '08:00'], ['2026-12-28', '12:00', '08:00'], ['2026-12-26', null, '23:00'], ['2027-01-01', null, '08:00'], [TODAY, null, '08:00'], [TODAY, '07:00', '08:00']] as const) {
  add('dueIn', [d, t, `${TODAY}T${now}`, TODAY], D.dueIn(d, t, ms(`${TODAY}T${now}`), TODAY));
}

for (const m of [0, 1, 45, 60, 90, 125, 600, 59.6]) add('howLong', [m], D.howLong(m));
for (const [a, b] of [['09:00', '10:30'], ['11:00', '13:00'], ['00:00', '12:00'], ['22:00', '02:00']] as const) add('timeRange', [a, b], D.timeRange(a, b));

// ---------------------------------------------------------------- tasks
const quarter = () => `${String(int(0, 23)).padStart(2, '0')}:${pick(['00', '15', '30', '45'])}`;
/** Any mix of fields at all, sensible or not: settling them is part of what is asked. */
const rough = (i: number): Task => {
  const repeat = rnd() < 0.4 ? { every: pick(['day', 'week', 'month'] as const), until: rnd() < 0.3 ? D.addDays(TODAY, int(-5, 40)) : null, ...(rnd() < 0.5 ? { days: Array.from({ length: int(1, 4) }, () => int(0, 6)) } : {}) } : null;
  const date = D.addDays(TODAY, repeat ? int(-60, 10) : int(-12, 14));
  const near = Array.from({ length: 5 }, () => D.addDays(TODAY, int(-8, 8)));
  const due = rnd() < 0.2;
  return {
    id: `t${i}`, title: `task ${i}`, cat: pick(['mild', 'important', 'vimp']), date,
    time: rnd() < 0.3 ? null : quarter(),
    ...(rnd() < 0.45 ? { endTime: quarter() } : {}),
    ...(rnd() < 0.2 ? { endDate: D.addDays(date, int(-1, 4)) } : {}),
    ...(due ? { due: true as const } : {}),
    ...(rnd() < 0.5 ? { effort: pick([10, 25, 60, 90, 240]) } : {}),
    ...(rnd() < 0.3 ? { worked: int(5, 120) } : {}),
    ...(rnd() < 0.2 ? { fixed: true as const } : {}),
    ...(rnd() < 0.08 ? { someday: true as const } : {}),
    ...(rnd() < 0.35 ? { steps: ['first', 'second', 'third'].map((text, n) => ({ id: `p${n}`, text, doneOn: rnd() < 0.4 ? pick([TODAY, date, ...near]) : null })) } : {}),
    ...(due ? { sessions: Array.from({ length: int(0, 3) }, (_, n) => ({ id: `s${n}`, date: D.addDays(TODAY, int(-3, 6)), time: quarter(), minutes: pick([30, 60, 90]), done: rnd() < 0.3 })) } : {}),
    ...(rnd() < 0.15 ? { note: `note ${i}` } : {}),
    done: !repeat && rnd() < 0.25, remind: rnd() < 0.4 ? pick([0, 10, 60, 1440]) : null, repeat,
    doneDates: repeat ? near.slice(0, 2) : [], skipDates: repeat ? near.slice(3, 4) : [],
    order: !repeat && rnd() < 0.2 ? int(1, 4) : 0,
    ...(repeat && rnd() < 0.4 ? { dayOrder: { [TODAY]: int(1, 5) } } : {}),
    createdAt: 1700000000000 + i,
  };
};
const plain = (d: unknown) => JSON.parse(JSON.stringify(d, (k, v) => (k === 'createdAt' || k === 'updatedAt' ? 0 : v)));
/** Through the same door as a saved planner, so nothing starts from a state that cannot exist. */
const saved = (tasks: unknown[]) => migrate({ v: 3, data: { ...emptyData(), tasks } }).tasks;
for (let i = 0; i < 40; i++) { const raw = rough(900 + i); add('settle', [raw], plain(saved([raw])[0])); }
const brief = (l: Task[]) => l.map(t => [t.id, t.date, t.done]);
const sets = [0, 1, 2, 3, 4, 5].map(k => saved(Array.from({ length: 16 }, (_, i) => rough(k * 100 + i))));
for (const l of sets) if (JSON.stringify(saved(l)) !== JSON.stringify(l)) throw new Error('settling twice changes something');
for (const tasks of sets) {
  for (const n of [-7, -1, 0, 1, 6]) add('tasksForDate', [tasks, D.addDays(TODAY, n)], brief(L.tasksForDate(tasks, D.addDays(TODAY, n))));
  add('openFirst', [tasks, TODAY], brief(L.openFirst(L.tasksForDate(tasks, TODAY))));
  add('occurrencesInRange', [tasks, '2026-11-29', '2027-01-09'], Object.fromEntries([...L.occurrencesInRange(tasks, '2026-11-29', '2027-01-09')].sort((a, b) => a[0].localeCompare(b[0])).map(([d, l]) => [d, brief(l)])));
  for (const h of ['00:10', '13:20']) add('upcomingTasks', [tasks, `${TODAY}T${h}`, 30], brief(L.upcomingTasks(tasks, ms(`${TODAY}T${h}`), 30)));
  add('slippedTasks', [tasks, TODAY], brief(L.slippedTasks(tasks, TODAY)));
  add('somedayTasks', [tasks], brief(L.somedayTasks(tasks)));
  add('leadTask', [tasks, TODAY], L.leadTask(L.tasksForDate(tasks, TODAY))?.id ?? null);
  add('upcomingReminders', [tasks, `${TODAY}T08:00`, 14], L.upcomingReminders(tasks, ms(`${TODAY}T08:00`), 14).map(r => [r.key, r.taskId, r.date, r.title, r.body, local(r.at)]));
}

// ---------------------------------------------------------------- a day as room, and what to do now
const block = (b: N.Block) => [b.key, b.start, b.end, b.tail, b.guessed, b.lane, b.lanes];
const planning = (o: Partial<Settings> = {}) => ({ dayStart: '08:00', dayEnd: '22:00', dailyLimit: 180, restDays: [] as number[], bestTime: null, ...o });
const ways = [planning(), planning({ dayStart: '10:00', dayEnd: '18:00', dailyLimit: 60, restDays: [5, 6], bestTime: 'morning' }), planning({ dailyLimit: 240, restDays: [0], bestTime: 'evening' }), planning({ dayStart: '06:00', bestTime: 'afternoon' })];
const moments = ['00:05', '07:50', '11:10', '15:42', '21:55'];
const nowOf = (s: N.NowState) => [s.kind, s.task?.id ?? null, s.task?.date ?? null, s.until, s.next?.key ?? null, s.others];
for (const tasks of sets) {
  const by = Object.fromEntries(tasks.map(t => [t.id, t]));
  for (const n of [-1, 0, 1, 2]) {
    const d = D.addDays(TODAY, n);
    add('blocksOn', [tasks, d], N.blocksOn(tasks, d).map(block));
    add('loose', [tasks, d], brief(N.loose(tasks, d)));
    add('whenOf', [tasks, d], L.tasksForDate(tasks, d).map(t => [t.id, W.whenOf(t, d), W.datesOf(t, TODAY), L.nextStep(t)?.id ?? null, L.isOpen(t), L.isRoutine(t), L.lastDay(t), N.timerLength(t), N.goneBy(t, d, TODAY, 700)]));
    for (const w of ways.slice(0, 2)) add('freeOn', [tasks, d, w, n ? 0 : 617, 30], N.freeOn(tasks, d, w, n ? 0 : 617, 30).map(g => [g.start, g.end]));
    add('agendaOn', [tasks, d, ways[0], n ? 0 : 600], N.agendaOn(tasks, d, ways[0], n ? 0 : 600).map(e => [e.kind, e.key, e.at]));
    add('plannedOn', [tasks, d], N.plannedOn(tasks, d));
  }
  for (const h of moments) {
    const at = `${TODAY}T${h}`;
    const first = N.nowState(tasks, TODAY, ms(at), null, new Set());
    add('nowState', [tasks, TODAY, at, null, []], nowOf(first));
    // Waving away what was offered, twice, and then with the timer running.
    const passed = [first.task?.id].filter((x): x is string => !!x);
    const second = N.nowState(tasks, TODAY, ms(at), null, new Set(passed));
    add('nowState', [tasks, TODAY, at, null, passed], nowOf(second));
    if (second.task) { const more = [...passed, second.task.id]; add('nowState', [tasks, TODAY, at, null, more], nowOf(N.nowState(tasks, TODAY, ms(at), null, new Set(more)))); }
    const timer: Timer = { goalId: null, taskId: pick(tasks).id, date: TODAY, minutes: 25, startedAt: 1 };
    add('nowState', [tasks, TODAY, at, timer, []], nowOf(N.nowState(tasks, TODAY, ms(at), timer, new Set())));
    add('missedWork', [tasks, TODAY, N.minuteOf(ms(at))], N.missedWork(tasks, TODAY, N.minuteOf(ms(at))).map(t => t.id));
    ways.forEach(w => add('nextFree', [tasks, 60, w, at], N.nextFree(tasks, 60, w, ms(at))));
    tasks.filter(t => t.due).forEach(t => { const w = pick(ways); add('planWork', [tasks, t.id, w, at], N.planWork(tasks, by[t.id], w, ms(at))); });
  }
  tasks.filter(t => t.time && !t.repeat).forEach(t => add('overlapping', [tasks, t.id], N.overlapping(tasks, t).map(x => x.id)));
  add('guessFactor', [tasks], N.guessFactor(tasks));
}
{
  // A quiet stretch and long pieces of work, where the planner has choices to make.
  const calm = saved([
    { id: 'c', title: 'class', date: '2026-12-21', time: '10:00', endTime: '11:30', fixed: true, repeat: { every: 'week', until: null, days: [1, 3, 5] } },
    { id: 'l', title: 'lunch', date: '2026-12-01', time: '13:00', endTime: '14:00', repeat: { every: 'day', until: null } },
    { id: 'e', title: 'essay', date: '2026-12-31', time: '17:00', due: true, effort: 420 },
    { id: 'f', title: 'form', date: '2026-12-26', due: true, effort: 70 },
    { id: 'g', title: 'thesis', date: '2027-01-08', due: true, effort: 1500, worked: 100, sessions: [{ id: 'x', date: '2026-12-24', time: '10:00', minutes: 60, done: true }, { id: 'y', date: '2026-12-26', time: '09:00', minutes: 60, done: false }] },
    { id: 'h', title: 'too late', date: '2026-12-24', due: true, effort: 60 },
    { id: 'a', title: 'a', date: '2026-12-20', time: '09:00', endTime: '10:00', done: true, worked: 90 },
    { id: 'b', title: 'b', date: '2026-12-20', effort: 30, done: true, worked: 60 },
    { id: 'd', title: 'd', date: '2026-12-20', effort: 100, done: true, worked: 110 },
  ]);
  for (const id of ['e', 'f', 'g', 'h']) for (const w of ways) for (const h of ['07:50', '15:42']) add('planWork', [calm, id, w, `${TODAY}T${h}`], N.planWork(calm, calm.find(t => t.id === id) as Task, w, ms(`${TODAY}T${h}`)));
  add('guessFactor', [calm], N.guessFactor(calm));
  for (const w of ways) add('nextFree', [calm, 240, w, `${TODAY}T15:42`], N.nextFree(calm, 240, w, ms(`${TODAY}T15:42`)));
}
for (const [r, d] of [[{ every: 'day', until: null }, TODAY], [{ every: 'week', until: null }, TODAY], [{ every: 'month', until: null }, TODAY], [{ every: 'week', until: null, days: [1, 2, 3, 4, 5] }, TODAY], [{ every: 'week', until: null, days: [0, 6] }, TODAY], [{ every: 'week', until: null, days: [3] }, TODAY], [{ every: 'week', until: null, days: [1, 3, 5] }, TODAY], [{ every: 'week', until: null, days: [0, 1, 2, 3, 4, 5, 6] }, TODAY]] as const) add('repeatWords', [r, d], W.repeatWords(r as unknown as NonNullable<Task['repeat']>, d));
for (const n of [-3, -1, 0, 1, 4]) add('dayWord', [D.addDays(TODAY, n), TODAY], W.dayWord(D.addDays(TODAY, n), TODAY));
for (const [t, b] of [['a', 0], ['23:15', 90], ['00:00', 1440]] as const) if (t !== 'a') add('toClock', [S.toMin(t) + b], S.toClock(S.toMin(t) + b));

// ---------------------------------------------------------------- goals
const goals: Goal[] = Array.from({ length: 6 }, (_, i) => ({
  id: `g${i}`, name: `goal ${i}`, perDay: pick([0.5, 1, 1.5, 2]), targetD: int(1, 40), startDate: i === 5 ? '' : D.addDays(TODAY, int(-20, 3)),
  log: Object.fromEntries(Array.from({ length: int(0, 12) }, () => [D.addDays(TODAY, int(-14, 0)), int(0, 12) / 4])), createdAt: 1,
}));
for (const g of goals) add('goalStats', [g, TODAY], L.goalStats(g, TODAY));

// ---------------------------------------------------------------- cycle
const P = (id: string, start: number, end: number | null): PeriodEntry => ({ id, start: D.addDays(TODAY, start), end: end === null ? null : D.addDays(TODAY, end) });
const histories: [PeriodEntry[], number | null][] = [
  [[], null], [[P('a', -10, -6)], null], [[P('a', -40, -36), P('b', -12, -7)], null], [[P('a', -3, null)], null], [[P('a', -40, null), P('b', -8, -4)], null],
  [[P('a', -36, -32)], null], [[P('a', -80, -75)], null], [[P('a', -20, null)], null], [[P('a', -58, -54), P('b', -30, -26)], 33], [[P('a', -28, -24)], null],
];
for (const [periods, over] of histories) {
  const info = L.cycleInfo(periods, over, TODAY);
  add('cycleInfo', [periods, over, TODAY], { length: info.length, duration: info.duration, lastStart: info.lastStart, ongoing: info.ongoing?.id ?? null, nextStart: info.nextStart, dayOfCycle: info.dayOfCycle, daysUntilNext: info.daysUntilNext, estimated: info.estimated });
  add('cycleDayMap', [periods, over, TODAY, '2026-11-29', '2027-02-09'], Object.fromEntries(Object.entries(L.cycleDayMap(periods, info, TODAY, '2026-11-29', '2027-02-09')).sort()));
  add('periodEndingOn', [periods, TODAY], L.periodEndingOn(periods, TODAY)?.id ?? null);
}

// ---------------------------------------------------------------- money
for (const scope of ['day', 'week', 'month'] as const) {
  for (const d of [TODAY, '2028-02-10']) add('perDayBudget', [{ scope, amount: 3500, saving: 0 }, d], L.perDayBudget({ scope, amount: 3500, saving: 0 }, d));
  for (const w of [0, 1, 6] as const) { const r = L.scopeRange(scope, TODAY, w); add('scopeRange', [scope, TODAY, w], [r.from, r.to, r.days, L.elapsedInRange(r, TODAY)]); }
}
for (const c of ['40+25+15', '100-30', '-5', '', '+', '12.5+0.25', '1.2.3', '7+', '.5+.5', '00', '10--5']) add('calcTotal', [c], L.calcTotal(c));

// ---------------------------------------------------------------- calendar and streak
for (const [y, m, w] of [[2026, 11, 0], [2026, 11, 1], [2027, 1, 0], [2028, 1, 6]] as const) add('monthGrid', [y, m, w], L.monthGrid(y, m, w).map(c => [c.key, c.inMonth]));
for (const days of [[], [-1], [0], [-3, -2, -1], [-9, -8, -7, -6, -1, 0], [-5, -3, 0, 1], [-2, 0], [-2], [-9, -8, -6, -5, -4, -2, -1, 0], [-14, -13, -11, -10, -9, -8, -7, -6, -4, -3, -1], [-30, -29, -27, -25, -24, -23]]) { const l = days.map(n => D.addDays(TODAY, n)); const s = L.streakInfo(l, TODAY); add('streakInfo', [l, TODAY], [s.current, s.best, s.activeToday, s.rested]); }

// ---------------------------------------------------------------- checklists
const text = '# trip\n- bag\n* tickets\nnot an item\n- [x] water\n-nospace\n  - inner';
add('parseLines', [text, [1, 4]], C.parseLines(text, [1, 4]).map(l => [l.isItem, l.checked, l.label]));
add('removeChecked', [text, [1, 3]], C.removeChecked(text, [1, 3]));
add('appendItem', ['- a\n\n', ' b '], C.appendItem('- a\n\n', ' b ')); add('appendItem', ['', 'b'], C.appendItem('', 'b'));
for (const [f, t] of [[0, 3], [3, 0], [2, 2], [1, 2]]) { add('moveLine', ['a\nb\nc\nd', f, t], C.moveLine('a\nb\nc\nd', f, t)); add('moveChecked', [[0, 1, 3], f, t], C.moveChecked([0, 1, 3], f, t)); }
for (const [a, b] of [['a\nb\nc', 'a\nx\nb\nc'], ['a\nb\nc', 'a\nc'], ['a\nb\nc', 'z\nb\nc'], ['a\nb\nc', ''], ['a\na\na', 'a\na']]) add('realign', [a, b, [0, 1, 2]], C.realign(a, b, [0, 1, 2]));
add('stripLegacyMarkup', ['- [x] milk\n- [ ] eggs\n- [] tea\nplain [x]'], C.stripLegacyMarkup('- [x] milk\n- [ ] eggs\n- [] tea\nplain [x]'));
add('checkedFromLabels', ['- a\n- b\n- a\n- a', ['a', 'a', 'z']], C.checkedFromLabels('- a\n- b\n- a\n- a', ['a', 'a', 'z']));

// ---------------------------------------------------------------- words
for (const s of ['dsa exam friday 9am !!', 'gym every monday 6:30pm', 'pay rent on 1 january', 'read chapter 9', 'essay friday 5pm', 'mend jacket tomorrow 5pm !', 'call mum tonight', 'water plants daily at 8', 'dentist in 3 days at 14:30',
  'trip 2027-02-01', 'x 2027-02-31', 'party on the 31st of dec at midnight', 'may flowers', 'march 3 meeting', 'meet sat', 'meet on sat', 'next friday lunch', 'next week review', 'tomorrow', 'rent monthly', 'swim every day 7 am', 'lunch at noon', 'day after tomorrow: pack', 'buy 12 eggs',
  'exam 25 december', 'exam 24 december', 'birthday feb 29', 'finish by friday', 'standup every week 10.15am', '9pm film', 'half 13pm', 'shout!! now', 'wow!', 'ÜBUNG morgen friday', 'plan   for   sunday', 'thursday', 'jog weekly tuesday',
  'class every mon and wed 10-11:30am', 'essay due friday 5pm, takes 4 hours', 'trip 26 to 28 december', 'standup every weekday 9:30am for 15 min', 'laundry every weekend', 'yoga every tue, thu & sat 7pm', 'camp 30 december to 2 january', 'camp december 27-29', 'fair friday to sunday', 'fair today until sunday', 'trip 28 to 26 december',
  'learn piano some day', 'someday paint the wall', 'report by tomorrow', 'tax due 3 january at noon', 'pay before next friday', 'stand by me', 'due diligence', 'film 11-1pm', 'film 3-5pm', 'film from 3pm to 5pm', 'shift 22:00-06:00', 'nap tomorrow 2pm for an hour', 'walk about 30 min', 'read for 2 hours and 15 minutes', 'draw takes 1.5 h', 'sleep for a half', 'study for an hour and a half',
  'cook for 0 min', 'cook for 400 hours', 'run 9pm-9pm', 'call by noon', 'bus at 7.45', 'party friday, bring cake', 'every friday', 'essay due friday every week', 'sketch, tomorrow', 'meeting 9am to 10am tomorrow !!']) add('readQuickAdd', [s, TODAY], readQuickAdd(s, TODAY));

// ---------------------------------------------------------------- actions, in order, on one planner
type Op = [string, ...unknown[]];
/** The timer's start, too, is written as local time. */
const after = (d: PersistedData) => ({ ...plain(d), timer: d.timer && { ...d.timer, startedAt: local(d.timer.startedAt) } });
const draft = (o: object) => ({ id: null, repeat: null, title: 'x', cat: 'mild', date: TODAY, time: '09:00', note: '', remind: null, endDate: null, endTime: null, due: false, effort: null, fixed: false, someday: false, steps: [], only: null, ...o });
const actions = A as unknown as Record<string, (d: PersistedData, ...a: unknown[]) => PersistedData>;
const run = (from: PersistedData, ops: Op[]) => {
  const start = migrate({ v: 3, data: from });
  let d = start;
  for (const [name, ...args] of ops) d = actions[name](d, ...args.map(x => (typeof x === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(x) ? ms(x) : x)));
  add('run', [start, ops], after(d));
};
const base = (): PersistedData => ({ ...emptyData(), tasks: sets[0], goals, periods: histories[2][0] });
run(emptyData(), [['addTask', 'a', draft({ title: ' evening ', time: '20:00', note: ' bring it ' }), TODAY], ['addTask', 'b', draft({ title: 'all day', time: null }), TODAY], ['addTask', 'c', draft({ title: '  ' }), TODAY], ['addTask', 'd', draft({ title: 'gym', date: '', repeat: { every: 'week', until: '2026-01-01' } }), TODAY],
  ['moveTask', 'a', -1, TODAY], ['toggleTask', 'd', TODAY], ['moveTask', 'b', 1, TODAY], ['updateTask', 'a', draft({ title: 'later', repeat: { every: 'day', until: null } })], ['toggleTask', 'a', TODAY], ['skipOccurrence', 'a', '2026-12-26'], ['updateTask', 'd', draft({ title: 'gym', date: '2026-12-27' })]]);
for (const t of sets[0].slice(0, 12)) run({ ...emptyData(), tasks: sets[0] }, [['moveTaskToDay', t.id, t.date, D.addDays(TODAY, 3), 'new'], ['moveTask', t.id, 1, TODAY], ['toggleTask', t.id, TODAY], ['updateTask', t.id, draft({ title: 'changed', repeat: t.repeat ? null : { every: 'month', until: null }, date: t.date })]]);
for (const l of sets.slice(1)) {
  const moved = [`new`, 'new2', 'new3'];
  l.forEach((t, i) => {
    const row = t.sessions?.length ? `${t.id}#${t.sessions[0].id}` : t.id;
    const on = L.nextOccurrences({ ...t, done: false }, ms('2026-12-20T00:00'), 1, 40)[0]?.date ?? t.date;
    const to = D.addDays(TODAY, int(-2, 6));
    const time = quarter();
    const ops: Op[][] = [
      [['moveTaskToDay', row, on, to, moved[0], time], ['toggleTask', row, on]],
      [['setTaskLength', row, on, pick([20, 75, 180, 700]), moved[0]], ['moveTaskToDay', t.id, on, to, moved[1], null]],
      [['updateTask', t.id, draft({ title: 'turn', date: to, time, endTime: quarter(), only: t.repeat ? on : null, steps: [{ id: 'q', text: ' go ', doneOn: null }, { id: 'r', text: ' ', doneOn: null }] }), moved[0]], ['toggleStep', t.id, 'p0', on]],
      [['updateTask', t.id, draft({ title: 'due now', date: to, time: null, due: true, effort: 90 })], ['planTask', t.id, [{ id: 'v', date: D.addDays(TODAY, 2), time: '10:00', minutes: 45, done: false }, { id: 'u', date: D.addDays(TODAY, 1), time: '23:30', minutes: 60, done: false }]], ['toggleTask', `${t.id}#u`, TODAY], ['deleteTask', `${t.id}#v`]],
      [['keepForSomeday', t.id, on], ['toggleStep', row, 'p1', on], ['addStep', t.id, { id: 'z', text: 'last bit', doneOn: null }], ['addStep', t.id, { id: 'y', text: ' ', doneOn: null }]],
      [['updateTask', t.id, draft({ title: 'days', date: to, time: i % 2 ? time : null, endDate: D.addDays(to, 2), repeat: { every: pick(['day', 'week', 'month']), until: null, days: [1, 4] }, fixed: true })], ['bringTasksTo', l.map(x => x.id), TODAY], ['toggleStep', t.id, 'p2', TODAY]],
      [['startWork', row, on, 25, `${TODAY}T10:00`], ['extendTimer', 10, `${TODAY}T10:05`], ['extendTimer', 5, `${TODAY}T11:07`], ...(i % 3 ? [['stopTimer', `${TODAY}T11:20`] as Op] : i % 2 ? [['deleteTask', t.id] as Op] : [])],
    ];
    run({ ...emptyData(), tasks: l }, ops[i % ops.length]);
    run({ ...emptyData(), tasks: l }, ops[(i + 3) % ops.length]);
  });
  for (const d of [1, -1]) run({ ...emptyData(), tasks: l }, L.tasksForDate(l, TODAY).filter(t => !t.session).slice(0, 4).map(t => ['moveTask', t.id, d, TODAY] as Op));
}
run(base(), [['startTimer', 'g0', `${TODAY}T22:30`], ['startWork', 't0', TODAY, null, `${TODAY}T22:45`], ['cancelTimer'], ['cancelTimer']]);
run(base(), [['bringTasksTo', sets[0].map(t => t.id), TODAY], ['deleteTask', 't3']]);
run(base(), [['addGoal', 'n', ' sing ', 0.1, 2.6, TODAY], ['updateGoal', 'n', { name: ' ', perDay: 2 }], ['setGoalHours', 'n', TODAY, 30], ['addGoalHours', 'n', TODAY, -23.333], ['setGoalHours', 'g1', TODAY, 0], ['archiveGoal', 'g2', true], ['startTimer', 'g0', `${TODAY}T22:30`], ['startTimer', 'g1', '2026-12-26T01:15'], ['stopTimer', '2026-12-26T18:00'], ['startTimer', 'g3', `${TODAY}T10:00`], ['stopTimer', `${TODAY}T10:00`], ['startTimer', 'g3', `${TODAY}T11:00`], ['deleteGoal', 'g3']]);
for (const [periods] of histories) run({ ...emptyData(), periods }, [['startPeriod', 'n', TODAY, TODAY], ['endPeriod', '2026-12-27'], ['startPeriod', 'm', '2026-12-20', TODAY], ['logPeriod', 'o', '2026-11-20', null, TODAY], ['logPeriod', 'q', '2026-11-18', '2026-12-30', TODAY], ['deletePeriod', 'a']]);
run(emptyData(), [['setBudget', 'month', -5, 200], ['setBudget', 'month', 3000, 200], ['logSpend', 's1', TODAY, 40.5, ' tea '], ['logSpend', 's2', '2026-12-20', 0, 'x'], ['logSpend', 's3', '2026-12-01', 9], ['clearSpends', '2026-12-01', '2026-12-10'], ['addBudgetNote', 'b1', ' ink ', TODAY], ['addBudgetNote', 'b2', 'pen', TODAY], ['toggleBudgetNote', 'b1'], ['clearDoneBudgetNotes']]);
run(emptyData(), [['addList', 'l1', '  ', 'page', 2], ['addList', 'l2', 'ideas', 'board', 1], ['setListContent', 'l1', '- a\n- b', [1]], ['renameList', 'l1', ' things '], ['setListColor', 'l1', 4], ['togglePinnedNote', 'l1'], ['addSticky', 'l2', 'k1', 'one', 0], ['addSticky', 'l2', 'k2', 'two', 1], ['addSticky', 'l2', 'k3', '', 2], ['moveSticky', 'l2', 'k3', 0], ['updateSticky', 'l2', 'k1', { text: 'uno' }], ['deleteSticky', 'l2', 'k2'], ['deleteList', 'l1'], ['markActive', TODAY], ['markActive', TODAY], ['toggleCollapsed', 'goals'], ['toggleSection', 'cycle'], ['setSettings', { currency: '$', weekStart: 1 }]]);

// ---------------------------------------------------------------- undo: one change, then others, then only the first is taken back
const undo = (from: PersistedData, change: Op[], since: Op[]) => {
  const before = migrate({ v: 3, data: from });
  const go = (d: PersistedData, ops: Op[]) => ops.reduce((x, [name, ...args]) => actions[name](x, ...args), d);
  const after = go(before, change);
  add('undo', [before, change, since], plain(revert(go(after, since), before, after)));
};
const noted = (): PersistedData => A.togglePinnedNote(A.addSticky(A.addList(A.addList(base(), 'l1', 'one', 'page', 0), 'l2', 'two', 'board', 1), 'l2', 'k', 'x', 0), 'l1');
undo(base(), [['deleteTask', 't3']], [['toggleTask', 't0', TODAY], ['deleteTask', 't4'], ['deleteGoal', 'g0']]);
undo(base(), [['bringTasksTo', ['t0', 't2', 't4'], TODAY]], [['toggleTask', 't0', TODAY], ['addGoalHours', 'g1', TODAY, 1]]);
undo(base(), [['skipOccurrence', 't1', TODAY]], [['deleteTask', 't0']]);
undo(noted(), [['deleteList', 'l1']], [['renameList', 'l2', 'changed'], ['logSpend', 's', TODAY, 5]]);
undo(noted(), [['deleteSticky', 'l2', 'k']], [['setListColor', 'l1', 3]]);
undo({ ...base(), spends: [{ id: 'a', date: TODAY, amount: 3 }, { id: 'b', date: '2026-12-01', amount: 4 }] }, [['clearSpends', TODAY, TODAY]], [['logSpend', 'c', TODAY, 9]]);
undo(base(), [['startPeriod', 'n', TODAY, TODAY]], [['setBudget', 'day', 10, 0]]);
undo(base(), [['addTask', 'new', draft({}), TODAY]], [['toggleTask', 'new', TODAY]]);
undo(base(), [['setSettings', { currency: '$', weekStart: 1 }]], [['setSettings', { weekStart: 3 }], ['toggleCollapsed', 'goals']]);

// ---------------------------------------------------------------- reading what was saved, whatever version wrote it
const read = (raw: unknown) => add('migrate', [raw], plain(migrate(raw)));
read({ v: 3, data: base() });
read({ v: 2, data: { tasks: [{ id: 'a', title: 'one', date: TODAY, order: 0, time: '10:00' }, { id: 'b', title: 'two', date: TODAY, order: 1, time: '09:00' }, { id: 'c', title: 'three', date: '2026-12-26', order: 2 }], activeDays: ['2026-12-24', 'x', '2026-12-24', '2026-12-01'], settings: { cardOpacity: 0.1, upcomingDays: 500, weekStart: 9, artworkUrl: 'https://elsewhere.example/a.png', cycleLength: 90 } } });
read({ v: 3, data: { tasks: [{ id: 'a', title: 'a', date: TODAY, time: '10:00', endTime: '9:00', effort: 0, steps: [{ text: ' one ' }, { id: 's', text: '' }, 3, { id: 'k', text: 'two', doneOn: 'x' }].slice(1), sessions: [{ id: 'q', date: TODAY, time: '10:00', minutes: 30 }] }, { id: 'b', title: 'b', date: TODAY, due: true, effort: '90.4', worked: -3, sessions: [{ id: 'q', date: TODAY, time: '10:00', minutes: 3000 }, { id: 'w', date: 'x', time: '10:00', minutes: 30 }, { id: 'e', date: TODAY, time: '1', minutes: 30 }], repeat: { every: 'week', days: [1] } }, { id: 'c', title: 'c', date: TODAY, repeat: { every: 'week', days: [5] } }, { id: 'd', title: 'd', date: TODAY, repeat: { every: 'week', days: [2, 9, '1', 2, 0] }, someday: 1 }],
  activeDays: [], timer: { taskId: 'b#q', date: TODAY, startedAt: 5, minutes: 900 }, settings: { look: 'matcha', dayStart: '09:30', dayEnd: '11:00', dailyLimit: 5, restDays: [0, 1, 2, 3, 4, 5, 6], bestTime: 'evening', remindBy: null, tabs: ['cycle', 'cycle', 'x'], wrapped: TODAY, slimSide: true, showKeys: true } } });
read({ v: 3, data: { tasks: [], activeDays: [], timer: { taskId: 'gone', date: TODAY, startedAt: 5 }, settings: { look: 'neon', dayStart: '07:15', dayEnd: '23:00', dailyLimit: 9000, bestTime: 'night', remindBy: -4, tabs: ['budget'], wrapped: 'x' } } });
read({ tasks: [{ id: 7, title: ' old ', date: '2026-02-31' }, { id: 8, title: ' kept ', date: '2026-02-01', time: '25:00', cat: 'exam', remind: '15' }, { id: 9, title: '', date: TODAY }, null, 4], goals: [{ id: 'g', name: 'draw', perDay: 0, targetD: 3.4, ticks: ['2026-01-02', 'x'] }, { name: '' }], period: { id: 'p', start: '2026-03-01', cycle: 200 }, notes: [{ id: 'n', text: ' milk ', date: 'x' }], lists: [{ id: 'l', title: '', text: '- [x] a\n- b' }, { id: 'm', title: 'by words', text: '- a\n- a', checked: ['a'] }, {}], budget: { scope: 'year', amount: '-4', saving: '12.5' }, spends: [{ id: 's', date: TODAY, amount: '12' }, { id: 'z', date: TODAY, amount: 0 }], activeDays: [], timer: { goalId: 'g', startedAt: 5 } });

// ---------------------------------------------------------------- one planner on several devices
/** Without a goal that has no first day: every app gives it one of its own. */
const begun = (d: PersistedData) => { const p = plain(d) as PersistedData; return { ...p, goals: p.goals.map(g => ({ ...g, startDate: g.startDate || TODAY })) }; };
/** Everything two devices did, and every meeting between them, asked one by one. */
const life = (start: [PersistedData, PersistedData], steps: [who: 0 | 1, what: ((d: PersistedData) => PersistedData) | 'meet', at: number][]) => {
  const l = start.map((x, i) => { const d = begun(x), s = Y.join(`d${i}`, d); add('syncJoin', [`d${i}`, d], s); return { d, s }; });
  for (const [who, what, at] of steps) {
    const x = l[who];
    if (what === 'meet') {
      const s = Y.merge(x.s, l[1 - who].s.all); add('syncMerge', [x.s, l[1 - who].s.all], s);
      const d = plain(Y.build(s.all, x.d)); add('syncBuild', [s.all, x.d], d); x.s = s; x.d = d;
    } else {
      const d = plain(what(x.d)), was = Y.flatten(x.d), now = Y.flatten(d), s = Y.stamp(x.s, was, now, at);
      add('syncStamp', [x.s, x.d, d, at], s); x.s = s; x.d = d;
    }
  }
};
for (const d of [begun(base()), begun(noted())]) add('syncFlat', [d], Y.flatten(d));
const wrote = (text: string) => (d: PersistedData) => A.setListContent(d, 'l1', text, [1]);
life([noted(), emptyData()], [[1, 'meet', 0], [0, wrote('one\n- two'), 500], [1, wrote('one\n- three'), 501], [0, 'meet', 0], [1, 'meet', 0], [1, d => A.deleteTask(A.setSettings(d, { look: 'matcha', remindBy: null }), 't0'), 600], [0, d => A.toggleTask(A.addSticky(d, 'l2', 'a/b~', 'é', 2), 't1', TODAY), 1e15], [0, 'meet', 0], [1, 'meet', 0], [0, d => A.logPeriod(d, 'p1', TODAY, null, TODAY), 5], [1, d => A.logPeriod(d, 'p2', TODAY, TODAY, TODAY), 6], [0, 'meet', 0], [1, 'meet', 0], [0, d => A.deleteList(d, 'l1'), 7], [1, 'meet', 0]]);

let out = JSON.stringify({ today: TODAY, sets, cases });
const at = out.indexOf('"cases":');
out = out.slice(0, at) + sets.reduce((t, l, i) => t.replaceAll(JSON.stringify(l), `{"set":${i}}`), out.slice(at));
writeFileSync(new URL('./vectors.json', import.meta.url), `${out.replaceAll('{"f":', '\n{"f":')}\n`);
console.log(`${cases.length} cases`);
