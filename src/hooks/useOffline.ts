'use client';

import { useEffect } from 'react';
import { isNative } from '@/lib/platform';

/**
 * Lets the web version open without a connection. The planner was always on the
 * device; only the page around it needed the network.
 *
 * Not in the packaged app, which already carries its own files, and not in
 * development, where a cache would serve yesterday's code.
 */
export function useOffline(): void {
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production' || isNative() || !('serviceWorker' in navigator)) return;
    navigator.serviceWorker.register('/sw.js').catch(() => { /* still works, just not offline */ });
  }, []);
}
