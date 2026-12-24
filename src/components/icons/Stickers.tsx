import type { CSSProperties, ReactNode } from 'react';

/*
 * The few drawings the hand-drawn set does not have, made to sit beside it: the
 * same dark brush line, the same white sticker edge, flat colour, and the apple's
 * cream flesh and seed eyes. They keep their own colours in every look, as the
 * drawn ones do.
 */

const LINE = '#1f1613';
const CREAM = '#ffe3a1';
const SEED = '#3b2114';

export type StickerName = 'flame' | 'flameLow' | 'flameOut' | 'moon' | 'apples' | 'bell';

/** Each shape is laid down three times: the white edge, the colour, the brush line. */
function Cut({ d, fill, line = 5.5 }: { d: string; fill: string; line?: number }) {
  return <path d={d} fill={fill} stroke={LINE} strokeWidth={line} strokeLinejoin="round" strokeLinecap="round" />;
}

const Edge = ({ d }: { d: string }) => <path d={d} fill="#fff" stroke="#fff" strokeWidth={15} strokeLinejoin="round" strokeLinecap="round" />;

const seed = (x: number, y: number, tilt: number, k = 1) => (
  <path d="M0 -6.4 C3 -2.4 3.9 1 3 3.6 C2.1 6 -2.1 6 -3 3.6 C-3.9 1 -3 -2.4 0 -6.4 Z" transform={`translate(${x} ${y}) rotate(${tilt}) scale(${k})`} fill={SEED} />
);
const asleep = (x: number, y: number) => <path d={`M${x - 5} ${y} q5 4.6 10 0`} fill="none" stroke={SEED} strokeWidth={3.2} strokeLinecap="round" />;
const smile = (x: number, y: number, w = 4) => <path d={`M${x - w} ${y} q${w} ${w * 0.95} ${w * 2} 0`} fill="none" stroke={SEED} strokeWidth={2.8} strokeLinecap="round" />;

const FLAME = 'M50 95 C27 95.5 11.5 81 12.5 61 C13.2 47 21 39.5 25.5 27.5 C30 32 33 35.5 37.5 37 C35 23 41 11 56 4.5 C54.5 15.5 60.5 22.5 68.5 31 C71.5 27 72.8 23 72 17.5 C83.5 29 89.5 44.5 88 61.5 C86.2 82 72 94.6 50 95 Z';
const HEART = 'M50 87.5 C34.5 88 23.4 77.6 24 64.4 C24.5 55 31 51.4 37.4 48.4 C44.4 45 48 38.6 50.6 30.6 C54.4 39.6 60.4 44.4 67 48.2 C73.6 52 77 57.6 76.4 65.4 C75.3 79 65.6 87.2 50 87.5 Z';

const MOON = 'M61 8.5 C36.5 5.5 12 23.5 11 50.5 C10 77 31.5 93.5 53.5 92.5 C71 91.7 84.5 82 90.5 67.5 C77.5 73.5 60.5 70.5 52.5 57.5 C43 42 47.5 20.5 61 8.5 Z';
const STAR = 'M75.5 20.5 C77 27.5 79 29.6 86.5 31.2 C79 33 77 35 75.5 42.4 C74 35 72 33 64.6 31.2 C72 29.6 74 27.5 75.5 20.5 Z';

const BELL = 'M50 14.5 C67.5 13.5 77 26.5 77.6 42.5 C78.2 57 81 64 88 71.5 C91 75.5 88.5 79.5 83.5 79.8 C61 81.4 39 81.4 16.5 79.8 C11.5 79.5 9 75.5 12 71.5 C19 64 21.8 57 22.4 42.5 C23 26.5 32.5 15.5 50 14.5 Z';

const flame = (rim: string, flesh: string, face: ReactNode) => (
  <>
    <Edge d={FLAME} />
    <Cut d={FLAME} fill={rim} />
    <path d={HEART} fill={flesh} />
    {face}
  </>
);

