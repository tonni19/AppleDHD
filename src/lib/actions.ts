import { addDays, daysBetween, iso } from './date';
import { cycleInfo, occursOn, openFirst, periodEndingOn, periodOn, round2, rowId, stepDone, tasksForDate } from './logic';
import { lengthOf, settle, spanOf, toClock, toMin } from './shape';
/*
 * A note on purity.
 *
 * Every function here is applied inside a React state updater, and React may run
 * an updater more than once for a single update — StrictMode does it on purpose.
 * So nothing in this file may invent identity: ids are supplied by the caller,
 * because an id minted here could differ between invocations, and code that
 * captured the first one would navigate to a record that does not exist. That is
 * exactly the bug that made a freshly created note open blank.
 *
 * `Date.now()` for createdAt/updatedAt is the deliberate exception. It is
 * non-deterministic but not identity: React keeps one result and discards the
 * other, so no caller can end up holding a timestamp the stored data disagrees
 * with, and nothing downstream matches on it.
 */
import type { BudgetNote, Draft, Goal, ListNote, NoteKind, PeriodEntry, PersistedData, Session, Settings, Spend, Step, Sticky, Task } from './types';

type D = PersistedData;

// ---------------------------------------------------------------- tasks

/** What the dialog said, as the fields a task keeps. */
function fromDraft(draft: Draft, date: string): Omit<Task, 'id' | 'done' | 'doneDates' | 'skipDates' | 'order' | 'createdAt'> {
  return {
    title: draft.title.trim(),
    cat: draft.cat,
    date,
    time: draft.time,
    note: draft.note.trim() || undefined,
    remind: draft.remind,
    repeat: draft.only ? null : draft.repeat,
    endDate: draft.endDate ?? undefined,
    endTime: draft.endTime ?? undefined,
    due: draft.due || undefined,
    effort: draft.effort ?? undefined,
    fixed: draft.fixed || undefined,
    someday: draft.someday || undefined,
    steps: draft.steps.filter(s => s.text.trim()).map(s => ({ ...s, text: s.text.trim() })),
  };
}

export function addTask(d: D, id: string, draft: Draft, fallbackDate: string): D {
  if (!draft.title.trim()) return d;
  const task = settle({
    ...fromDraft(draft, draft.date || fallbackDate),
    id,
    done: false,
    doneDates: [],
    skipDates: [],
    // Unplaced: it finds its spot by time, or goes last on a day arranged by hand.
    order: 0,
    createdAt: Date.now(),
  });
  return { ...d, tasks: d.tasks.concat(task) };
}

/** Changes one task, leaving the rest and the planner itself untouched when nothing matched. */
const change = (d: D, id: string, fn: (t: Task) => Task): D => ({ ...d, tasks: d.tasks.map(t => (t.id === id ? fn(t) : t)) });

/**
 * Moves a task up or down within one day.
 *
 * Finished tasks are listed after the open ones, so a move only ever trades
 * places with a neighbour that is on screen next to it.
 *
 * Everything on that day is numbered from its current displayed order, repeating
 * tasks included. A repeating task keeps its place per date, so arranging this
 * Tuesday does not rearrange every other one.
 */
export function moveTask(d: D, id: string, dir: -1 | 1, date: string): D {
  const day = openFirst(tasksForDate(d.tasks, date));
  const from = day.findIndex(t => t.id === id);
  // Things at a time are listed by the clock and things without one apart from them, so a move skips over the other kind.
  const free = (t: Task) => !t.time || !!t.due;
  let to = from + dir;
  while (from >= 0 && day[to] && free(day[to]) !== free(day[from])) to += dir;
  if (from < 0 || to < 0 || to >= day.length || day[to].done !== day[from].done) return d;

  day.splice(to, 0, day.splice(from, 1)[0]);
  const position = new Map(day.map((t, i) => [t.id, i + 1]));

  return {
    ...d,
    tasks: d.tasks.map(t => {
      const order = position.get(t.id);
      if (order === undefined) return t;
      return t.repeat ? { ...t, dayOrder: { ...t.dayOrder, [date]: order } } : { ...t, order };
    }),
  };
}

/**
 * Saves the dialog. With `only` set, one turn of a repeating task is changed and
 * the rest of the series stays as it was: that turn leaves the series and
 * becomes a task of its own, under `newId`.
 */
