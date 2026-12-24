'use client';

import type { CSSProperties } from 'react';

/** The café cut out of its wall, so it stands on whichever wall the look has. */
const CAFE = '/artwork/cafe.png';

/** Just the café from the foot of the artwork, at any width, blending into the wall around it. */
export function Scene({ style, className }: { style?: CSSProperties; className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={className}
      style={{
        aspectRatio: '1080 / 740', pointerEvents: 'none',
        backgroundImage: `url("${CAFE}")`, backgroundSize: '100% auto', backgroundPosition: 'center bottom', backgroundRepeat: 'no-repeat',
        ...style,
      }}
    />
  );
}
