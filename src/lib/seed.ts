import { addDays, todayISO } from './date';
import { settle } from './shape';
import type { PersistedData, Settings, Step, Task } from './types';
import { uid } from './uid';

/**
 * Sample data, offered from Settings — never loaded automatically.
 *
 * The previous build seeded this on first run, so a brand-new user opened the app
 * to someone else's exams, art commissions, logged period and budget. It now has
 * to be asked for.
 */
export function sampleData(settings: Settings): PersistedData {
  const today = todayISO();
  const now = Date.now();
  const task = (t: Partial<Task> & Pick<Task, 'title'>): Task => settle({ id: uid(), cat: 'mild', date: today, time: null, done: false, remind: null, repeat: null, doneDates: [], skipDates: [], order: 0, createdAt: now, ...t });
  const steps = (...texts: string[]): Step[] => texts.map(text => ({ id: uid(), text, doneOn: null }));

  return {
    tasks: [
      task({ title: 'statistics lecture', date: addDays(today, -7), time: '10:00', endTime: '11:30', fixed: true, repeat: { every: 'week', until: null, days: [1, 3, 5] } }),
      task({ title: 'algorithms lecture', date: addDays(today, -7), time: '13:00', endTime: '14:30', fixed: true, repeat: { every: 'week', until: null, days: [0, 2, 4] } }),
      task({ title: 'gym', date: addDays(today, -7), time: '18:00', endTime: '19:00', repeat: { every: 'week', until: null }, doneDates: [addDays(today, -7)] }),
      task({ title: 'take a short walk', effort: 15, repeat: { every: 'day', until: null } }),
      task({ title: 'practise dsa', time: '08:30', endTime: '09:15', done: true, worked: 40 }),
      task({ title: 'revise statistics', cat: 'important', time: '19:30', endTime: '20:30' }),
      task({ title: 'email the supervisor', cat: 'important', effort: 10, steps: steps('open the last email', 'write two lines', 'send it') }),
      task({ title: 'tidy the desk', effort: 15 }),
      task({
        title: 'group project report', cat: 'vimp', date: addDays(today, 6), time: '23:59', due: true, effort: 240,
        steps: steps('make the outline', 'write the method part', 'add the figures', 'read it once aloud'),
        sessions: [1, 2, 3, 4].map(n => ({ id: uid(), date: addDays(today, n), time: '16:00', minutes: 60, done: false })),
      }),
      task({ title: 'algorithms exam', cat: 'vimp', date: addDays(today, 9), time: '09:00', endTime: '11:00', remind: 60 }),
      task({ title: 'trip with the family', date: addDays(today, 11), endDate: addDays(today, 13), fixed: true }),
      task({ title: 'return the library books', date: addDays(today, -2), effort: 20 }),
      task({ title: 'learn to make ramen', someday: true }),
      task({ title: 'sort old photos', someday: true }),
    ],

    goals: [
      {
        id: uid(), name: 'art commission', perDay: 2, targetD: 10, startDate: addDays(today, -6), createdAt: now,
        log: logFrom(today, [[-6, 2], [-5, 2], [-4, 1.5], [-3, 2.5], [-2, 2], [-1, 1]]),
      },
      {
        id: uid(), name: 'animation practice', perDay: 1.5, targetD: 15, startDate: addDays(today, -9), createdAt: now,
        log: logFrom(today, [[-9, 1.5], [-8, 2], [-7, 1], [-6, 1.5], [-5, 1.5], [-3, 0.5], [-2, 1.5], [-1, 2]]),
      },
      {
        id: uid(), name: 'machine learning course', perDay: 3, targetD: 20, startDate: addDays(today, -14), createdAt: now,
        log: logFrom(today, [[-14, 3], [-13, 2], [-12, 3], [-11, 4], [-10, 3], [-9, 1], [-7, 3], [-6, 3], [-5, 2], [-4, 3], [-2, 1.5], [-1, 3]]),
      },
    ],

    periods: [
      { id: uid(), start: addDays(today, -42), end: addDays(today, -38) },
      { id: uid(), start: addDays(today, -13), end: addDays(today, -9) },
    ],

    budget: { scope: 'week', amount: 3000, saving: 5000 },

    spends: [
      { id: uid(), date: addDays(today, -4), amount: 260, label: 'groceries' },
      { id: uid(), date: addDays(today, -3), amount: 90, label: 'bus fare' },
      { id: uid(), date: addDays(today, -2), amount: 415 },
      { id: uid(), date: addDays(today, -1), amount: 150, label: 'coffee' },
    ],

    budgetNotes: [
      { id: uid(), date: addDays(today, -1), text: 'bought bazar', done: true },
      { id: uid(), date: today, text: 'need a new drawing tablet', done: false },
    ],

    lists: [
      {
        id: uid(), title: 'monthly rent', kind: 'page', color: 0, stickies: [], checked: [0], updatedAt: now,
        text: '- flat 3B rent — 12000\n- water bill — 450\n- gas — 1050',
      },
      {
        id: uid(), title: 'resolutions', kind: 'page', color: 2, stickies: [], checked: [], updatedAt: now,
        text: '- draw every day\n- sleep before 1am\n- finish the ML course',
      },
      {
        id: uid(), title: 'ideas', kind: 'board', color: 3, text: '', checked: [], updatedAt: now,
        stickies: [
          { id: uid(), text: 'tomato sticker sheet', color: 0, order: 0 },
          { id: uid(), text: 'ask about the animation course', color: 1, order: 1 },
          { id: uid(), text: 'birthday gift — sketchbook?', color: 2, order: 2 },
        ],
      },
    ],

    // Six days running, ending yesterday — the streak is alive and waiting for today.
    activeDays: [-6, -5, -4, -3, -2, -1].map(n => addDays(today, n)).concat([-12, -11, -10].map(n => addDays(today, n))),

    // The planner's own preferences stay: loading an example must not change how the app looks.
    settings: { ...settings, pinnedNote: null, guideSeen: true },
    timer: null,
  };
}

function logFrom(today: string, pairs: [number, number][]): Record<string, number> {
  const out: Record<string, number> = {};
  pairs.forEach(([offset, hours]) => { out[addDays(today, offset)] = hours; });
  return out;
}