export function updateTask(d: D, id: string, draft: Draft, newId?: string): D {
  if (!draft.title.trim()) return d;
  const task = d.tasks.find(t => t.id === id);
  if (!task) return d;
  if (draft.only && task.repeat && newId) {
    return takeOut(d, task, draft.only, newId, single => settle({ ...single, ...fromDraft(draft, draft.date || (draft.only as string)) }));
  }
  return change(d, id, t => {
    // A cleared date field means "leave it where it was", never "nowhere".
    const date = draft.date || t.date;
    const next = settle({
      ...t,
      ...fromDraft(draft, date),
      // A tick survives the switch between once and repeating, in the form each one uses.
      done: draft.repeat ? false : t.repeat ? t.doneDates.includes(date) : t.done,
      doneDates: !draft.repeat ? [] : !t.repeat && t.done ? [date] : t.doneDates,
      skipDates: draft.repeat ? t.skipDates : [],
      // Its place was among the old day's tasks.
      order: date === t.date ? t.order : 0,
    });
    // Time planned after a deadline that has moved closer is no help any more.
    if (next.sessions) next.sessions = next.sessions.filter(s => s.done || s.date <= next.date);
    return next;
  });
}

/** Takes one turn out of a repeating task and keeps it as a task of its own. */
function takeOut(d: D, task: Task, start: string, newId: string, shape: (single: Task) => Task): D {
  const { dayOrder: _dayOrder, ...rest } = task;
  void _dayOrder;
  const span = spanOf(task);
  const single: Task = {
    ...rest, id: newId, date: start, repeat: null, done: task.doneDates.includes(start), doneDates: [], skipDates: [], order: 0,
    ...(span ? { endDate: addDays(start, span) } : {}),
    ...(task.steps ? { steps: task.steps.map(s => ({ ...s, doneOn: s.doneOn === start ? start : null })) } : {}),
  };
  const skipped = skipOccurrence(d, task.id, start);
  return { ...skipped, tasks: skipped.tasks.concat(shape(single)) };
}

/** The same task beginning on another day, and at another time when one is given. It stays exactly as long as it was. */
function shifted(t: Task, date: string, time?: string | null): Task {
  const next: Task = { ...t, date, order: date === t.date ? t.order : 0 };
  const span = spanOf(t);
  if (span) next.endDate = addDays(date, span);
  if (time !== undefined && time !== t.time) {
    next.time = time;
    const length = lengthOf(t);
    if (time === null) next.endTime = undefined;
    else if (length !== null) {
      const end = toMin(time) + length;
      next.endTime = toClock(end);
      next.endDate = end >= 1440 ? addDays(date, Math.floor(end / 1440)) : undefined;
    } else if (t.effort && !t.due) {
      // Giving a time to something that takes an hour sets that hour aside.
      const end = toMin(time) + t.effort;
      next.endTime = toClock(end);
      next.endDate = end >= 1440 ? addDays(date, Math.floor(end / 1440)) : undefined;
    }
  }
  return settle(next);
}

/**
 * Puts a task on another day, at another time, or both. One occurrence of a
 * repeating task moves alone: it is taken out of the series and becomes a task of
 * its own. `from` is the day that turn began.
 */
export function moveTaskToDay(d: D, id: string, from: string, to: string, newId: string, time?: string | null): D {
  const row = rowId(id);
  const task = d.tasks.find(t => t.id === row.task);
  if (!task) return d;
  if (row.session) {
    const move = (s: Session) => ({ ...s, date: to, time: time ?? s.time });
    return change(d, task.id, t => ({ ...t, sessions: t.sessions?.map(s => (s.id === row.session ? move(s) : s)) }));
  }
  if (from === to && (time === undefined || time === task.time)) return d;
  if (!task.repeat) return change(d, id, t => shifted({ ...t, someday: undefined }, to, time));
  if (time === undefined && occursOn(task, to)) return skipOccurrence(d, id, from);
  return takeOut(d, task, from, newId, single => shifted(single, to, time));
}

