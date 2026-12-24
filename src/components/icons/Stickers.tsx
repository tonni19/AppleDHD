import type { CSSProperties } from 'react';

/*
 * Pictures the hand-drawn set does not have, painted to sit beside it: the same
 * black brush line that thickens and thins, the same loose white edge, the apple's
 * rind, flesh and seed eyes. They are not part of the original set. The brush that
 * painted them is in tools/stickers.
 */
export type StickerName =
  | 'flame' | 'flame-low' | 'flame-out' | 'moon' | 'apples' | 'bell'
  | 'taka' | 'rupee' | 'dollar' | 'euro' | 'pound' | 'yen' | 'naira' | 'rs';

/**
 * One drawing at any size. The browser picks a copy close to the size it is shown
 * at: shrinking the full picture to 30 pixels on the fly leaves the line jagged.
 */
export function Drawing({ src, size, style }: { src: string; size: number; style?: CSSProperties }) {
  const name = src.slice(src.lastIndexOf('/') + 1, -4);
  return (
    // eslint-disable-next-line @next/next/no-img-element -- static export has no image optimizer; these are small local images
    <img
      src={src}
      srcSet={`/small/${name}-64.webp 64w, /small/${name}-128.webp 128w, ${src} 384w`}
      sizes={`${size}px`}
      alt=""
      aria-hidden="true"
      draggable={false}
      width={size}
      height={size}
      style={{ display: 'block', flex: 'none', width: size, height: size, objectFit: 'contain', ...style }}
    />
  );
}

export function Sticker({ name, size, style }: { name: StickerName; size: number; style?: CSSProperties }) {
  return <Drawing src={`/stickers/${name}.png`} size={size} style={style} />;
}