const apple = (x: number, y: number, k: number, tilt: number, skin: string) => {
  const d = 'M0 -13 C-9 -21 -24 -15 -23 1 C-22 14 -13 23 -5 21.5 C-2 21 2 21 5 21.5 C13 23 22 14 23 1 C24 -15 9 -21 0 -13 Z';
  return { d, at: `translate(${x} ${y}) rotate(${tilt}) scale(${k})`, skin };
};

const TRIO = [apple(24, 62, 0.86, -8, '#e6553f'), apple(76, 62, 0.86, 8, '#a9c26a'), apple(50, 42, 0.96, 0, '#ffcf57')];

const DRAWN: Record<StickerName, ReactNode> = {
  // The apple's rind and flesh, on fire.
  flame: flame('#f0633a', CREAM, <>{seed(40, 65, 6)}{seed(60, 65, -6)}{smile(50, 73.5)}</>),
  // Nothing done yet today. It is only dozing; there is nothing wrong.
  flameLow: flame('#f6b184', '#fff0cc', <>{asleep(39.5, 65)}{asleep(60.5, 65)}{smile(50, 74, 3)}</>),
  flameOut: flame('#d9cfc8', '#f6f1ea', <>{asleep(39.5, 65)}{asleep(60.5, 65)}{smile(50, 74, 3)}</>),
  moon: (
    <>
      <Edge d={MOON} /><Edge d={STAR} />
      <Cut d={MOON} fill="#ffd97c" />
      <path d="M50 14.8 C32 16.4 17.4 31 17.2 50.6 C17 66 26 78.4 39 83.4 C28.4 73.6 23.6 62 24.6 48.6 C25.6 34 35 21.6 50 14.8 Z" fill="#f3b54f" />
      {asleep(35, 54)}{asleep(50.5, 68)}{smile(38.5, 69, 3)}
      <Cut d={STAR} fill="#fff3c4" line={4.2} />
    </>
  ),
  apples: (
    <>
      {TRIO.map(a => <g key={a.at} transform={a.at}><path d={a.d} fill="#fff" stroke="#fff" strokeWidth={15} strokeLinejoin="round" /><path d="M0 -12 q1 -9 6 -13" fill="none" stroke="#fff" strokeWidth={15} strokeLinecap="round" /></g>)}
      {TRIO.map(a => (
        <g key={a.at} transform={a.at}>
          <Cut d={a.d} fill={a.skin} line={5.8} />
          <path d="M0 -12 q1 -9 6 -13" fill="none" stroke={LINE} strokeWidth={5.6} strokeLinecap="round" />
          <path d="M-14 -4 q1 -6 6 -8" fill="none" stroke="#fff" strokeWidth={3.6} strokeLinecap="round" opacity={0.75} />
        </g>
      ))}
    </>
  ),
  bell: (
    <>
      <Edge d={BELL} /><circle cx="50" cy="87" r="8" fill="#fff" stroke="#fff" strokeWidth={13} /><path d="M50 14 V7.5" stroke="#fff" strokeWidth={17} strokeLinecap="round" />
      <path d="M50 14 V7.5" stroke={LINE} strokeWidth={6.5} strokeLinecap="round" />
      <Cut d="M41 81 C42 92.5 58 92.5 59 81 Z" fill="#c9772f" />
      <Cut d={BELL} fill="#ffcf57" />
      <path d="M22 66 C40 70 60 70 78 66 L85.5 75.5 C62 78 38 78 14.5 75.5 Z" fill="#f0a83c" />
      {seed(41, 46, 6, 0.95)}{seed(59, 46, -6, 0.95)}{smile(50, 53.5, 3.6)}
    </>
  ),
};

export function Sticker({ name, size, style }: { name: StickerName; size: number; style?: CSSProperties }) {
  return (
    <svg width={size} height={size} viewBox="-4 -4 108 108" aria-hidden="true" focusable="false" style={{ display: 'block', flex: 'none', overflow: 'visible', ...style }}>
      {DRAWN[name]}
    </svg>
  );
}
