import assert from 'node:assert/strict';
import test from 'node:test';
import * as A from '@/lib/actions';
import { dueIn } from '@/lib/date';
import { openFirst, slippedTasks, tasksForDate, upcomingReminders, upcomingTasks } from '@/lib/logic';
import { migrate } from '@/lib/persist';
import { daily, draft, emptyData, titles, TODAY, weekly } from './helpers';

const day = () => {
  let d = A.addTask(emptyData(), 'e', draft({ title: 'evening', time: '20:00' }), TODAY);
  d = A.addTask(d, 'm', draft({ title: 'morning', time: '08:00' }), TODAY);
  return A.addTask(d, 'a', draft({ title: 'all day', time: null }), TODAY);
};

test('a day sorts all-day first, then by time, whatever order things were added in', () => {
  assert.deepEqual(titles(day()), ['all day', 'morning', 'evening']);
});

test('a day arranged by hand keeps its order, and a new task goes last', () => {
  let d = A.moveTask(day(), 'e', -1, TODAY);
  assert.deepEqual(titles(d), ['all day', 'evening', 'morning']);
  d = A.addTask(d, 'n', draft({ title: 'new', time: '06:00' }), TODAY);
  assert.deepEqual(titles(d), ['all day', 'evening', 'morning', 'new']);
});

test('a repeating task can be moved on any day it lands on, and only on that day', () => {
  let d = A.addTask(day(), 'g', draft({ title: 'gym', date: '2026-12-18', time: '18:00', repeat: weekly }), TODAY);
  d = A.addTask(d, 'x', draft({ title: 'early', date: '2027-01-01', time: '07:00' }), TODAY);
  assert.deepEqual(titles(d), ['all day', 'morning', 'gym', 'evening']);
  d = A.moveTask(d, 'g', -1, TODAY);
  assert.deepEqual(titles(d), ['all day', 'gym', 'morning', 'evening']);
  assert.deepEqual(titles(d, '2027-01-01'), ['early', 'gym']);
});

test('moving past either end changes nothing', () => {
  const d = day();
  assert.equal(A.moveTask(d, 'a', -1, TODAY), d);
  assert.equal(A.moveTask(d, 'e', 1, TODAY), d);
});

test('clearing the date in the editor keeps the task where it was', () => {
  const d = A.updateTask(day(), 'm', draft({ title: 'morning', date: '' }));
  assert.equal(d.tasks.find(t => t.id === 'm')?.date, TODAY);
  assert.equal(migrate({ v: 3, data: d }).tasks.length, 3);
});

test('a repeat that ends before it starts still happens once', () => {
  const d = A.addTask(emptyData(), 'a', draft({ repeat: { every: 'day', until: '2026-12-01' } }), TODAY);
  assert.equal(titles(d).length, 1);
  assert.equal(titles(d, '2026-12-26').length, 0);
});

test('a tick survives turning a repeat on and off', () => {
  let d = A.toggleTask(A.addTask(emptyData(), 'a', draft(), TODAY), 'a', TODAY);
  d = A.updateTask(d, 'a', draft({ repeat: daily }));
  assert.equal(tasksForDate(d.tasks, TODAY)[0].done, true);
  assert.equal(tasksForDate(d.tasks, '2026-12-26')[0].done, false);
  d = A.updateTask(d, 'a', draft());
  assert.equal(tasksForDate(d.tasks, TODAY)[0].done, true);
});

test('moving one occurrence leaves the rest of the series alone', () => {
  let d = A.addTask(emptyData(), 'g', draft({ title: 'gym', repeat: weekly }), TODAY);
  d = A.moveTaskToDay(d, 'g', '2027-01-01', '2027-01-03', 'copy');
  assert.deepEqual(titles(d, '2027-01-01'), []);
  assert.deepEqual(titles(d, '2027-01-03'), ['gym']);
  assert.deepEqual(titles(d, '2027-01-08'), ['gym']);
  assert.equal(d.tasks.find(t => t.id === 'copy')?.repeat, null);
});

test('tasks whose day went by are found, and can be brought forward together', () => {
  let d = A.addTask(day(), 'o', draft({ title: 'old', date: '2026-12-20' }), TODAY);
  d = A.addTask(d, 'r', draft({ title: 'habit', date: '2026-12-20', repeat: daily }), TODAY);
  d = A.addTask(d, 'z', draft({ title: 'ancient', date: '2026-01-01' }), TODAY);
  assert.deepEqual(slippedTasks(d.tasks, TODAY).map(t => t.id), ['o']);
  d = A.bringTasksTo(d, ['o'], TODAY);
  assert.deepEqual(slippedTasks(d.tasks, TODAY), []);
  assert.ok(titles(d).includes('old'));
});

test('an all-day task counts down in days, not in hours to midnight', () => {
  const now = new Date(2026, 11, 25, 15, 0).getTime();
  assert.equal(dueIn('2026-12-26', null, now, TODAY), '1 day left');
  assert.equal(dueIn('2026-12-25', '17:00', now, TODAY), '2 hrs left');
});

test('a repeating reminder comes round every time and never in the past', () => {
  const now = new Date(2026, 11, 25, 12, 0).getTime();
  const d = A.addTask(emptyData(), 'a', draft({ time: '09:00', remind: 30, repeat: daily }), TODAY);
  const all = upcomingReminders(d.tasks, now, 7);
  assert.equal(all.length, 7);
  assert.ok(all.every(r => r.at > now));
  assert.equal(all[0].date, '2026-12-26');
});

test('finished tasks sit after open ones, and a move never crosses between them', () => {
  let d = day();
  const first = tasksForDate(d.tasks, TODAY)[0];
  d = A.toggleTask(d, first.id, TODAY);
  const list = openFirst(tasksForDate(d.tasks, TODAY));
  assert.equal(list[list.length - 1].id, first.id);
  const lastOpen = list[list.length - 2];
  assert.equal(A.moveTask(d, lastOpen.id, 1, TODAY), d);
  assert.equal(A.moveTask(d, first.id, -1, TODAY), d);
});

test('a daily habit is not news, so it stays out of what is ahead', () => {
  const d = A.addTask(day(), 'w', draft({ title: 'water the plants', time: '10:00', remind: 0, repeat: daily }), TODAY);
  const now = new Date(`${TODAY}T07:00`).getTime();
  const ahead = upcomingTasks(d.tasks, now, 30);
  assert.deepEqual(ahead.map(t => t.title).includes('water the plants'), false);
  // It still rings, though: only the list leaves it out.
  assert.ok(upcomingReminders(d.tasks, now, 7).length >= 7);
});
