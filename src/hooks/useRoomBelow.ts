'use client';

import { useLayoutEffect, useState, useSyncExternalStore, type RefObject } from 'react';

const onResize = (changed: () => void) => { window.addEventListener('resize', changed); return () => window.removeEventListener('resize', changed); };

/** The café's floor, along the foot of the window. The same as --floor-h. */
const FLOOR = 32;

/**
 * How much height there is between the top of something and the floor of the
 * window, so a calendar can end above the line instead of running through it.
 * Worked out as if its page were scrolled to the top.
 */
export function useRoomBelow(at: RefObject<HTMLElement | null>, floor: boolean): number {
  const windowHeight = useSyncExternalStore(onResize, () => window.innerHeight, () => 800);
  const [above, setAbove] = useState(150);
  // Looked at after every picture, because what stands above it comes and goes.
  // eslint-disable-next-line react-hooks/exhaustive-deps -- it only sets a number that changed, so it settles at once
  useLayoutEffect(() => {
    if (!at.current) return;
    const page = at.current.closest('.ap-scroll');
    const top = Math.round(at.current.getBoundingClientRect().top + (page?.scrollTop ?? 0));
    // eslint-disable-next-line react-hooks/set-state-in-effect -- a size can only be measured once it is drawn
    if (Math.abs(top - above) > 3) setAbove(top);
  });
  return windowHeight - above - (floor ? FLOOR : 0);
}
