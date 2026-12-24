'use client';

import { useEffect, useState } from 'react';

/** The time, once a second, for as long as something is being timed. */
export function useTick(running = true): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!running) return;
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [running]);
  return now;
}
