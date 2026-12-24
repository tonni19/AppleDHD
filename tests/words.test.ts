import assert from 'node:assert/strict';
import test from 'node:test';
import { realign, removeChecked } from '@/lib/checklist';
import { readQuickAdd } from '@/lib/quickAdd';
import { TODAY } from './helpers';

// 25 December 2026 is a Friday.
const read = (s: string) => { const q = readQuickAdd(s, TODAY); return [q.title, q.date, q.time, q.cat, q.repeat?.every ?? null]; };

test('a task can be written the way it is said', () => {
  assert.deepEqual(read('dsa exam monday 9am !!'), ['dsa exam', '2026-12-28', '09:00', 'vimp', null]);
  assert.deepEqual(read('gym every tue 6:30pm'), ['gym', '2026-12-29', '18:30', null, 'week']);
  assert.deepEqual(read('pay rent on 1 january'), ['pay rent', '2027-01-01', null, null, null]);
  assert.deepEqual(read('call home tomorrow !'), ['call home', '2026-12-26', null, 'important', null]);
  assert.deepEqual(read('water the plants daily at 8 am'), ['water the plants', null, '08:00', null, 'day']);
  assert.deepEqual(read('Dentist Dec 30th at 16:45'), ['Dentist', '2026-12-30', '16:45', null, null]);
  assert.deepEqual(read('movie tonight'), ['movie', TODAY, '20:00', null, null]);
  assert.deepEqual(read('essay next friday'), ['essay', '2027-01-08', null, null, null]);
  assert.deepEqual(read('দাঁতের ডাক্তার tomorrow 5pm'), ['দাঁতের ডাক্তার', '2026-12-26', '17:00', null, null]);
});

test('ordinary words and numbers stay in the title', () => {
  for (const s of ['read chapter 9', 'buy sun cream', 'the cat sat', 'version 2 of the logo', 'may be late', 'exam 31 february', 'lunch at 45:00', 'meet at 13pm', 'tomorrow', '9am']) {
    assert.equal(readQuickAdd(s, TODAY).title, s);
    assert.equal(readQuickAdd(s, TODAY).found, false, s);
  }
});

test('clearing finished items never takes a line that is not an item', () => {
  assert.deepEqual(removeChecked('milk\n- eggs\n- tea', [0, 1]), { text: 'milk\n- tea', checked: [] });
});

test('ticks follow their lines when others are added or removed', () => {
  assert.deepEqual(realign('- a\n- b\n- c', '- new\n- a\n- b\n- c', [1]), [2]);
  assert.deepEqual(realign('- a\n- b\n- c', '- b\n- c', [0, 2]), [1]);
});

test('starts and ends, lengths, deadlines and several days can be said too', () => {
  const full = (s: string) => { const { title, date, endDate, time, endTime, due, effort, repeat, someday } = readQuickAdd(s, TODAY); return [title, date, endDate, time, endTime, due, effort, repeat?.days ?? null, someday]; };
  assert.deepEqual(full('meeting tomorrow 3-5pm'), ['meeting', '2026-12-26', null, '15:00', '17:00', false, null, null, false]);
  assert.deepEqual(full('lunch 11-1pm'), ['lunch', null, null, '11:00', '13:00', false, null, null, false]);
  assert.deepEqual(full('shift from 09:30 to 17:00'), ['shift', null, null, '09:30', '17:00', false, null, null, false]);
  assert.deepEqual(full('study 4pm for 2 hours'), ['study', null, null, '16:00', '18:00', false, null, null, false]);
  assert.deepEqual(full('class every mon and wed 10-11:30am'), ['class', '2026-12-28', null, '10:00', '11:30', false, null, [1, 3], false]);
  assert.deepEqual(full('alarm every weekday 7am'), ['alarm', TODAY, null, '07:00', null, false, null, [1, 2, 3, 4, 5], false]);
  assert.deepEqual(full('essay due friday 5pm, takes 4 hours'), ['essay', '2027-01-01', null, '17:00', null, true, 240, null, false]);
  assert.deepEqual(full('lab report by 30 december'), ['lab report', '2026-12-30', null, null, null, true, null, null, false]);
  assert.deepEqual(full('essay due friday, takes 3 hours'), ['essay', '2027-01-01', null, null, null, true, 180, null, false]);
  assert.deepEqual(full('trip 26 to 28 december'), ['trip', '2026-12-26', '2026-12-28', null, null, false, null, null, false]);
  assert.deepEqual(full('conference mon to wed'), ['conference', '2026-12-28', '2026-12-30', null, null, false, null, null, false]);
  assert.deepEqual(full('clean the kitchen for 30 min'), ['clean the kitchen', null, null, null, null, false, 30, null, false]);
  assert.deepEqual(full('learn to juggle someday'), ['learn to juggle', null, null, null, null, false, null, null, true]);
});

test('words that only look like times are left alone', () => {
  for (const s of ['read pages 9 to 12', 'book by jane austen', 'stand by me', 'about a boy', 'due diligence', 'before sunrise', 'talk about 3 things', 'some days are hard']) {
    assert.equal(readQuickAdd(s, TODAY).title, s);
  }
});
