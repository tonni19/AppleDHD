'use client';

import { useEffect, useRef } from 'react';

/** Shown in the shortcuts sheet, in this order. */
export const SHORTCUTS: [keys: string[], does: string][] = [
  [['N'], 'add a task'],
  [['/'], 'search'],
  [['T'], 'go to today'],
  [['←', '→'], 'day before, day after'],
  [['↑', '↓'], 'week before, week after'],
  [['M', 'W'], 'month view, week view'],
  [['1', '–', '5'], 'jump to a page (on the budget page, numbers go into the sum)'],
  [[','], 'settings'],
  [['Ctrl', 'Z'], 'undo the last removal'],
  [['Esc'], 'close, or go back'],
  [['?'], 'show this list'],
];

export type Shortcut = 'add' | 'search' | 'today' | 'left' | 'right' | 'up' | 'down' | 'month' | 'week' | 'undo' | 'back' | 'help' | 'settings' | { tab: number };

function read(e: KeyboardEvent): Shortcut | null {
  const cmd = e.ctrlKey || e.metaKey;
  if (e.altKey) return null;
  if (cmd) {
    const k = e.key.toLowerCase();
    if (e.shiftKey) return null;
    return k === 'k' ? 'search' : k === 'z' ? 'undo' : null;
  }
  switch (e.key) {
    case 'n': case 'N': return 'add';
    case '/': return 'search';
    case 't': case 'T': return 'today';
    case 'm': case 'M': return 'month';
    case 'w': case 'W': return 'week';
    case '?': return 'help';
    case ',': return 'settings';
    case 'Escape': return 'back';
    case 'ArrowLeft': return 'left';
    case 'ArrowRight': return 'right';
    case 'ArrowUp': return 'up';
    case 'ArrowDown': return 'down';
    default: return /^[1-9]$/.test(e.key) ? { tab: Number(e.key) - 1 } : null;
  }
}

/**
 * Keys that work anywhere in the app. The handler returns true when it used the
 * key; otherwise the browser gets it, so arrows still scroll where there is no
 * calendar to move in. Nothing fires while somebody is typing.
 */
export function useShortcuts(enabled: boolean, handler: (s: Shortcut) => boolean): void {
  const latest = useRef(handler);
  useEffect(() => { latest.current = handler; }, [handler]);

  useEffect(() => {
    if (!enabled) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing) return;
      const shortcut = read(e);
      if (!shortcut) return;
      const el = e.target instanceof Element ? e.target : null;
      const typing = el?.closest('input, textarea, select, [role=listbox]');
      if (typing && !(shortcut === 'search' && (e.ctrlKey || e.metaKey))) return;
      // A handle that moves things with the arrow keys keeps them.
      if (typeof shortcut === 'string' && e.key.startsWith('Arrow') && el?.closest('[data-arrows]')) return;
      if (latest.current(shortcut)) e.preventDefault();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [enabled]);
}
