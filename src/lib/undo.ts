import type { PersistedData } from './types';

type D = PersistedData;
interface Row { id: string }

const LISTS = ['tasks', 'goals', 'periods', 'spends', 'budgetNotes', 'lists'] as const;

/**
 * Takes back one change without touching anything done since.
 *
 * Undo used to put a whole snapshot back, so ticking three things off while the
 * "task deleted" message was still up and then pressing undo un-ticked them too.
 * This compares the two sides of the change and reverses only what it did.
 */
export function revert(now: D, before: D, after: D): D {
  const out: D = { ...now };

  LISTS.forEach(key => {
    if (before[key] === after[key]) return;
    (out as unknown as Record<string, Row[]>)[key] = revertRows(now[key], before[key], after[key]);
  });

  if (before.budget !== after.budget) out.budget = before.budget;
  if (before.timer !== after.timer) out.timer = before.timer;
  // Only erasing or replacing everything takes days away, and those come back. A day earned since stays.
  if (before.activeDays.some(d => !after.activeDays.includes(d))) out.activeDays = [...new Set([...before.activeDays, ...now.activeDays])].sort();
  if (before.settings !== after.settings) {
    const settings: Record<string, unknown> = { ...now.settings };
    const was = before.settings as unknown as Record<string, unknown>;
    const became = after.settings as unknown as Record<string, unknown>;
    Object.keys(was).forEach(k => { if (was[k] !== became[k]) settings[k] = was[k]; });
    out.settings = settings as unknown as D['settings'];
  }
  return out;
}

function revertRows(now: Row[], before: Row[], after: Row[]): Row[] {
  const was = new Map(before.map(r => [r.id, r]));
  const became = new Map(after.map(r => [r.id, r]));

  const rows = now
    // Added by the change: take it out again.
    .filter(r => was.has(r.id) || !became.has(r.id))
    .map(r => {
      const old = was.get(r.id);
      const changed = became.get(r.id);
      return old && changed && old !== changed ? old : r;
    });

  // Removed by the change: back in, as close as possible to where it was.
  before.forEach((r, i) => {
    if (became.has(r.id) || rows.some(x => x.id === r.id)) return;
    rows.splice(Math.min(i, rows.length), 0, r);
  });
  return rows;
}
