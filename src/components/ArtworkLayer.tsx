'use client';

import type { CSSProperties } from 'react';
import { useLayout } from '@/hooks/useLayout';
import { WALL } from '@/lib/constants';
import { DEFAULT_ARTWORK } from '@/lib/defaults';

interface Props {
  artworkUrl: string;
  enabled: boolean;
}

/**
 * The backdrop behind every screen.
 *
 * The artwork is a flat wall with its scene along the bottom edge, so it is pinned
 * to the bottom: however tall or short the screen, the scene stays whole and any
 * spare height is plain wall at the top. It does not move on scroll — panning would
 * slide the scene out of view.
 *
 * It is drawn for a phone. Anything wider gets the plain wall here and the scene,
 * whole, somewhere no card covers it: the foot of the sidebar on a desktop, the
 * end of Home on a tablet (see Scene).
 */
export function ArtworkLayer({ artworkUrl, enabled }: Props) {
  const { side } = useLayout();
  return (
    <div aria-hidden="true" style={{ position: 'absolute', inset: 0, overflow: 'hidden', pointerEvents: 'none', background: WALL }}>
      {enabled && !side && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            backgroundImage: `url("${artworkUrl}")`,
            backgroundSize: 'cover',
            backgroundPosition: 'center bottom',
            backgroundRepeat: 'no-repeat',
          }}
        />
      )}

      {/* A faint shade at the very top keeps the status bar readable on the light wall. */}
      {!side && <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(180deg, rgba(60,10,6,.2) 0%, rgba(60,10,6,0) 12%)' }} />}
    </div>
  );
}

/** Just the café from the foot of the artwork, at any width, blending into the wall around it. */
export function Scene({ style, className }: { style?: CSSProperties; className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={className}
      style={{
        aspectRatio: '1080 / 740', pointerEvents: 'none',
        backgroundImage: `url("${DEFAULT_ARTWORK}")`, backgroundSize: '100% auto', backgroundPosition: 'center bottom', backgroundRepeat: 'no-repeat',
        ...style,
      }}
    />
  );
}
