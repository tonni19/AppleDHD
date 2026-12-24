'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { activeScreen, activeSheets, activeTab, sameLayer, screen, withoutSheets, type Layer, type ScreenName, type SheetName, type TabName } from '@/lib/routes';

export interface Nav {
  screen: { name: ScreenName; param?: string };
  /** The screen the current one was opened from, for layouts that show both. */
  under: { name: ScreenName; param?: string };
  sheets: { name: SheetName; param?: string }[];
  /** Which tab the current screen belongs to. */
  tab: TabName;
  canPop: boolean;
  push: (layer: Layer) => void;
  pop: () => void;
  /** Swaps the top layer, leaving nothing behind to go back to. */
  replace: (layer: Layer) => void;
  selectTab: (tab: TabName) => void;
}

const ROOT: Layer[] = [screen('home')];

/**
 * Next keeps a mark of its own in every history entry, and reloads the whole page
 * when going back to one without it. So entries are added to, never overwritten.
 */
const withMark = (entry: Entry) => ({ ...(window.history.state as object | null), ...entry });

interface Entry { appledhd: Layer[]; at: number }

function entryOf(state: unknown): Entry | null {
  const e = state as Partial<Entry> | null;
  return e && Array.isArray(e.appledhd) && e.appledhd.length > 0 && typeof e.at === 'number' ? e as Entry : null;
}

/**
 * The navigation stack, kept in the browser's own history.
 *
 * Every history entry carries the whole stack it stands for, so wherever the
 * browser lands (back, forward, several steps at once, a reload) the app reads
 * where it is instead of guessing how many layers to remove.
 */
export function useNav(): Nav {
  const [stack, setStack] = useState<Layer[]>(ROOT);
  const now = useRef<Entry>({ appledhd: ROOT, at: 0 });
  /** Set while a requested step back is still on its way; anything asked meanwhile waits for it. */
  const leaving = useRef(false);
  const waiting = useRef<(() => void)[]>([]);

  const show = useCallback((entry: Entry) => {
    now.current = entry;
    setStack(entry.appledhd);
  }, []);

  /** Shows a stack and records it as a new history entry, or in place of this one. */
  const go = useCallback((next: Layer[], how: 'push' | 'replace') => {
    const entry: Entry = { appledhd: next, at: now.current.at + (how === 'push' ? 1 : 0) };
    try {
      if (how === 'push') window.history.pushState(withMark(entry), '');
      else window.history.replaceState(withMark(entry), '');
    } catch {
      // History unavailable (some webview configurations) — navigation still works.
    }
    show(entry);
  }, [show]);

  const whenSettled = useCallback((run: () => void) => {
    if (leaving.current) waiting.current.push(run);
    else run();
  }, []);

  const push = useCallback((layer: Layer) => whenSettled(() => {
    const cur = now.current.appledhd;
    // Guard against double-taps pushing the same destination twice.
    if (sameLayer(cur[cur.length - 1], layer)) return;
    go(cur.concat(layer), 'push');
  }), [go, whenSettled]);

  const replace = useCallback((layer: Layer) => whenSettled(() => {
    go(now.current.appledhd.slice(0, -1).concat(layer), 'replace');
  }), [go, whenSettled]);

  const settle = useCallback(() => {
    leaving.current = false;
    const queue = waiting.current;
    waiting.current = [];
    queue.forEach(run => run());
  }, []);

  const pop = useCallback(() => {
    const cur = now.current;
    // A second tap before the first has landed must not close two things.
    if (leaving.current || cur.appledhd.length < 2) return;
    if (cur.at === 0) {
      go(cur.appledhd.slice(0, -1), 'replace');
      return;
    }
    leaving.current = true;
    window.history.back();
    // If the browser never answers, step back without it.
    window.setTimeout(() => {
      if (!leaving.current) return;
      if (now.current === cur) go(cur.appledhd.slice(0, -1), 'replace');
      settle();
    }, 600);
  }, [go, settle]);

  // A tab is a fresh start, never something stacked on the last one, but it is a
  // place you went: the browser's back button returns to where you were.
  const selectTab = useCallback((tab: TabName) => whenSettled(() => {
    const cur = now.current.appledhd;
    if (cur.length === 1 && sameLayer(cur[0], screen(tab))) return;
    go([screen(tab)], 'push');
  }), [go, whenSettled]);

  useEffect(() => {
    // After a reload the entry is still here, so you stay on the page you were
    // on. A sheet is not reopened: what was typed in it is gone.
    const saved = entryOf(window.history.state);
    const start: Entry = saved ? { appledhd: withoutSheets(saved.appledhd), at: saved.at } : { appledhd: ROOT, at: 0 };
    try { window.history.replaceState(withMark(start), ''); } catch { /* as above */ }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- history exists only in the browser, after the first render
    show(start);

    const onPop = (e: PopStateEvent) => {
      const entry = entryOf(e.state);
      show(entry ?? { appledhd: ROOT, at: 0 });
      settle();
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [show, settle]);

  return useMemo(() => {
    const current = activeScreen(stack);
    const screens = withoutSheets(stack);
    return {
      screen: current,
      under: activeScreen(screens.slice(0, -1)),
      sheets: activeSheets(stack),
      tab: activeTab(stack),
      canPop: stack.length > 1,
      push, pop, replace, selectTab,
    };
  }, [stack, push, pop, replace, selectTab]);
}