/** Changes when something ends, by how many minutes it lasts. */
export function setTaskLength(d: D, id: string, start: string, minutes: number, newId: string): D {
  const row = rowId(id);
  const task = d.tasks.find(t => t.id === row.task);
  if (!task) return d;
  if (row.session) return change(d, task.id, t => ({ ...t, sessions: t.sessions?.map(s => (s.id === row.session ? { ...s, minutes } : s)) }));
  const stretch = (t: Task): Task => {
    if (!t.time) return t;
    const end = toMin(t.time) + minutes;
    return settle({ ...t, endTime: toClock(end), endDate: end >= 1440 ? addDays(t.date, Math.floor(end / 1440)) : undefined });
  };
  return task.repeat ? takeOut(d, task, start, newId, stretch) : change(d, id, stretch);
}

/** Brings tasks whose day has passed to a new day, all at once. */
export function bringTasksTo(d: D, ids: string[], date: string): D {
  const set = new Set(ids);
  return { ...d, tasks: d.tasks.map(t => (set.has(t.id) && !t.repeat ? shifted({ ...t, someday: undefined }, date) : t)) };
}

/** Lets a task wait for some day. One turn of a repeating task is simply left out. */
export function keepForSomeday(d: D, id: string, date: string): D {
  const task = d.tasks.find(t => t.id === id);
  if (!task) return d;
  return task.repeat ? skipOccurrence(d, id, date) : change(d, id, t => settle({ ...t, someday: true, order: 0 }));
}

/** Deletes a task, or takes one planned session off it. */
export function deleteTask(d: D, id: string): D {
  const row = rowId(id);
  const out = row.session
    ? change(d, row.task, t => settle({ ...t, sessions: t.sessions?.filter(s => s.id !== row.session) }))
    : { ...d, tasks: d.tasks.filter(t => t.id !== id) };
  const timed = d.timer?.taskId;
  return timed && (timed === id || (!row.session && rowId(timed).task === id)) ? { ...out, timer: null } : out;
}

/**
 * Ticks a task off. For a repeating one this records the single occurrence
 * rather than the series, so last Tuesday staying done does not mark every
 * Tuesday done. `date` is the day that occurrence began.
 */
export function toggleTask(d: D, id: string, date: string): D {
  const row = rowId(id);
  return change(d, row.task, t => {
    if (row.session) return { ...t, sessions: t.sessions?.map(s => (s.id === row.session ? { ...s, done: !s.done } : s)) };
    if (!t.repeat) return { ...t, done: !t.done };
    const has = t.doneDates.includes(date);
    return { ...t, doneDates: has ? t.doneDates.filter(x => x !== date) : t.doneDates.concat(date) };
  });
}

/** Ticks one small step. `date` is the day this turn of the task began. */
export function toggleStep(d: D, id: string, stepId: string, date: string): D {
  return change(d, rowId(id).task, t => ({
    ...t,
    steps: t.steps?.map(s => (s.id === stepId ? { ...s, doneOn: stepDone({ ...t, date }, s) ? null : date } : s)),
  }));
}

export function addStep(d: D, id: string, step: Step): D {
  return step.text.trim() ? change(d, rowId(id).task, t => ({ ...t, steps: [...(t.steps ?? []), step] })) : d;
}

/** Sets the time planned for something due, keeping whatever was already worked. */
export function planTask(d: D, id: string, sessions: Session[]): D {
  return change(d, id, t => settle({ ...t, sessions: [...(t.sessions?.filter(s => s.done) ?? []), ...sessions].sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time)) }));
}

/** Removes a single occurrence of a repeating task, leaving the series intact. */
export function skipOccurrence(d: D, id: string, date: string): D {
  return change(d, id, t => (!t.repeat || t.skipDates.includes(date)
    ? t
    : { ...t, skipDates: t.skipDates.concat(date), doneDates: t.doneDates.filter(x => x !== date) }));
}

// ---------------------------------------------------------------- goals

export function addGoal(d: D, id: string, name: string, perDay: number, targetD: number, today: string): D {
  const clean = name.trim();
  if (!clean) return d;
  const goal: Goal = {
    id,
    name: clean,
    perDay: Math.max(0.25, perDay),
    targetD: Math.max(1, Math.round(targetD)),
    startDate: today,
    log: {},
    createdAt: Date.now(),
  };
  return { ...d, goals: d.goals.concat(goal) };
}

