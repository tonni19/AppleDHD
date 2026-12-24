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
