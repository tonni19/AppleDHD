import assert from 'node:assert/strict';
import test from 'node:test';
import * as A from '@/lib/actions';
import { tasksForDate } from '@/lib/logic';
import { agendaOn, blocksOn, freeOn, guessFactor, missedWork, nextFree, nowState, overlapping, planWork } from '@/lib/plan';
import type { Draft, PersistedData } from '@/lib/types';
import { draft, emptyData, TODAY } from './helpers';

const S = emptyData().settings;
const at = (s: string, day = TODAY) => new Date(`${day}T${s}`).getTime();
const make = (list: [string, Partial<Draft>][]): PersistedData => list.reduce((d, [id, o]) => A.addTask(d, id, draft({ title: id, ...o }), TODAY), emptyData());
const none = new Set<string>();

test('things at the same time sit side by side, and only those', () => {
  const d = make([['a', { time: '09:00', endTime: '11:00' }], ['b', { time: '10:00', endTime: '12:00' }], ['c', { time: '11:30', endTime: '12:30' }], ['d', { time: '14:00' }]]);
  assert.deepEqual(blocksOn(d.tasks, TODAY).map(b => [b.task.id, b.lane, b.lanes]), [['a', 0, 2], ['b', 1, 2], ['c', 0, 2], ['d', 0, 1]]);
  assert.deepEqual(overlapping(d.tasks, d.tasks[1]).map(t => t.id), ['a', 'c']);
});

test('a night out fills the start of the next day', () => {
  const d = make([['party', { time: '22:00', endTime: '02:00' }]]);
  assert.deepEqual(blocksOn(d.tasks, '2026-12-26').map(b => [b.start, b.end, b.tail]), [[0, 120, true]]);
});

test('free time is what is left between things, from now on', () => {
  const d = make([['a', { time: '09:00', endTime: '11:00' }], ['b', { time: '18:00', endTime: '21:50' }]]);
  assert.deepEqual(freeOn(d.tasks, TODAY, S), [{ start: 480, end: 540 }, { start: 660, end: 1080 }]);
  assert.deepEqual(freeOn(d.tasks, TODAY, S, 720), [{ start: 720, end: 1080 }]);
  assert.deepEqual(nextFree(d.tasks, 420, S, at('12:00')), { date: '2026-12-26', time: '08:00' });
  assert.deepEqual(agendaOn(d.tasks, TODAY, S, 720).map(e => e.kind), ['free', 'block']);
});

test('work is planned in pieces before the deadline, one a day, in free time', () => {
  const d = make([['essay', { date: '2026-12-29', time: '17:00', due: true, effort: 180 }], ['class', { date: '2026-12-26', time: '09:00', endTime: '12:00', fixed: true }]]);
  const { slots, short } = planWork(d.tasks, d.tasks[0], S, at('20:00'));
  assert.equal(short, 0);
  assert.deepEqual(slots, [
    { date: TODAY, time: '20:15', minutes: 60 },
    { date: '2026-12-26', time: '12:15', minutes: 60 },
    { date: '2026-12-27', time: '10:00', minutes: 60 },
  ]);
});

test('a plan keeps to the daily limit and rest days, and says what found no room', () => {
  const d = make([['essay', { date: '2026-12-27', time: null, due: true, effort: 600 }]]);
  const plan = planWork(d.tasks, d.tasks[0], { ...S, dailyLimit: 120, restDays: [6] }, at('08:00'));
  assert.deepEqual([...new Set(plan.slots.map(s => s.date))], [TODAY, '2026-12-27']);
  assert.equal(plan.short, 360);
  assert.equal(plan.slots.reduce((n, s) => n + s.minutes, 0), 240);
});

test('planned pieces never overlap each other or anything else', () => {
  const d = make([['essay', { date: '2026-12-27', time: '12:00', due: true, effort: 900 }], ['a', { time: '10:00', endTime: '11:10' }], ['b', { date: '2026-12-26', time: '15:20', endTime: '16:00' }]]);
  const { slots } = planWork(d.tasks, d.tasks[0], { ...S, dailyLimit: 720 }, at('07:00'));
  const done = A.planTask(d, 'essay', slots.map((s, i) => ({ ...s, id: `s${i}`, done: false })));
  for (const day of [TODAY, '2026-12-26', '2026-12-27']) assert.ok(blocksOn(done.tasks, day).every(b => b.lanes === 1), day);
  assert.ok(slots.every(s => s.minutes >= 25 && (s.date < '2026-12-27' || s.time < '12:00')));
});

test('planned time shows as rows that can be ticked, moved and taken off', () => {
  let d = make([['essay', { date: '2026-12-29', due: true, effort: 60 }]]);
  d = A.planTask(d, 'essay', [{ id: 's', date: TODAY, time: '10:00', minutes: 60, done: false }]);
  assert.deepEqual(tasksForDate(d.tasks, TODAY).map(t => [t.id, t.endTime]), [['essay#s', '11:00']]);
  assert.deepEqual([missedWork(d.tasks, TODAY, 600).length, missedWork(d.tasks, TODAY, 660).length], [0, 1]);
  d = A.moveTaskToDay(d, 'essay#s', TODAY, '2026-12-26', 'n', '15:00');
  assert.equal(tasksForDate(d.tasks, '2026-12-26')[0].time, '15:00');
  d = A.toggleTask(d, 'essay#s', '2026-12-26');
  assert.equal(tasksForDate(d.tasks, '2026-12-26')[0].done, true);
  assert.equal(A.deleteTask(d, 'essay#s').tasks[0].sessions, undefined);
});

test('one thing is offered at a time: what is on, else something that fits before the next', () => {
  const d = make([
    ['call', { time: null, effort: 15 }],
    ['report', { time: null, effort: 240, cat: 'vimp' }],
    ['gym', { time: '18:00', endTime: '19:00' }],
  ]);
  const state = (time: string, passed: ReadonlySet<string> = none, tasks = d.tasks) => { const s = nowState(tasks, TODAY, at(time), null, passed); return [s.kind, s.task?.id ?? null, s.others]; };
  assert.deepEqual(state('12:00'), ['pick', 'report', 1]);
  assert.deepEqual(state('17:00'), ['pick', 'call', 1]);
  // Waving one away offers the next, and the one waved away can still be come back to.
  assert.deepEqual(state('17:00', new Set(['call'])), ['pick', 'report', 1]);
  assert.deepEqual(state('17:55'), ['soon', 'gym', 2]);
  assert.deepEqual(state('18:10'), ['now', 'gym', 2]);
  assert.deepEqual(state('18:10', none, []), ['free', null, 0]);
  const all = d.tasks.map(t => ({ ...t, done: true }));
  assert.deepEqual(state('12:00', none, all), ['clear', null, 0]);
  assert.equal(nowState(d.tasks, TODAY, at('12:00'), { goalId: null, taskId: 'call', date: TODAY, minutes: 25, startedAt: 1 }, none).kind, 'timing');
});

test('guesses are only judged once there are a few', () => {
  const done = (worked: number, i: number) => ({ ...make([['x', { time: null, effort: 30 }]]).tasks[0], id: String(i), worked, done: true });
  assert.equal(guessFactor([45, 60].map(done)), null);
  assert.equal(guessFactor([45, 60, 30].map(done)), 1.5);
});