export function updateGoal(d: D, id: string, patch: Partial<Pick<Goal, 'name' | 'perDay' | 'targetD'>>): D {
  return {
    ...d,
    goals: d.goals.map(g => (g.id !== id ? g : {
      ...g,
      ...(patch.name !== undefined ? { name: patch.name.trim() || g.name } : {}),
      ...(patch.perDay !== undefined ? { perDay: Math.max(0.25, patch.perDay) } : {}),
      ...(patch.targetD !== undefined ? { targetD: Math.max(1, Math.round(patch.targetD)) } : {}),
    })),
  };
}

export function deleteGoal(d: D, id: string): D {
  return { ...d, goals: d.goals.filter(g => g.id !== id), timer: d.timer?.goalId === id ? null : d.timer };
}

export function archiveGoal(d: D, id: string, archived: boolean): D {
  return { ...d, goals: d.goals.map(g => (g.id === id ? { ...g, archived: archived || undefined } : g)) };
}

/** Record an exact number of hours for a day. Zero clears the entry. */
export function setGoalHours(d: D, id: string, date: string, hours: number): D {
  return {
    ...d,
    goals: d.goals.map(g => {
      if (g.id !== id) return g;
      const log = { ...g.log };
      const v = round2(Math.max(0, Math.min(24, hours)));
      if (v <= 0) delete log[date];
      else log[date] = v;
      return { ...g, log };
    }),
  };
}

/** Nudge a day's hours up or down — the +/- controls on a goal card. */
export function addGoalHours(d: D, id: string, date: string, delta: number): D {
  const goal = d.goals.find(g => g.id === id);
  if (!goal) return d;
  return setGoalHours(d, id, date, (goal.log[date] ?? 0) + delta);
}

/** Starts timing a goal. Whatever was already being timed is logged first. */
export function startTimer(d: D, goalId: string, nowMs: number): D {
  return { ...stopTimer(d, nowMs), timer: { goalId, taskId: null, date: null, minutes: null, startedAt: nowMs } };
}

/** Starts working on a task for so many minutes, or for as long as it takes. */
export function startWork(d: D, id: string, date: string, minutes: number | null, nowMs: number): D {
  return { ...stopTimer(d, nowMs), timer: { goalId: null, taskId: id, date, minutes, startedAt: nowMs } };
}

/** A little longer, counted from now when the time was already up. */
export function extendTimer(d: D, minutes: number, nowMs: number): D {
  if (!d.timer) return d;
  const gone = Math.ceil((nowMs - d.timer.startedAt) / 60000);
  return { ...d, timer: { ...d.timer, minutes: Math.max(d.timer.minutes ?? 0, gone) + minutes } };
}

/** A timer left running is forgotten rather than worked, so only this much of it counts. */
export const LONGEST_SESSION_MS = 8 * 3600000;

/** Stops the timer and logs its time, giving each side of midnight its own day. */
export function stopTimer(d: D, nowMs: number): D {
  if (!d.timer) return d;
  const { goalId, taskId, startedAt } = d.timer;
  let out: D = { ...d, timer: null };
  const end = Math.min(nowMs, startedAt + LONGEST_SESSION_MS);
  if (taskId || !goalId) {
    const worked = Math.round((end - startedAt) / 60000);
    return taskId && worked > 0 ? change(out, rowId(taskId).task, t => ({ ...t, worked: (t.worked ?? 0) + worked })) : out;
  }
  let from = startedAt;
  // Under a minute is a mis-tap, not a session.
  while (end - startedAt >= 60000 && from < end) {
    const midnight = new Date(from);
    midnight.setHours(24, 0, 0, 0);
    const to = Math.min(end, midnight.getTime());
    out = addGoalHours(out, goalId, iso(new Date(from)), (to - from) / 3600000);
    from = to;
  }
  return out;
}

export function cancelTimer(d: D): D {
  return d.timer ? { ...d, timer: null } : d;
}

// ---------------------------------------------------------------- cycle

const byStart = (a: PeriodEntry, b: PeriodEntry) => a.start.localeCompare(b.start);

/**
 * Logs a period, open or closed.
 *
 * Only the newest one can still be going. An older entry left open is given an
 * end: the usual length, and never reaching into the period after it.
 */
