import assert from 'node:assert/strict';
import test from 'node:test';
import * as A from '@/lib/actions';
import { nextStep, occurrencesInRange, slippedTasks, somedayTasks, streakInfo, tasksForDate, upcomingReminders } from '@/lib/logic';
import { migrate } from '@/lib/persist';
import { lengthOf } from '@/lib/shape';
import { addDays } from '@/lib/date';
import { daily, draft, emptyData, titles, TODAY, weekly } from './helpers';

const one = (o: Parameters<typeof draft>[0]) => A.addTask(emptyData(), 'a', draft(o), TODAY);
const at = (s: string) => new Date(`${TODAY}T${s}`).getTime();

test('something that takes days is on every one of them, and on no other', () => {
  const d = one({ title: 'trip', time: null, endDate: '2026-12-28' });
  for (const [day, n] of [['2026-12-24', 0], [TODAY, 1], ['2026-12-27', 1], ['2026-12-28', 1], ['2026-12-29', 0]] as const) assert.equal(titles(d, day).length, n, day);
  const range = occurrencesInRange(d.tasks, '2026-12-27', '2026-12-31');
  assert.deepEqual([...range.keys()], ['2026-12-27', '2026-12-28']);
  // It has not slipped past until its last day has.
  assert.equal(slippedTasks(d.tasks, '2026-12-28').length, 0);
  assert.equal(slippedTasks(d.tasks, '2026-12-29').length, 1);
});

test('an evening past midnight belongs to the day it began', () => {
  const d = one({ title: 'party', time: '22:00', endTime: '02:00' });
  assert.equal(d.tasks[0].endDate, '2026-12-26');
  assert.equal(lengthOf(d.tasks[0]), 240);
  assert.deepEqual([titles(d).length, titles(d, '2026-12-26').length], [1, 0]);
});

test('ends that make no sense are dropped', () => {
  assert.equal(one({ time: null, endTime: '10:00' }).tasks[0].endTime, undefined);
  assert.equal(one({ endDate: '2026-12-20', endTime: '10:00' }).tasks[0].endDate, undefined);
  assert.equal(one({ time: null, repeat: daily, endDate: '2026-12-28' }).tasks[0].endDate, undefined);
  // An exact copy of what was stored comes back from a backup.
  const d = one({ title: 'essay', due: true, effort: 120, steps: [{ id: 's', text: 'open the file', doneOn: null }] });
  assert.deepEqual(migrate({ v: 3, data: d }).tasks, d.tasks);
});

test('a class on two weekdays comes round on both, starting on the first of them', () => {
  const d = one({ title: 'class', repeat: { every: 'week', until: null, days: [1, 3] }, fixed: true, endTime: '10:30' });
  assert.equal(d.tasks[0].date, '2026-12-28');
  assert.deepEqual([...occurrencesInRange(d.tasks, TODAY, '2027-01-07').keys()], ['2026-12-28', '2026-12-30', '2027-01-04', '2027-01-06']);
});

test('moving to another time keeps the length, across midnight too', () => {
  let d = one({ time: '09:00', endTime: '10:30' });
  d = A.moveTaskToDay(d, 'a', TODAY, '2026-12-27', 'n', '23:00');
  assert.deepEqual([d.tasks[0].date, d.tasks[0].time, d.tasks[0].endDate, d.tasks[0].endTime], ['2026-12-27', '23:00', '2026-12-28', '00:30']);
  d = A.moveTaskToDay(d, 'a', '2026-12-27', '2026-12-27', 'n', '09:00');
  assert.deepEqual([d.tasks[0].endDate, d.tasks[0].endTime], [undefined, '10:30']);
  d = A.setTaskLength(d, 'a', '2026-12-27', 45, 'n');
  assert.equal(d.tasks[0].endTime, '09:45');
});

test('moving or changing one turn of a repeat leaves the others', () => {
  let d = one({ title: 'gym', repeat: weekly, time: '18:00', endTime: '19:00' });
  d = A.moveTaskToDay(d, 'a', TODAY, TODAY, 'b', '20:00');
  assert.deepEqual(tasksForDate(d.tasks, TODAY).map(t => [t.id, t.time, t.endTime]), [['b', '20:00', '21:00']]);
  assert.equal(tasksForDate(d.tasks, '2027-01-01')[0].time, '18:00');
  d = A.updateTask(d, 'a', draft({ title: 'swim', repeat: weekly, date: '2027-01-01', only: '2027-01-01' }), 'c');
  assert.deepEqual([titles(d, '2027-01-01'), titles(d, '2027-01-08')], [['swim'], ['gym']]);
});

test('steps are ticked once, or afresh on every turn of a repeat', () => {
  const steps = [{ id: '1', text: 'shoes on', doneOn: null }, { id: '2', text: 'go', doneOn: null }];
  let d = one({ repeat: daily, steps });
  const on = (day: string) => nextStep(tasksForDate(d.tasks, day)[0])?.text;
  d = A.toggleStep(d, 'a', '1', TODAY);
  assert.deepEqual([on(TODAY), on('2026-12-26')], ['go', 'shoes on']);
  d = A.toggleStep(d, 'a', '1', TODAY);
  assert.equal(on(TODAY), 'shoes on');
});

test('someday is on no day until it is given one', () => {
  let d = one({ title: 'learn to juggle', someday: true });
  assert.deepEqual([titles(d), somedayTasks(d.tasks).length, slippedTasks(d.tasks, '2027-01-05').length], [[], 1, 0]);
  d = A.moveTaskToDay(d, 'a', TODAY, TODAY, 'n');
  // Same day it was written down, so it has to be asked for by time or by bringing it.
  d = A.bringTasksTo(d, ['a'], TODAY);
  assert.deepEqual([titles(d), somedayTasks(d.tasks).length], [['learn to juggle'], 0]);
});

test('a class never slips past, and a deadline says it is one', () => {
  const d = one({ title: 'lecture', date: '2026-12-20', fixed: true });
  assert.equal(slippedTasks(d.tasks, TODAY).length, 0);
  const e = one({ title: 'essay', due: true, time: '17:00', remind: 60, steps: [{ id: 's', text: 'open the file', doneOn: null }] });
  assert.equal(upcomingReminders(e.tasks, at('09:00'), 3)[0].body, 'due in an hour. first step: open the file');
});

test('one day off a week keeps a run going, two do not', () => {
  const on = (...days: number[]) => streakInfo(days.map(n => addDays(TODAY, n)), TODAY);
  assert.deepEqual([on(-3, -2, -1).current, on(-4, -3, -1, 0).current, on(-4, -3, -2).current], [3, 4, 3]);
  assert.equal(on(-4, -3, -2).rested, true);
  assert.equal(on(-5, -4, -1, 0).current, 2);
  assert.equal(on(-6, -4, -2, 0).current, 2);
  assert.equal(on(-10, -8, -7, -6, -5, -4, -3, -1, 0).current, 9);
  assert.equal(on().current, 0);
});

test('a timer on a task adds up what it really took', () => {
  let d = A.startWork(one({ title: 'essay', due: true, effort: 60 }), 'a', TODAY, 25, 0);
  d = A.extendTimer(d, 5, 10 * 60000);
  assert.equal(d.timer?.minutes, 30);
  d = A.stopTimer(d, 40 * 60000);
  assert.deepEqual([d.tasks[0].worked, d.timer], [40, null]);
});
