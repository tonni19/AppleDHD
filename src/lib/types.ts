export type Scope = 'day' | 'week' | 'month';

/** Sections the user can show or hide, in the order they appear on Home. */
export type SectionKey = 'calendar' | 'today' | 'upcoming' | 'goals' | 'cycle' | 'budget' | 'notes';

export const SECTION_KEYS: SectionKey[] = ['calendar', 'today', 'upcoming', 'goals', 'cycle', 'budget', 'notes'];

export const SECTION_LABEL: Record<SectionKey, string> = {
  calendar: 'calendar',
  today: "today's plan",
  upcoming: 'upcoming',
  goals: 'extra goals',
  cycle: 'menstrual cycle',
  budget: 'budget planner',
  notes: 'notepad',
};

// ---------------------------------------------------------------- domain

export type RepeatEvery = 'day' | 'week' | 'month';

export interface Repeat {
  every: RepeatEvery;
  /** Last date the repeat runs; null means it keeps going. */
  until: string | null;
  /** Weekly repeats on more than one weekday: 0 = Sunday … 6 = Saturday. Absent means the first date's own weekday. */
  days?: number[];
}

/** One small piece of a task. */
export interface Step {
  id: string;
  text: string;
  /** The occurrence date it was ticked for, so a repeating task starts afresh each time. */
  doneOn: string | null;
}

/** Time set aside to work towards something that is due later. */
export interface Session {
  id: string;
  date: string;
  time: string;
  minutes: number;
  done: boolean;
}

export interface Task {
  id: string;
  title: string;
  cat: string;
  date: string;
  /** 'HH:MM', or null for an all-day item that sorts above timed ones. */
  time: string | null;
  /** The last day, when it is not the first. An evening that runs past midnight ends the next day. */
  endDate?: string;
  /** 'HH:MM' on the last day. Only ever set together with `time`. */
  endTime?: string;
  /** The date and time are when it has to be finished, not when it happens. */
  due?: true;
  /** Minutes it will probably take, for anything without a start and an end. */
  effort?: number;
  /** Minutes worked on it with the timer. */
  worked?: number;
  /** Happens whether or not anyone ticks it: a class, a meeting, a birthday. */
  fixed?: true;
  /** Kept for some day, so it belongs to no date. `date` is then only when it was written down. */
  someday?: true;
  steps?: Step[];
  /** Planned work before a deadline. Only on tasks that are due. */
  sessions?: Session[];
  /**
   * Set only on the row standing for one session, never saved. Such a row looks
   * like any other task, with an id of `task#session`.
   */
  session?: string;
  done: boolean;
  note?: string;
  /** Minutes before the task to fire a local notification; null = no reminder. */
  remind: number | null;
  /**
   * A repeating task is stored once and expanded when read, so "every Tuesday"
   * is one row rather than a hundred. `date` becomes the series start.
   */
  repeat: Repeat | null;
  /** Occurrence dates already ticked off. Repeating tasks only. */
  doneDates: string[];
  /** Occurrence dates deleted individually. Repeating tasks only. */
  skipDates: string[];
  /**
   * Manual position within its day, counted from 1. Zero means nobody has placed
   * it, so it sorts by time (and after anything that was placed by hand).
   */
  order: number;
  /** The same, per occurrence date. Repeating tasks only: one day's order is not every day's. */
  dayOrder?: Record<string, number>;
  createdAt: number;
}

export interface Goal {
  id: string;
  name: string;
  /** Target hours per day. */
  perDay: number;
  targetD: number;
  startDate: string;
  /** ISO date -> hours actually worked that day. Replaces the old boolean ticks. */
  log: Record<string, number>;
  archived?: boolean;
  createdAt: number;
}

/** One logged period. `end` stays null while it is still ongoing. */
export interface PeriodEntry {
  id: string;
  start: string;
  end: string | null;
}

export interface Budget {
  scope: Scope;
  amount: number;
  saving: number;
}

export interface Spend {
  id: string;
  date: string;
  amount: number;
  label?: string;
}

export interface BudgetNote {
  id: string;
  date: string;
  text: string;
  done: boolean;
}

/** A note is either a page you write on or a board you stick things to. */
export type NoteKind = 'page' | 'board';

export interface Sticky {
  id: string;
  text: string;
  /** Index into STICKY_TINT; stored as a number so the palette can change. */
  color: number;
  order: number;
}

