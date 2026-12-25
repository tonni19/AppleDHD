/*
 * Every colour in the app has a name here and its value in globals.css, once for
 * each look. A screen says what a colour is for, never what it is, so a look can
 * change without touching a screen.
 */

/** The drawn outline. Only for what stands on the wall by itself: cards, pages, the main button. */
export const INK = 'var(--ink)';

/** The quieter outline, for everything inside a card. If all of it is outlined in ink, none of it stands out. */
export const EDGE = 'var(--edge)';

/** The wall behind it all. */
export const WALL = 'var(--wall)';

/** What every card is made of. Sections are told apart by their drawing, not by painting whole cards. */
export const CARD = 'var(--card)';

/** A day of the calendar, in the colour of the wall behind it, and one with a period on it. */
export const SLIP = {
  day: 'color-mix(in srgb, var(--room) 30%, var(--card))',
  cycle: 'color-mix(in srgb, var(--cycle) 20%, var(--card))',
} as const;

export type CatKey = 'mild' | 'important' | 'vimp';

export interface CatInfo {
  color: string;
  soft: string;
  ink: string;
  /** The full-strength colour and the ink that reads on it, for when it is the chosen one. */
  solid: string;
  onSolid: string;
  label: string;
  full: string;
}

const cat = (key: string, label: string, full: string): CatInfo => ({
  color: `var(--${key})`, soft: `var(--${key}-soft)`, ink: `var(--${key}-ink)`, solid: `var(--${key}-solid)`, onSolid: `var(--${key}-on)`, label, full,
});

export const CATS: Record<CatKey, CatInfo> = {
  mild: cat('mild', 'mild', 'mild'),
  important: cat('imp', 'important', 'important'),
  vimp: cat('vimp', 'very imp', 'very important'),
};

export const CAT_KEYS: CatKey[] = ['mild', 'important', 'vimp'];

// older data used task/exam/presentation/deadline categories — keep reading them.
const LEGACY: Record<string, CatKey> = { task: 'mild', exam: 'vimp', deadline: 'vimp', presentation: 'important' };

export function catOf(k: string): CatInfo {
  return CATS[k as CatKey] || CATS[LEGACY[k]] || CATS.mild;
}

/** Per-section accents, so each screen keeps its own identity. */
export const TONE = {
  brand: { bg: 'var(--card)', ink: 'var(--muted)', solid: 'var(--accent)' },
  today: { bg: 'var(--card)', ink: 'var(--muted)', solid: 'var(--accent)' },
  goals: { bg: 'var(--mild-soft)', ink: 'var(--mild-ink)', solid: 'var(--mild)' },
  cycle: { bg: 'var(--cycle-soft)', ink: 'var(--cycle-ink)', solid: 'var(--cycle)' },
  budget: { bg: 'var(--budget-soft)', ink: 'var(--budget-ink)', solid: 'var(--budget)' },
  notes: { bg: 'var(--imp-soft)', ink: 'var(--imp-ink)', solid: 'var(--imp)' },
  neutral: { bg: 'var(--sunk)', ink: 'var(--muted)', solid: 'var(--faint)' },
} as const;

export type ToneKey = keyof typeof TONE;

export const PIN = ['var(--imp)', 'var(--cycle)', 'var(--mild)', 'var(--budget)'];

/** The one strong colour. It marks the thing to do next, so a screen has one of it, or two. */
export const RED = 'var(--accent)';

/** Finished things: the colour drains out instead of the whole row fading, so they can still be read. */
export const DONE = { bg: 'var(--sunk)', ink: 'var(--muted)' };

/** Sticky note colours, paired with an ink that stays readable on them. */
export const STICKY_TINT = ['#ffe9a8', '#ffc9d6', '#d3e9be', '#dcd4f2', '#ffd9bd', '#c9e6ea'];
export const STICKY_INK = ['#7a5312', '#98305a', '#3a5a29', '#463668', '#8a4032', '#245e66'];

/** Font roles. Named for what they do, so swapping a typeface never lies. */
export const FONT = {
  display: "var(--font-signs), var(--font-display), system-ui, sans-serif",
  hand: "var(--font-signs), var(--font-hand), system-ui, sans-serif",
  body: "var(--font-signs), var(--font-body), system-ui, sans-serif",
};

/** Reminder offsets offered when adding a task, in minutes before it starts. */
export const REMIND_OPTIONS: { value: number | null; label: string }[] = [
  { value: null, label: 'none' },
  { value: 0, label: 'on time' },
  { value: 10, label: '10 min' },
  { value: 30, label: '30 min' },
  { value: 60, label: '1 hour' },
  { value: 1440, label: '1 day' },
];
