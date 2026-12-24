'use client';

import type { ReactNode } from 'react';
import { INK } from '@/lib/constants';

/**
 * Time as a shape. The coloured part is what is left, and it shrinks, so how much
 * remains can be seen without reading a number or doing a sum.
 */
export function Ring({ left, size, color = 'var(--accent)', children }: { left: number; size: number; color?: string; children?: ReactNode }) {
  const r = 42;
  const around = 2 * Math.PI * r;
  const part = Math.max(0, Math.min(1, left));
  return (
    <div style={{ position: 'relative', width: size, height: size, flex: 'none' }}>
      <svg viewBox="0 0 100 100" width={size} height={size} aria-hidden="true" style={{ display: 'block' }}>
        <path d="M50 .8 C78 .2 99.4 21.6 99.2 50.4 C99 78.6 77.6 99.6 49.4 99.2 C21.8 98.8 .8 77.4 .9 49.6 C1 22 22.6 1.4 50 .8 Z" fill={INK} />
        <circle cx="50.2" cy="49.8" r={r - 6.6} fill="var(--paper)" />
        <circle cx="50" cy="50" r={r} fill="none" stroke="var(--sunk)" strokeWidth="9" />
        <circle
          cx="50" cy="50" r={r} fill="none" stroke={color} strokeWidth="9"
          strokeDasharray={`${around * part} ${around}`} transform="rotate(-90 50 50)" style={{ transition: 'stroke-dasharray .9s linear' }}
        />
      </svg>
      <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center' }}>{children}</div>
    </div>
  );
}
