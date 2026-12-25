import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as A from '@/lib/actions';
import { build, flatten, join, merge, same, stamp, type SyncState } from '@/lib/sync';
import type { PersistedData } from '@/lib/types';
import { daily, draft, emptyData, titles, TODAY } from './helpers';

/** A device: its planner, and what it knows. */
class Device {
  s: SyncState;
  d: PersistedData;
  constructor(name: string, d: PersistedData = emptyData()) { this.d = d; this.s = join(name, d); }
  do(f: (d: PersistedData) => PersistedData, at: number) { const was = flatten(this.d); this.d = f(this.d); this.s = stamp(this.s, was, flatten(this.d), at); return this; }
  read(...others: Device[]) { others.forEach(o => { this.s = merge(this.s, JSON.parse(JSON.stringify(o.s.all))); }); this.d = build(this.s.all, this.d); return this; }
}
const meet = (...l: Device[]) => { for (let i = 0; i < 2; i++) l.forEach(x => x.read(...l.filter(y => y !== x))); };
const add = (id: string, o = {}) => (d: PersistedData) => A.addTask(d, id, draft({ title: id, ...o }), TODAY);
const alike = (a: Device, b: Device) => assert.ok(same(flatten(a.d), flatten(b.d)), JSON.stringify([flatten(a.d), flatten(b.d)]));

test('a planner taken apart and put together again is the same planner', () => {
  let d = add('a/b~c', { note: 'x', repeat: daily, steps: [{ id: 's', text: 'one', doneOn: null }] })(emptyData());
  d = A.toggleTask(d, 'a/b~c', TODAY);
  d = A.addSticky(A.addList(d, 'l', 'board', 'board', 2), 'l', 'k', 'hello', 0);
  d = A.setSettings(A.setBudget(d, 'day', 9, 1), { currency: '$', remindBy: null, haptics: false });
  assert.ok(same(flatten(build(join('p', d).all, emptyData())), flatten(d)));
  assert.equal(build(join('p', d).all, emptyData()).settings.haptics, true, 'the feel of the phone is the phone\'s own');
});
test('a task added on the computer is there on the phone, and the other way round', () => {
  const pc = new Device('pc'), phone = new Device('phone');
  pc.do(add('essay'), 100); phone.do(add('milk'), 101); meet(pc, phone);
  assert.deepEqual(titles(pc.d).sort(), ['essay', 'milk']); alike(pc, phone);
});
test('two different changes to one task are both kept', () => {
  const pc = new Device('pc').do(add('x'), 100), phone = new Device('phone'); meet(pc, phone);
  pc.do(d => A.toggleTask(d, 'x', TODAY), 200); phone.do(d => ({ ...d, tasks: d.tasks.map(t => ({ ...t, title: 'renamed' })) }), 150); meet(pc, phone);
  assert.equal(phone.d.tasks[0].title, 'renamed'); assert.equal(phone.d.tasks[0].done, true); alike(pc, phone);
});
test('ticks on different days of a repeating task add up', () => {
  const pc = new Device('pc').do(add('x', { repeat: daily, date: '2026-12-20' }), 100), phone = new Device('phone'); meet(pc, phone);
  pc.do(d => A.toggleTask(d, 'x', '2026-12-21'), 200); phone.do(d => A.toggleTask(d, 'x', '2026-12-22'), 150); meet(pc, phone);
  assert.deepEqual(pc.d.tasks[0].doneDates, ['2026-12-21', '2026-12-22']); alike(pc, phone);
});
test('something deleted stays deleted, and undo brings it back everywhere', () => {
  const pc = new Device('pc').do(add('x'), 100), phone = new Device('phone'); meet(pc, phone);
  const had = pc.d; pc.do(d => A.deleteTask(d, 'x'), 200); meet(pc, phone); assert.equal(phone.d.tasks.length, 0);
  pc.do(() => had, 300); meet(pc, phone); assert.equal(phone.d.tasks.length, 1); alike(pc, phone);
});
test('a new device takes on the settings that were chosen, and keeps its own feel', () => {
  const pc = new Device('pc').do(d => A.setSettings(d, { look: 'matcha', cardOpacity: 0.5 }), 100), phone = new Device('phone'); meet(phone, pc);
  assert.equal(phone.d.settings.look, 'matcha'); assert.equal(phone.d.settings.cardOpacity, 0.96); assert.equal(pc.d.settings.look, 'matcha');
});
test('a page written on two devices at once is never lost', () => {
  const write = (text: string) => (d: PersistedData) => A.setListContent(d, 'l', text, []);
  const pc = new Device('pc').do(d => A.addList(d, 'l', 'shopping', 'page', 0), 100).do(write('milk'), 110), phone = new Device('phone'); meet(pc, phone);
  assert.equal(phone.d.lists.length, 1);
  pc.do(write('milk\neggs'), 200); phone.do(write('milk\ntea'), 210); meet(pc, phone);
  assert.deepEqual(pc.d.lists.map(l => l.text).sort(), ['milk\neggs', 'milk\ntea']); alike(pc, phone);
  pc.do(d => A.deleteList(d, pc.d.lists.find(l => l.id !== 'l')!.id), 300); meet(pc, phone);
  assert.equal(phone.d.lists.length, 1, 'the copy can be thrown away for good'); alike(pc, phone);
  phone.do(write('milk\ntea\nrice'), 400); meet(pc, phone); pc.do(write('milk\ntea\nrice\nsalt'), 500); meet(pc, phone);
  assert.equal(pc.d.lists.length, 1, 'one after the other makes no copies'); assert.equal(phone.d.lists[0].text, 'milk\ntea\nrice\nsalt');
});
test('a clock that runs behind cannot undo what was seen', () => {
  const pc = new Device('pc').do(add('x'), 9000), phone = new Device('phone'); meet(pc, phone);
  phone.do(d => A.deleteTask(d, 'x'), 5); meet(pc, phone); assert.equal(pc.d.tasks.length, 0);
});
test('whatever three devices do, in whatever order they meet, they end up with one planner', () => {
  let seed = 7; const rnd = (n: number) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
  for (let round = 0; round < 60; round++) {
    const l = ['a', 'b', 'c'].map(n => new Device(n, round % 2 ? add(`first-${n}`)(emptyData()) : emptyData())); let at = 1000;
    for (let i = 0; i < 40; i++) {
      const x = l[rnd(3)], t = x.d.tasks[rnd(Math.max(1, x.d.tasks.length))], n = x.d.lists[rnd(Math.max(1, x.d.lists.length))]; at += rnd(5);
      const what = rnd(9);
      if (what < 2) x.do(add(`t${round}-${i}`, { repeat: rnd(2) ? daily : null }), at);
      else if (what === 2 && t) x.do(d => A.deleteTask(d, t.id), at);
      else if (what === 3 && t) x.do(d => A.toggleTask(d, t.id, TODAY), at);
      else if (what === 4) x.do(d => A.addList(d, `n${i}`, `note ${i}`, 'page', 0), at);
      else if (what === 5 && n) x.do(d => A.setListContent(d, n.id, `text ${i}`, []), at);
      else if (what === 6) x.do(d => A.logSpend(d, `s${i}`, TODAY, i + 1), at);
      else if (what === 7 && n) x.do(d => A.deleteList(d, n.id), at);
      else x.read(l[rnd(3)]);
    }
    meet(...l); alike(l[0], l[1]); alike(l[1], l[2]);
    l.forEach(x => { const f = flatten(x.d); x.read(...l); assert.ok(same(f, flatten(x.d)), 'nothing changes any more'); });
  }
});
