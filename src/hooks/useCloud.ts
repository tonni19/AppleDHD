'use client';

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Cloud, OFF, type CloudView } from '@/lib/cloud';
import { isNative } from '@/lib/platform';
import { readNow } from '@/lib/storage';
import { KEY } from '@/lib/persist';
import type { Store } from './useStore';

export interface Shared extends CloudView { signIn: () => void; signOut: () => void; look: () => void; remove: () => void }
const nothing = () => {};
const none = () => () => {};
const off = () => OFF;

/** One planner on several devices, where the website was put up with the means for it. */
export function useCloud(store: Store, say: (text: string) => void): Shared {
  const { ready, held, data } = store;
  const [cloud, setCloud] = useState<Cloud | null>(null);
  const tell = useRef(say);
  const lost = useRef(false);
  useEffect(() => { tell.current = say; }, [say]);
  useEffect(() => { lost.current = store.problem?.kind === 'broken'; }, [store.problem]);

  useEffect(() => {
    if (!ready || !process.env.SYNC || isNative() || typeof DecompressionStream === 'undefined') return;
    const c = new Cloud(held, text => tell.current(text), process.env.DRIVE ?? '');
    // How a visit to Google's page ended is in the address once, and does not stay there.
    const url = new URL(location.href), back = url.searchParams.get('sync');
    if (back) { url.searchParams.delete('sync'); history.replaceState(history.state, '', url); }
    c.start(back, lost.current || readNow(KEY) === null);
    // Made once the planner is there, which is only known here.
    setCloud(c);
    const seen = () => c.front(document.visibilityState === 'visible');
    document.addEventListener('visibilitychange', seen);
    return () => { document.removeEventListener('visibilitychange', seen); c.stop(); };
  }, [ready, held]);
  useEffect(() => { cloud?.changed(); }, [cloud, data]);

  const view = useSyncExternalStore(cloud?.subscribe ?? none, cloud?.snapshot ?? off, off);
  const signOut = useCallback(() => { void cloud?.signOut(); }, [cloud]);
  const remove = useCallback(() => { void cloud?.remove(); }, [cloud]);
  return { ...view, signIn: cloud?.signIn ?? nothing, look: cloud?.look ?? nothing, signOut, remove };
}
