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
 * depend on where they are checked.
 */
import { writeFileSync } from 'node:fs';
import * as A from '@/lib/actions';
import * as C from '@/lib/checklist';
import * as D from '@/lib/date';
import { emptyData } from '@/lib/defaults';
import * as L from '@/lib/logic';
import { migrate } from '@/lib/persist';
import { revert } from '@/lib/undo';
import { readQuickAdd } from '@/lib/quickAdd';
import type { Goal, PeriodEntry, PersistedData, Task } from '@/lib/types';

const TODAY = '2026-12-25';
const cases: { f: string; a: unknown[]; r: unknown }[] = [];
const add = (f: string, a: unknown[], r: unknown) => { cases.push({ f, a, r: r === undefined ? null : r }); };

const ms = (local: string) => new Date(local).getTime();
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

// ---------------------------------------------------------------- tasks
const task = (i: number): Task => {
  const repeat = rnd() < 0.45 ? { every: pick(['day', 'week', 'month'] as const), until: rnd() < 0.3 ? D.addDays(TODAY, int(-5, 40)) : null } : null;
  const date = D.addDays(TODAY, repeat ? int(-60, 10) : int(-35, 35));
  const near = Array.from({ length: 5 }, () => D.addDays(TODAY, int(-8, 8)));
  return {
    id: `t${i}`, title: `task ${i}`, cat: pick(['mild', 'important', 'vimp']), date,
    time: rnd() < 0.25 ? null : `${String(int(0, 23)).padStart(2, '0')}:${pick(['00', '15', '30', '45'])}`,
    done: !repeat && rnd() < 0.3, remind: rnd() < 0.4 ? pick([0, 10, 60, 1440]) : null, repeat,
    doneDates: repeat ? near.slice(0, 2) : [], skipDates: repeat ? near.slice(3, 4) : [],
    order: !repeat && rnd() < 0.2 ? int(1, 4) : 0,
    ...(repeat && rnd() < 0.4 ? { dayOrder: { [TODAY]: int(1, 5) } } : {}),
    createdAt: 1700000000000 + i,
  };
};
const brief = (l: Task[]) => l.map(t => [t.id, t.date, t.done]);
const sets = [0, 1, 2, 3].map(k => Array.from({ length: 16 }, (_, i) => task(k * 100 + i)));
for (const tasks of sets) {
  for (const n of [-7, -1, 0, 1, 6]) add('tasksForDate', [tasks, D.addDays(TODAY, n)], brief(L.tasksForDate(tasks, D.addDays(TODAY, n))));
  add('openFirst', [tasks, TODAY], brief(L.openFirst(L.tasksForDate(tasks, TODAY))));
  add('occurrencesInRange', [tasks, '2026-11-29', '2027-01-09'], Object.fromEntries([...L.occurrencesInRange(tasks, '2026-11-29', '2027-01-09')].sort((a, b) => a[0].localeCompare(b[0])).map(([d, l]) => [d, brief(l)])));
  for (const h of ['00:10', '13:20']) add('upcomingTasks', [tasks, `${TODAY}T${h}`, 30], brief(L.upcomingTasks(tasks, ms(`${TODAY}T${h}`), 30)));
  add('slippedTasks', [tasks, TODAY], brief(L.slippedTasks(tasks, TODAY)));
  add('leadTask', [tasks, TODAY], L.leadTask(L.tasksForDate(tasks, TODAY))?.id ?? null);
  add('upcomingReminders', [tasks, `${TODAY}T08:00`, 14], L.upcomingReminders(tasks, ms(`${TODAY}T08:00`), 14).map(r => [r.key, r.taskId, r.date, r.title, r.body, local(r.at)]));
}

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
for (const days of [[], [-1], [0], [-3, -2, -1], [-9, -8, -7, -6, -1, 0], [-5, -3, 0, 1]]) { const l = days.map(n => D.addDays(TODAY, n)); const s = L.streakInfo(l, TODAY); add('streakInfo', [l, TODAY], [s.current, s.best, s.activeToday]); }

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
  'exam 25 december', 'exam 24 december', 'birthday feb 29', 'finish by friday', 'standup every week 10.15am', '9pm film', 'half 13pm', 'shout!! now', 'wow!', 'ÜBUNG morgen friday', 'plan   for   sunday', 'thursday', 'jog weekly tuesday']) add('readQuickAdd', [s, TODAY], readQuickAdd(s, TODAY));

