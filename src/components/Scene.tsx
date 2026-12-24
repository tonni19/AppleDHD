'use client';

import type { CSSProperties } from 'react';

/** The café cut out of its wall. The room around it is painted here, in the look's own colours. */
const CAFE = '/artwork/cafe.png';
/** Tonni's line in the café, so the floor is drawn with the same ink. */
const LINE = '#2b1b16';

/** Where the counter meets the ground, as a share of the drawing's height. */
const GROUND = 0.935;
const SHAPE = 1080 / 740;

function Floor({ style, line }: { style: CSSProperties; line: number }) {
  return (
    <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, background: 'var(--floor)', ...style }}>
      <svg viewBox="0 0 1200 10" preserveAspectRatio="none" style={{ position: 'absolute', left: 0, top: -5, width: '100%', height: 10, overflow: 'visible' }}>
        <path d="M-5 5.4 C120 3.6 210 6.6 340 5 S560 4 690 5.8 S930 3.8 1040 5.2 S1160 6 1205 4.6" fill="none" stroke={LINE} strokeWidth={line} vectorEffect="non-scaling-stroke" />
      </svg>
    </div>
  );
}

/**
 * The café from the foot of the artwork.
 *
 * On its own it is only the furniture, to stand in a `Room`: it takes the height it
 * is given and puts its feet over the edge of the floor. With `room` it brings its
 * own wall and floor, edge to edge, for the end of a phone's page. `width` is about
 * how wide it is shown, for picking the right copy.
 */
export function Scene({ style, className, room = false, width = 256 }: { style?: CSSProperties; className?: string; room?: boolean; width?: number }) {
  const cafe = (
    // eslint-disable-next-line @next/next/no-img-element -- static export has no image optimizer
    <img
      src={CAFE}
      srcSet={`/small/cafe-280.webp 280w, /small/cafe-540.webp 540w, ${CAFE} 1080w`}
      sizes={room ? '100vw' : `${width}px`}
      alt=""
      draggable={false}
      style={{
        position: 'relative', zIndex: 1, display: 'block', aspectRatio: String(SHAPE), objectFit: 'cover', objectPosition: 'center bottom',
        ...(room ? { width: '100%' } : { height: '100%', maxWidth: '100%', margin: '0 auto', transform: `translateY(${(1 - GROUND) * 100}%)` }),
      }}
    />
  );
  if (!room) return <div aria-hidden="true" className={className} style={{ pointerEvents: 'none', ...style }}>{cafe}</div>;
  return (
    <div aria-hidden="true" className={className} style={{ flex: 'none', pointerEvents: 'none', ...style }}>
      <div
        style={{
          position: 'relative', overflow: 'hidden', marginTop: 14, padding: '34px 0 var(--content-bottom)',
          // Out to the edges of the screen, whatever the page keeps clear at its sides.
          width: '100vw', marginLeft: 'calc(50% - 50vw)', marginBottom: 'calc(-1 * var(--content-bottom))',
          background: 'linear-gradient(to bottom, transparent, var(--room) 46%)',
        }}
      >
        <div style={{ position: 'relative' }}>
          <Floor line={3.4} style={{ left: '-100vw', right: '-100vw', top: `${GROUND * 100}%`, bottom: 'calc(-1 * var(--content-bottom) - 2px)' }} />
          {cafe}
        </div>
      </div>
    </div>
  );
}

/**
 * The café's wall behind the page and its floor in front of it, along the foot of
 * the whole window. Pages end at the floor: what is further down waits behind it.
 */
export function Room() {
  return (
    <>
      <div aria-hidden="true" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 'min(56vh, 560px)', pointerEvents: 'none', background: 'linear-gradient(to bottom, transparent, var(--room) 72%)' }} />
      <div aria-hidden="true" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 'var(--floor-h)', zIndex: 2, pointerEvents: 'none' }}>
        <Floor line={2.8} style={{ height: '100%' }} />
      </div>
    </>
  );
}
