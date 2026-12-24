'use client';

import { useEffect, useState } from 'react';
import { EDGE, FONT } from '@/lib/constants';
import type { Timer } from '@/lib/types';
import { Icon } from './icons/Icon';

/** Time since the timer started, worked out from the clock each second so a sleeping phone cannot fall behind. */
export function Elapsed({ timer }: { timer: Timer }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);
  const s = Math.max(0, Math.floor((now - timer.startedAt) / 1000));
  const two = (n: number) => String(n).padStart(2, '0');
  return <span style={{ fontVariantNumeric: 'tabular-nums' }}>{s >= 3600 ? `${Math.floor(s / 3600)}:` : ''}{two(Math.floor(s / 60) % 60)}:{two(s % 60)}</span>;
}

/** The running timer in the side navigation: what is being timed, and a way to stop it from anywhere. */
export function TimerChip({ timer, name, words, onStop, onOpen }: { timer: Timer; name: string; words: boolean; onStop: () => void; onOpen: () => void }) {
  if (!words) {
    return (
      <button type="button" onClick={onOpen} aria-label={`timing ${name}, open goals`} title={`timing ${name}`} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 1, padding: '6px 8px', borderRadius: 14, background: 'var(--mild-soft)', border: `2px solid ${EDGE}`, color: 'var(--mild-ink)', fontFamily: FONT.display, fontWeight: 700, fontSize: 13, lineHeight: 1.1 }}>
        <Icon name="clock" size={15} strokeWidth={2.8} /><Elapsed timer={timer} />
      </button>
    );
  }
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 9px 8px 12px', borderRadius: 18, background: 'var(--mild-soft)', border: `2px solid ${EDGE}`, boxShadow: 'var(--lift)' }}>
      <button type="button" data-still onClick={onOpen} style={{ flex: 1, minWidth: 0, textAlign: 'left' }}>
        <span style={{ display: 'block', fontFamily: FONT.display, fontWeight: 700, fontSize: 19, lineHeight: 1.1, color: 'var(--mild-ink)' }}><Elapsed timer={timer} /></span>
        <span style={{ display: 'block', fontFamily: FONT.hand, fontSize: 15, lineHeight: 1.2, color: 'var(--mild-ink)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{name}</span>
      </button>
      <button type="button" onClick={onStop} aria-label={`stop timing ${name} and log it`} style={{ flex: 'none', height: 38, padding: '0 12px', borderRadius: 13, background: 'var(--paper)', border: `2px solid ${EDGE}`, fontFamily: FONT.display, fontWeight: 700, fontSize: 14, color: 'var(--mild-ink)' }}>stop</button>
    </div>
  );
}