// ---------------------------------------------------------------- actions, in order, on one planner
type Op = [string, ...unknown[]];
const plain = (d: PersistedData) => JSON.parse(JSON.stringify(d, (k, v) => (k === 'createdAt' || k === 'updatedAt' ? 0 : v))) as PersistedData;
const draft = (o: object) => ({ id: null, repeat: null, title: 'x', cat: 'mild', date: TODAY, time: '09:00', note: '', remind: null, ...o });
const actions = A as unknown as Record<string, (d: PersistedData, ...a: unknown[]) => PersistedData>;
const run = (from: PersistedData, ops: Op[]) => {
  // Through the same door as a saved planner, so no case starts from a state that cannot exist.
  const start = migrate({ v: 3, data: from });
  let d = start;
  for (const [name, ...args] of ops) d = actions[name](d, ...args.map(x => (typeof x === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(x) ? ms(x) : x)));
  add('run', [start, ops], plain(d));
};
const base = (): PersistedData => ({ ...emptyData(), tasks: sets[0], goals, periods: histories[2][0] });
run(emptyData(), [['addTask', 'a', draft({ title: ' evening ', time: '20:00', note: ' bring it ' }), TODAY], ['addTask', 'b', draft({ title: 'all day', time: null }), TODAY], ['addTask', 'c', draft({ title: '  ' }), TODAY], ['addTask', 'd', draft({ title: 'gym', date: '', repeat: { every: 'week', until: '2026-01-01' } }), TODAY],
  ['moveTask', 'a', -1, TODAY], ['toggleTask', 'd', TODAY], ['moveTask', 'b', 1, TODAY], ['updateTask', 'a', draft({ title: 'later', repeat: { every: 'day', until: null } })], ['toggleTask', 'a', TODAY], ['skipOccurrence', 'a', '2026-12-26'], ['updateTask', 'd', draft({ title: 'gym', date: '2026-12-27' })]]);
for (const t of sets[0].slice(0, 12)) run({ ...emptyData(), tasks: sets[0] }, [['moveTaskToDay', t.id, t.date, D.addDays(TODAY, 3), 'new'], ['moveTask', t.id, 1, TODAY], ['toggleTask', t.id, TODAY], ['updateTask', t.id, draft({ title: 'changed', repeat: t.repeat ? null : { every: 'month', until: null }, date: t.date })]]);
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

// ---------------------------------------------------------------- reading what was saved, whatever version wrote it
const read = (raw: unknown) => add('migrate', [raw], plain(migrate(raw)));
read({ v: 3, data: base() });
read({ v: 2, data: { tasks: [{ id: 'a', title: 'one', date: TODAY, order: 0, time: '10:00' }, { id: 'b', title: 'two', date: TODAY, order: 1, time: '09:00' }, { id: 'c', title: 'three', date: '2026-12-26', order: 2 }], activeDays: ['2026-12-24', 'x', '2026-12-24', '2026-12-01'], settings: { cardOpacity: 0.1, upcomingDays: 500, weekStart: 9, artworkUrl: 'https://elsewhere.example/a.png', cycleLength: 90 } } });
read({ tasks: [{ id: 7, title: ' old ', date: '2026-02-31' }, { id: 8, title: ' kept ', date: '2026-02-01', time: '25:00', cat: 'exam', remind: '15' }, { id: 9, title: '', date: TODAY }, null, 4], goals: [{ id: 'g', name: 'draw', perDay: 0, targetD: 3.4, ticks: ['2026-01-02', 'x'] }, { name: '' }], period: { id: 'p', start: '2026-03-01', cycle: 200 }, notes: [{ id: 'n', text: ' milk ', date: 'x' }], lists: [{ id: 'l', title: '', text: '- [x] a\n- b' }, { id: 'm', title: 'by words', text: '- a\n- a', checked: ['a'] }, {}], budget: { scope: 'year', amount: '-4', saving: '12.5' }, spends: [{ id: 's', date: TODAY, amount: '12' }, { id: 'z', date: TODAY, amount: 0 }], activeDays: [], timer: { goalId: 'g', startedAt: 5 } });

writeFileSync(new URL('./vectors.json', import.meta.url), `${JSON.stringify({ today: TODAY, cases }, null, 0).replaceAll('{"f":', '\n{"f":')}\n`);
console.log(`${cases.length} cases`);
