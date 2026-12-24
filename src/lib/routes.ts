import type { PickedTab, SectionKey } from './types';

/** Screens reachable from the tab bar. */
export type TabName = 'home' | 'calendar' | 'goals' | 'cycle' | 'budget' | 'notes' | 'more';

/** Every full-screen destination. */
export type ScreenName = TabName | 'day' | 'note' | 'settings' | 'search' | 'focus';

/** Every sheet (a dialog on larger screens). Sheets live in the nav stack so back dismisses them. */
export type SheetName = 'addTask' | 'planTask' | 'wrapUp' | 'editGoal' | 'budgetSettings' | 'newNote' | 'renameNote' | 'logPeriod' | 'logHours' | 'shortcuts';

export type Layer =
  | { t: 'screen'; name: ScreenName; param?: string }
  | { t: 'sheet'; name: SheetName; param?: string };

export const screen = (name: ScreenName, param?: string): Layer => ({ t: 'screen', name, param });
export const sheet = (name: SheetName, param?: string): Layer => ({ t: 'sheet', name, param });

/** Tabs map onto the section the user can hide, so hiding a section hides its tab. */
export const TAB_SECTION: Record<TabName, SectionKey | null> = {
  home: null,
  calendar: 'calendar',
  more: null,
  goals: 'goals',
  cycle: 'cycle',
  budget: 'budget',
  notes: 'notes',
};

/** Down the side there is room for every page, and home already has the calendar on it. */
export const TAB_ORDER: TabName[] = ['home', 'goals', 'cycle', 'budget', 'notes'];
const TABS: TabName[] = [...TAB_ORDER, 'calendar', 'more'];

export const TAB_LABEL: Record<TabName, string> = {
  home: 'today',
  calendar: 'calendar',
  more: 'more',
  goals: 'goals',
  cycle: 'cycle',
  budget: 'budget',
  notes: 'notes',
};

export function visibleTabs(sections: Record<SectionKey, boolean>): TabName[] {
  return TAB_ORDER.filter(t => {
    const key = TAB_SECTION[t];
    return key === null || sections[key];
  });
}

/**
 * The bar along the bottom of a phone: today and the calendar, two pages of
 * somebody's own choosing, and a way to the rest. A page switched off in Settings
 * gives its place to the next one that is on.
 */
export function phoneTabs(sections: Record<SectionKey, boolean>, picked: PickedTab[]): TabName[] {
  const on = [...picked, ...(['goals', 'notes', 'budget', 'cycle'] as const)].filter((t, i, all) => sections[t] && all.indexOf(t) === i);
  return ['home', ...(sections.calendar ? ['calendar' as const] : []), ...on.slice(0, 2), 'more'];
}

/** The topmost full screen — what the page body should render. */
export function activeScreen(stack: Layer[]): { name: ScreenName; param?: string } {
  for (let i = stack.length - 1; i >= 0; i--) {
    const l = stack[i];
    if (l.t === 'screen') return { name: l.name, param: l.param };
  }
  return { name: 'home' };
}

/** The tab the current screen sits under, however it was reached. */
export function activeTab(stack: Layer[]): TabName {
  for (let i = stack.length - 1; i >= 0; i--) {
    const l = stack[i];
    if (l.t !== 'screen') continue;
    if (l.name === 'note') return 'notes';
    if (TABS.includes(l.name as TabName)) return l.name as TabName;
  }
  return 'home';
}

export function withoutSheets(stack: Layer[]): Layer[] {
  const screens = stack.filter(l => l.t === 'screen');
  return screens.length ? screens : [screen('home')];
}

/** Sheets stacked above the active screen, bottom-most first. */
export function activeSheets(stack: Layer[]): { name: SheetName; param?: string }[] {
  const out: { name: SheetName; param?: string }[] = [];
  for (let i = stack.length - 1; i >= 0; i--) {
    const l = stack[i];
    if (l.t === 'screen') break;
    out.unshift({ name: l.name, param: l.param });
  }
  return out;
}

export function sameLayer(a: Layer, b: Layer): boolean {
  return a.t === b.t && a.name === b.name && a.param === b.param;
}
