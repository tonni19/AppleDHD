'use client';

import { createContext, useContext, useSyncExternalStore } from 'react';

/**
 * Which arrangement of the app this window gets.
 *
 *   phone       one column, tabs under the thumb
 *   landscape   a phone on its side: a slim rail, two columns
 *   tablet      upright tablet: rail, a full-width month, the day below it
 *   tabletWide  tablet on its side, small laptop: rail, month and day side by side
 *   desktop     labelled sidebar, month and day side by side, dialogs, shortcuts
 *   wide        the same with a third column for what is ahead
 *
 * Decided by the room there is, not by guessing the device, so a narrow desktop
 * window gets the phone app and a tablet in split view gets what fits.
 */
export type LayoutMode = 'phone' | 'landscape' | 'tablet' | 'tabletWide' | 'desktop' | 'wide';

export interface Layout {
  mode: LayoutMode;
  /** Navigation down the side instead of along the bottom. */
  side: boolean;
  /** The side navigation has words next to its drawings. */
  labels: boolean;
  /** Home shows the chosen day next to (or under) the month, so a day never needs its own screen. */
  dayBeside: boolean;
  /** The notepad shows its list next to the open note. */
  noteBeside: boolean;
}

export function layoutFor(width: number, height: number): LayoutMode {
  if (width < 600) return 'phone';
  if (height < 500 && width < 1100) return 'landscape';
  if (width < 700) return 'phone';
  if (width < 1000) return 'tablet';
  if (width < 1280) return 'tabletWide';
  if (width < 1680) return 'desktop';
  return 'wide';
}

const LAYOUTS: Record<LayoutMode, Layout> = {
  phone: { mode: 'phone', side: false, labels: false, dayBeside: false, noteBeside: false },
  landscape: { mode: 'landscape', side: true, labels: false, dayBeside: false, noteBeside: false },
  tablet: { mode: 'tablet', side: true, labels: false, dayBeside: true, noteBeside: false },
  tabletWide: { mode: 'tabletWide', side: true, labels: false, dayBeside: true, noteBeside: true },
  desktop: { mode: 'desktop', side: true, labels: true, dayBeside: true, noteBeside: true },
  wide: { mode: 'wide', side: true, labels: true, dayBeside: true, noteBeside: true },
};

function subscribe(changed: () => void): () => void {
  window.addEventListener('resize', changed);
  return () => window.removeEventListener('resize', changed);
}

export function useWindowLayout(): Layout {
  const mode = useSyncExternalStore(
    subscribe,
    () => {
      // The on-screen keyboard shortens a tablet's window; that must not turn it into a sideways phone.
      const typing = document.activeElement?.matches('input, textarea') && window.matchMedia('(pointer: coarse)').matches;
      const height = typing ? Math.max(window.innerHeight, 500) : window.innerHeight;
      return layoutFor(window.innerWidth, height);
    },
    () => 'phone' as const,
  );
  return LAYOUTS[mode];
}

export const LayoutContext = createContext<Layout>(LAYOUTS.phone);

export const useLayout = (): Layout => useContext(LayoutContext);
