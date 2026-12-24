import assert from 'node:assert/strict';
import test from 'node:test';
import * as A from '@/lib/actions';
import { cycleDayMap, cycleInfo, periodEndingOn } from '@/lib/logic';
import { emptyData, TODAY } from './helpers';

const two = () => A.logPeriod(A.logPeriod(emptyData(), 'a', '2026-11-01', '2026-11-05', TODAY), 'b', '2026-11-29', '2026-12-03', TODAY);

test('a new period closes one left open, the day before at the latest', () => {
  let d = A.logPeriod(emptyData(), 'a', '2026-11-27', null, TODAY);
  d = A.logPeriod(d, 'b', '2026-11-29', null, TODAY);
  assert.equal(d.periods[0].end, '2026-11-28');
  assert.equal(d.periods[1].end, null);
});

test('one forgotten for weeks is closed at the usual length', () => {
  let d = A.logPeriod(emptyData(), 'a', '2026-11-01', null, TODAY);
  d = A.logPeriod(d, 'b', '2026-11-29', null, TODAY);
  assert.equal(d.periods[0].end, '2026-11-05');
});

test('saying "started here" on a start that is already logged changes nothing', () => {
  const d = two();
  assert.equal(A.startPeriod(d, 'c', '2026-11-29', TODAY), d);
});

test('correcting a start moves the period instead of adding a second one', () => {
  const later = A.startPeriod(two(), 'c', '2026-11-30', TODAY);
  assert.deepEqual(later.periods.map(p => [p.start, p.end]), [['2026-11-01', '2026-11-05'], ['2026-11-30', '2026-12-03']]);
  const earlier = A.startPeriod(two(), 'c', '2026-11-27', TODAY);
  assert.deepEqual(earlier.periods.map(p => p.start), ['2026-11-01', '2026-11-27']);
});

test('logging an old period with no end does not leave it running', () => {
  const d = A.logPeriod(two(), 'c', '2026-10-04', null, TODAY);
  assert.equal(d.periods[0].end, '2026-10-08');
});

test('an end is only accepted near a start', () => {
  const d = two();
  assert.equal(periodEndingOn(d.periods, '2026-12-25'), null);
  assert.equal(A.endPeriod(d, '2026-12-25'), d);
  assert.equal(A.endPeriod(d, '2026-12-04').periods[1].end, '2026-12-04');
});

test('a period a few days overdue is late; one weeks overdue rolls on', () => {
  const p = [{ id: 'a', start: '2026-11-20', end: '2026-11-24' }];
  assert.equal(cycleInfo(p, 28, TODAY).daysUntilNext, -7);
  assert.ok((cycleInfo(p, 28, '2027-03-01').daysUntilNext ?? -1) >= 0);
});

test('an entry left open does not flood the month', () => {
  const p = [{ id: 'a', start: '2026-11-20', end: null }];
  const map = cycleDayMap(p, cycleInfo(p, 28, TODAY), TODAY, '2026-11-01', '2026-12-31');
  assert.equal(Object.values(map).filter(m => m === 'logged').length, 5);
});