export function logPeriod(d: D, id: string, start: string, end: string | null, today: string): D {
  const duration = cycleInfo(d.periods, null, today).duration;
  const entry: PeriodEntry = { id, start, end: end && end >= start ? end : null };
  const sorted = d.periods.filter(p => p.start !== start && p.id !== id).concat(entry).sort(byStart);
  const periods = sorted.map((p, i) => {
    const next = sorted[i + 1];
    if (!next) return p;
    const dayBefore = addDays(next.start, -1);
    const usual = addDays(p.start, duration - 1);
    const last = p.end ?? usual;
    const closed = last < next.start ? last : dayBefore;
    return closed === p.end ? p : { ...p, end: closed };
  });
  return { ...d, periods };
}

/**
 * "It started on this day." Correcting a period that is already logged moves its
 * start; anything else begins a new one.
 */
export function startPeriod(d: D, id: string, date: string, today: string): D {
  if (d.periods.some(p => p.start === date)) return d;
  const duration = cycleInfo(d.periods, null, today).duration;
  const inside = periodOn(d.periods, date, duration, today);
  // Two periods cannot begin within days of each other, so an earlier date is a correction too.
  const soonAfter = d.periods.find(p => p.start > date && daysBetween(date, p.start) <= 10);
  const target = inside ?? soonAfter;
  if (target) return logPeriod(d, target.id, date, target.end, today);
  return logPeriod(d, id, date, null, today);
}

/** "It ended on this day." Does nothing when no period could have been running then. */
export function endPeriod(d: D, date: string): D {
  const target = periodEndingOn(d.periods, date);
  if (!target) return d;
  return { ...d, periods: d.periods.map(p => (p.id === target.id ? { ...p, end: date } : p)) };
}

export function deletePeriod(d: D, id: string): D {
  return { ...d, periods: d.periods.filter(p => p.id !== id) };
}

// ---------------------------------------------------------------- budget

export function setBudget(d: D, scope: D['budget']['scope'], amount: number, saving: number): D {
  return { ...d, budget: { scope, amount: Math.max(0, amount), saving: Math.max(0, saving) } };
}

export function logSpend(d: D, id: string, date: string, amount: number, label?: string): D {
  if (!amount) return d;
  const entry: Spend = { id, date, amount, label: label?.trim() || undefined };
  return { ...d, spends: d.spends.concat(entry) };
}

export function deleteSpend(d: D, id: string): D {
  return { ...d, spends: d.spends.filter(s => s.id !== id) };
}

/** Wipes logged spending in a date range, leaving the budget settings intact. */
export function clearSpends(d: D, from: string, to: string): D {
  return { ...d, spends: d.spends.filter(s => s.date < from || s.date > to) };
}

export function addBudgetNote(d: D, id: string, text: string, date: string): D {
  const clean = text.trim();
  if (!clean) return d;
  const note: BudgetNote = { id, date, text: clean, done: false };
  return { ...d, budgetNotes: d.budgetNotes.concat(note) };
}

export function toggleBudgetNote(d: D, id: string): D {
  return { ...d, budgetNotes: d.budgetNotes.map(n => (n.id === id ? { ...n, done: !n.done } : n)) };
}

export function deleteBudgetNote(d: D, id: string): D {
  return { ...d, budgetNotes: d.budgetNotes.filter(n => n.id !== id) };
}

export function clearDoneBudgetNotes(d: D): D {
  return { ...d, budgetNotes: d.budgetNotes.filter(n => !n.done) };
}

// ---------------------------------------------------------------- notepad

/**
 * The id is supplied by the caller rather than minted here.
 *
 * State updaters must be pure — React may invoke one more than once for a
 * single update (it does exactly that under StrictMode). Generating the id
 * inside meant the id the caller captured was not always the id that got
 * stored, and navigating to it landed on a note that did not exist.
 */
export function addList(d: D, id: string, title: string, kind: NoteKind = 'page', color = 0): D {
  const note: ListNote = {
    id,
    title: title.trim() || 'untitled note',
    kind,
    color,
    text: '',
    checked: [],
    stickies: [],
    updatedAt: Date.now(),
  };
  return { ...d, lists: d.lists.concat(note) };
}

/** Replaces the ticked set for a page. */
export function setListChecked(d: D, id: string, checked: number[]): D {
  return { ...d, lists: d.lists.map(l => (l.id === id ? { ...l, checked, updatedAt: Date.now() } : l)) };
}

/** Writes text and ticks together, for actions that change both. */
export function setListContent(d: D, id: string, text: string, checked: number[]): D {
  return { ...d, lists: d.lists.map(l => (l.id === id ? { ...l, text, checked, updatedAt: Date.now() } : l)) };
}

