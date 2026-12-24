import assert from 'node:assert/strict';
import test from 'node:test';
import * as A from '@/lib/actions';
import { calcTotal, goalStats, money, perDayBudget, scopeRange } from '@/lib/logic';
import { emptyData, TODAY } from './helpers';

test('a monthly budget is exactly that amount in every month', () => {
  for (const day of ['2026-12-25', '2026-02-10', '2026-04-10']) {
    const range = scopeRange('month', day, 0);
    assert.equal(Math.round(perDayBudget({ scope: 'month', amount: 3000, saving: 0 }, day) * range.days), 3000);
  }
});

test('money shows cents when there are any', () => {
  assert.equal(money(12.75, '$'), '$12.75');
  assert.equal(money(12.5, '$'), '$12.50');
  assert.equal(money(1200, '৳'), '৳1,200');
});

test('the keypad adds and subtracts what was typed', () => {
  assert.equal(calcTotal('40+25-15'), 50);
  assert.equal(calcTotal('0.1+0.2'), 0.3);
  assert.equal(calcTotal(''), 0);
});

const goal = () => A.addGoal(emptyData(), 'g', 'draw', 2, 10, TODAY);

test('a quarter of an hour stays a quarter of an hour', () => {
  assert.equal(A.setGoalHours(goal(), 'g', TODAY, 0.25).goals[0].log[TODAY], 0.25);
});

test('the timer logs its time, on each side of midnight', () => {
  const from = new Date(2026, 11, 25, 23, 30).getTime();
  const d = A.stopTimer(A.startTimer(goal(), 'g', from), from + 3600000);
  assert.equal(d.timer, null);
  assert.deepEqual(d.goals[0].log, { '2026-12-25': 0.5, '2026-12-26': 0.5 });
});

test('a mis-tap logs nothing, and a forgotten timer is capped', () => {
  const from = new Date(2026, 11, 25, 9, 0).getTime();
  assert.deepEqual(A.stopTimer(A.startTimer(goal(), 'g', from), from + 20000).goals[0].log, {});
  assert.equal(A.stopTimer(A.startTimer(goal(), 'g', from), from + 30 * 3600000).goals[0].log[TODAY], 8);
});

test('deleting a goal stops its timer', () => {
  assert.equal(A.deleteGoal(A.startTimer(goal(), 'g', 1), 'g').timer, null);
});

test('progress is measured against the days that have passed', () => {
  const s = goalStats({ ...goal().goals[0], startDate: '2026-12-24', log: { '2026-12-24': 1 } }, TODAY);
  assert.equal(s.expectedByNow, 4);
  assert.equal(s.hoursDone, 1);
  assert.equal(s.finishBy, '2027-01-02');
});