export interface ListNote {
  id: string;
  title: string;
  kind: NoteKind;
  /** Index into STICKY_TINT — notes and stickies share one palette. */
  color: number;
  /** Ruled-paper contents. Used by pages; empty on boards. */
  text: string;
  /** Line numbers of ticked checklist items. See lib/checklist. */
  checked: number[];
  /** Sticky notes. Used by boards; empty on pages. */
  stickies: Sticky[];
  updatedAt: number;
}

/** The day a week starts on: 0 = Sunday … 6 = Saturday, matching Date#getDay(). */
export type WeekStart = 0 | 1 | 2 | 3 | 4 | 5 | 6;

/** A set of colours for the whole app. */
export type Look = 'peach' | 'matcha' | 'blueberry';

export interface Settings {
  look: Look;
  currency: string;
  weekStart: WeekStart;
  /** How far ahead the home "upcoming" list looks, in days. */
  upcomingDays: number;
  /** Opacity of every card shell. 1 = fully solid. */
  cardOpacity: number;
  artworkUrl: string;
  artworkEnabled: boolean;
  sections: Record<SectionKey, boolean>;
  /** Which sections are folded shut on Home. Shown but collapsed is not hidden. */
  collapsed: Record<SectionKey, boolean>;
  haptics: boolean;
  notifications: boolean;
  /** Manual override for cycle length; null means average the logged history. */
  cycleLength: number | null;
  /** Note kept on the home screen for quick reference; null for none. */
  pinnedNote: string | null;
  /** Set once the welcome card is dismissed. Not offered as a setting. */
  guideSeen: boolean;
  /**
   * Show the daily streak. Turning it off hides it but keeps recording, so
   * switching it back on does not wipe out a streak that was quietly continuing.
   */
  streak: boolean;
  /** The part of the day that gets planned, 'HH:MM'. */
  dayStart: string;
  dayEnd: string;
  /** The most planned work one day may hold, in minutes. */
  dailyLimit: number;
  /** Weekdays nothing is planned on. */
  restDays: number[];
  /** When it is easiest to concentrate; null for no preference. */
  bestTime: BestTime | null;
  /** The reminder a new timed task starts with, in minutes before; null for none. */
  remindBy: number | null;
  /** The two pages of your own in the phone's tab bar. */
  tabs: PickedTab[];
  /** The last evening the day was closed, so it is asked once. */
  wrapped: string | null;
  /** The side bar of a large window folded to its drawings. */
  slimSide: boolean;
  /** Little key caps next to what a key does. */
  showKeys: boolean;
}

export type BestTime = 'morning' | 'afternoon' | 'evening';
export type PickedTab = 'goals' | 'notes' | 'budget' | 'cycle';
export const PICKED_TABS: PickedTab[] = ['goals', 'notes', 'budget', 'cycle'];

// ---------------------------------------------------------------- persistence

/**
 * Everything written to disk. Deliberately excludes the current date, open sheets,
 * scroll position and in-flight drafts: restoring those is what made the app think
 * it was still yesterday when reopened the next morning.
 */
export interface PersistedData {
  tasks: Task[];
  goals: Goal[];
  periods: PeriodEntry[];
  budget: Budget;
  spends: Spend[];
  budgetNotes: BudgetNote[];
  lists: ListNote[];
  /** Local ISO dates on which the user did something. Drives the streak. */
  activeDays: string[];
  settings: Settings;
  /** The running timer. Stored, so closing the app does not lose the time. */
  timer: Timer | null;
}

export interface Timer {
  /** What is being worked on: a goal, or a task (or one session of it) on a day. */
  goalId: string | null;
  taskId: string | null;
  date: string | null;
  /** How long it was meant to run; null runs until it is stopped. */
  minutes: number | null;
  /** Epoch ms. The elapsed time is always worked out from this, never counted. */
  startedAt: number;
}

// ---------------------------------------------------------------- drafts

export interface Draft {
  /** Set when editing an existing task rather than creating one. */
  id: string | null;
  repeat: Repeat | null;
  title: string;
  cat: string;
  date: string;
  time: string | null;
  note: string;
  remind: number | null;
  endDate: string | null;
  endTime: string | null;
  due: boolean;
  effort: number | null;
  fixed: boolean;
  someday: boolean;
  steps: Step[];
  /** For a repeating task: the one date being changed, or null to change every time. */
  only: string | null;
}
