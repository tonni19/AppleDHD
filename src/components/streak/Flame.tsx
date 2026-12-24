import { Sticker, type StickerName } from '../icons/Stickers';

export type FlameState = 'lit' | 'risk' | 'out';

/**
 * The streak flame: the apple's rind and flesh in the shape of a fire, awake or
 * asleep. Three states that read without words: lit (today counted), risk (a
 * streak is running and today has nothing yet), out (no streak).
 */
const FACE: Record<FlameState, StickerName> = { lit: 'flame', risk: 'flameLow', out: 'flameOut' };

interface Props {
  size: number;
  state?: FlameState;
  /**
   * Plays the ignite once: a gentle swell and a sway that settles to rest. Never
   * a loop: a permanently moving element in view keeps pulling attention, which
   * is the opposite of what an app for focusing should do.
   */
  animated?: boolean;
}

export function Flame({ size, state = 'lit', animated = false }: Props) {
  return <Sticker name={FACE[state]} size={size} style={{ transformOrigin: '50% 92%', ...(animated ? { animation: 'apIgnite 1.9s cubic-bezier(.37,0,.63,1) both' } : {}) }} />;
}

export function flameStateOf(current: number, activeToday: boolean): FlameState {
  if (activeToday) return 'lit';
  return current > 0 ? 'risk' : 'out';
}