export function setListText(d: D, id: string, text: string): D {
  return { ...d, lists: d.lists.map(l => (l.id === id ? { ...l, text, updatedAt: Date.now() } : l)) };
}

export function renameList(d: D, id: string, title: string): D {
  const clean = title.trim();
  if (!clean) return d;
  return { ...d, lists: d.lists.map(l => (l.id === id ? { ...l, title: clean, updatedAt: Date.now() } : l)) };
}

export function setListColor(d: D, id: string, color: number): D {
  return { ...d, lists: d.lists.map(l => (l.id === id ? { ...l, color, updatedAt: Date.now() } : l)) };
}

export function deleteList(d: D, id: string): D {
  return {
    ...d,
    lists: d.lists.filter(l => l.id !== id),
    // A pinned note that no longer exists would leave a dead card on Home.
    settings: d.settings.pinnedNote === id ? { ...d.settings, pinnedNote: null } : d.settings,
  };
}

/** Pins a note to Home, or unpins it when it is already the pinned one. */
export function togglePinnedNote(d: D, id: string): D {
  return {
    ...d,
    settings: { ...d.settings, pinnedNote: d.settings.pinnedNote === id ? null : id },
  };
}

// ---------------------------------------------------------------- stickies

function withStickies(d: D, noteId: string, fn: (s: Sticky[]) => Sticky[]): D {
  return {
    ...d,
    lists: d.lists.map(l => (l.id !== noteId ? l : { ...l, stickies: fn(l.stickies), updatedAt: Date.now() })),
  };
}

/**
 * Adds a sticky, blank by default. An empty sticky is a valid thing to create —
 * you put it on the board and then write on it — so this deliberately does not
 * reject empty text the way the other add actions do. The board removes one that
 * is still empty when you finish with it.
 */
export function addSticky(d: D, noteId: string, stickyId: string, text: string, color: number): D {
  return withStickies(d, noteId, list => list.concat({
    id: stickyId,
    text: text.trim(),
    color,
    order: list.reduce((n, x) => Math.max(n, x.order), -1) + 1,
  }));
}

export function updateSticky(d: D, noteId: string, stickyId: string, patch: Partial<Pick<Sticky, 'text' | 'color'>>): D {
  return withStickies(d, noteId, list => list.map(x => (x.id === stickyId ? { ...x, ...patch } : x)));
}

export function deleteSticky(d: D, noteId: string, stickyId: string): D {
  return withStickies(d, noteId, list => list.filter(x => x.id !== stickyId));
}

/** Moves a sticky to a new position, renumbering the board from the result. */
export function moveSticky(d: D, noteId: string, stickyId: string, toIndex: number): D {
  return withStickies(d, noteId, list => {
    const sorted = list.slice().sort((a, b) => a.order - b.order);
    const from = sorted.findIndex(x => x.id === stickyId);
    if (from < 0) return list;
    const target = Math.max(0, Math.min(sorted.length - 1, toIndex));
    if (target === from) return list;
    sorted.splice(target, 0, sorted.splice(from, 1)[0]);
    return sorted.map((x, i) => ({ ...x, order: i }));
  });
}

// ---------------------------------------------------------------- streak

/**
 * Records that the user did something today.
 *
 * Idempotent, so every qualifying action can call it without checking first.
 * `today` comes from the caller for the same purity reason ids do.
 */
export function markActive(d: D, today: string): D {
  if (d.activeDays.includes(today)) return d;
  return { ...d, activeDays: d.activeDays.concat(today).sort().slice(-800) };
}

// ---------------------------------------------------------------- settings

export function setSettings(d: D, patch: Partial<Settings>): D {
  return { ...d, settings: { ...d.settings, ...patch } };
}

/** Folds a Home section open or shut. Distinct from hiding it entirely. */
export function toggleCollapsed(d: D, key: keyof Settings['collapsed']): D {
  return {
    ...d,
    settings: { ...d.settings, collapsed: { ...d.settings.collapsed, [key]: !d.settings.collapsed[key] } },
  };
}

export function toggleSection(d: D, key: keyof Settings['sections']): D {
  return {
    ...d,
    settings: { ...d.settings, sections: { ...d.settings.sections, [key]: !d.settings.sections[key] } },
  };
}
