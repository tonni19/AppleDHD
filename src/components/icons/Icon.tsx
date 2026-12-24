import { DRAWN } from './drawn';

/**
 * The small one-colour signs: arrows, ticks, bins.
 *
 * Painted with the same brush as the stickers (tools/stickers/icons.py), so the line
 * swells, leans and lets go like the hand-drawn set instead of being ruled. Each is
 * one outline in the colour of the text around it, with a wash of that colour inside
 * the ones that have an inside.
 */
export type IconName = keyof typeof DRAWN;

interface Props {
  name: IconName;
  size?: number;
  /** Line colour. Defaults to the inherited text colour. */
  color?: string;
  /** The colour inside, on the icons that have an inside. */
  accent?: string;
  /** Weight, on a 24 grid. The brush is 2.5; more makes it bolder for small sizes. */
  strokeWidth?: number;
  style?: React.CSSProperties;
}

const BRUSH = 2.5;

export function Icon({ name, size = 20, color, accent, strokeWidth = BRUSH, style }: Props) {
  const [line, tone]: readonly [string, string?] = DRAWN[name];
  const ink = color ?? 'currentColor';
  const extra = Math.max(0, strokeWidth - BRUSH) * 10;
  return (
    <svg width={size} height={size} viewBox="0 0 240 240" aria-hidden="true" focusable="false" style={{ display: 'block', flex: 'none', overflow: 'visible', ...style }}>
      {tone && <path d={tone} fill={accent ?? ink} opacity={accent ? undefined : 0.16} />}
      <path d={line} fill={ink} stroke={extra ? ink : undefined} strokeWidth={extra || undefined} strokeLinejoin="round" />
    </svg>
  );
}
