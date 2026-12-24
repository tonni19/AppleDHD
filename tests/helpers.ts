import { emptyData } from '@/lib/defaults';
import { tasksForDate } from '@/lib/logic';
import type { Draft, PersistedData } from '@/lib/types';

export const TODAY = '2026-12-25';
export const draft = (o: Partial<Draft> = {}): Draft => ({ id: null, repeat: null, title: 'x', cat: 'mild', date: TODAY, time: '09:00', note: '', remind: null, endDate: null, endTime: null, due: false, effort: null, fixed: false, someday: false, steps: [], only: null, ...o });
export const weekly = { every: 'week', until: null } as const;
export const daily = { every: 'day', until: null } as const;
export const titles = (d: PersistedData, day = TODAY) => tasksForDate(d.tasks, day).map(t => t.title);
export { emptyData };
