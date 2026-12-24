import assert from 'node:assert/strict';
import test, { beforeEach } from 'node:test';
import * as A from '@/lib/actions';
import { deserialise, loadData, migrate, saveData, serialise } from '@/lib/persist';
import { sampleData } from '@/lib/seed';
import { setStorageDriver } from '@/lib/storage';
import { revert } from '@/lib/undo';
import { daily, draft, emptyData, titles, TODAY } from './helpers';

const disk = new Map<string, string>();
const driver = {
  async get(k: string) { return disk.get(k) ?? null; },
  async set(k: string, v: string) { disk.set(k, v); },
  async remove(k: string) { disk.delete(k); },
};
beforeEach(() => { disk.clear(); setStorageDriver(driver); });

test('a planner survives being saved, loaded, backed up and restored', async () => {
  const d = sampleData(emptyData().settings);
  await saveData(d);
  const back = await loadData();
  assert.equal(back.broken, null);
  assert.equal(JSON.stringify(back.data.tasks), JSON.stringify(d.tasks));
  assert.deepEqual(deserialise(serialise(d)).lists, back.data.lists);
});

test('a file that is not a backup is refused', () => {
  for (const text of ['{}', '[]', 'null', '{"tasks":[]}', '{"name":"package","version":"1"}', 'hello']) {
    assert.throws(() => deserialise(text), Error, text);
  }
});

test('a saved planner that cannot be read is set aside, not lost', async () => {
  disk.set('appledhd.data', '{"v":3,"data":{"tasks":[');
  const loaded = await loadData();
  assert.equal(loaded.broken, '{"v":3,"data":{"tasks":[');
  await saveData(loaded.data);
  assert.equal(disk.get('appledhd.unreadable'), '{"v":3,"data":{"tasks":[');
});

test('storage that does not answer is an error, never an empty planner', async () => {
  setStorageDriver({ ...driver, get: async () => { throw new Error('locked'); } });
  await assert.rejects(loadData());
});

test('dates and times that do not exist are dropped', () => {
  const d = migrate({ v: 3, data: { tasks: [{ title: 'a', date: '2026-02-31' }, { title: 'b', date: TODAY, time: '29:99' }] } });
  assert.deepEqual(d.tasks.map(t => [t.title, t.time]), [['b', null]]);
});

test('a backup cannot point the artwork somewhere else', () => {
  const d = migrate({ v: 3, data: { tasks: [], settings: { artworkUrl: 'https://example.com/x.png' } } });
  assert.equal(d.settings.artworkUrl, '/artwork/home_bg.png');
});

test('older planners sort by time again, except days arranged by hand', () => {
  const t = (title: string, date: string, time: string, order: number) => ({ id: title, title, date, time, order });
  const d = migrate({ v: 2, data: { tasks: [
    t('late', TODAY, '20:00', 1), t('early', TODAY, '08:00', 2),
    t('second', '2026-12-26', '08:00', 1), t('first', '2026-12-26', '20:00', 0),
  ] } });
  assert.deepEqual(titles(d), ['early', 'late']);
  assert.deepEqual(titles(d, '2026-12-26'), ['first', 'second']);
});

test('undo takes back the deletion and nothing done after it', () => {
  let d = A.addTask(emptyData(), 'a', draft({ title: 'a' }), TODAY);
  d = A.addTask(d, 'b', draft({ title: 'b', time: '10:00' }), TODAY);
  const after = A.deleteTask(d, 'a');
  let now = A.toggleTask(after, 'b', TODAY);
  now = A.addTask(now, 'c', draft({ title: 'c', time: '11:00' }), TODAY);
  const undone = revert(now, d, after);
  assert.deepEqual(titles(undone), ['a', 'b', 'c']);
  assert.equal(undone.tasks.find(t => t.id === 'b')?.done, true);
});

test('undo restores a changed row, an unpinned note and a removed occurrence', () => {
  let d = A.addList(emptyData(), 'n', 'note');
  d = A.togglePinnedNote(d, 'n');
  const gone = A.deleteList(d, 'n');
  assert.equal(gone.settings.pinnedNote, null);
  const back = revert(A.setSettings(gone, { currency: '$' }), d, gone);
  assert.equal(back.settings.pinnedNote, 'n');
  assert.equal(back.settings.currency, '$');
  assert.equal(back.lists.length, 1);

  const s = A.addTask(emptyData(), 'r', draft({ repeat: daily }), TODAY);
  const skipped = A.skipOccurrence(s, 'r', TODAY);
  assert.equal(titles(revert(skipped, s, skipped)).length, 1);
});

test('undoing "everything erased" brings the streak back too', () => {
  const d = { ...emptyData(), activeDays: ['2026-03-01', '2026-03-02'] };
  const gone = { ...emptyData() };
  const back = revert({ ...gone, activeDays: ['2026-03-03'] }, d, gone);
  assert.deepEqual(back.activeDays, ['2026-03-01', '2026-03-02', '2026-03-03']);
  assert.deepEqual(revert(d, { ...d, activeDays: ['2026-03-01'] }, d).activeDays, d.activeDays);
});

test('sample data leaves your own settings alone', () => {
  const settings = { ...emptyData().settings, currency: '$', weekStart: 1 as const, pinnedNote: 'gone' };
  const d = sampleData(settings);
  assert.equal(d.settings.currency, '$');
  assert.equal(d.settings.pinnedNote, null);
});
