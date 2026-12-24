import type { CSSProperties } from 'react';
import { CARD, EDGE, FONT, INK } from './constants';

export const shadowCard = 'var(--lift-card)';
export const shadowRow = 'none';
export const shadowInner = 'var(--lift)';
export const shadowBtn = 'var(--lift)';

/** A colour with some of the wall showing through it. */
export const seeThrough = (color: string, alpha: number) => (alpha >= 0.99 ? color : `color-mix(in srgb, ${color} ${Math.round(alpha * 100)}%, transparent)`);

/**
 * The sticker-card shell every section sits in. `tint` is any colour.
 *
 * Alpha now comes from settings and defaults to near-solid: at the old 0.72 the
 * artwork showed through body text, which hurt legibility badly on a busy image.
 * The blur is only worth paying for when the card is actually translucent.
 */
export function cardShell(alpha: number, tint: string = CARD): CSSProperties {
  const translucent = alpha < 0.99;
  return {
    position: 'relative',
    borderRadius: 30,
    padding: '16px 15px',
    background: seeThrough(tint, alpha),
    ...(translucent ? { backdropFilter: 'blur(16px)', WebkitBackdropFilter: 'blur(16px)' } : {}),
    border: `2.5px solid ${INK}`,
    boxShadow: shadowCard,
  };
}

/** A plain panel inside a card — always solid, since it sits on the card already. */
export function panel(bg = 'var(--paper)', radius = 22): CSSProperties {
  return {
    borderRadius: radius,
    padding: 14,
    background: bg,
    border: `2px solid ${EDGE}`,
    boxShadow: shadowRow,
  };
}

/**
 * The same translucent-plus-blur treatment as cardShell, for a row or panel
 * nested inside a card — so on the two screens where the artwork shows through
 * (home and a single day), turning up transparency fades everything inside a
 * section together, instead of leaving an opaque row floating in a see-through
 * card. Everywhere else sits on a solid paper page, where this would do nothing.
 */
export function rowShell(alpha: number, tint = 'var(--paper)'): CSSProperties {
  const translucent = alpha < 0.99;
  return {
    background: seeThrough(tint, alpha),
    ...(translucent ? { backdropFilter: 'blur(10px)', WebkitBackdropFilter: 'blur(10px)' } : {}),
  };
}

export const heading: CSSProperties = {
  fontFamily: FONT.display,
  fontWeight: 700,
  fontSize: 20,
  lineHeight: 1,
  color: 'var(--title)',
};

export const hand: CSSProperties = {
  fontFamily: FONT.hand,
  fontWeight: 400,
  fontSize: 17,
  color: 'var(--muted)',
};

export function dashedFooterStyle(color = 'var(--muted)', marginTop = 0): CSSProperties {
  return {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    width: '100%',
    height: 52,
    marginTop,
    borderRadius: 18,
    border: '3px dashed color-mix(in srgb, var(--ink) 50%, transparent)',
    fontFamily: FONT.display,
    fontWeight: 700,
    fontSize: 15,
    color,
  };
}

/** Shared by the budget scope switch and the budget-settings plan-by switch. */
export function scopeBtnStyle(on: boolean): CSSProperties {
  return {
    flex: 1,
    height: 44,
    borderRadius: 15,
    border: pressEdge(on ? 'var(--budget)' : 'var(--paper)'),
    background: on ? 'var(--budget)' : 'var(--paper)',
    color: on ? 'var(--budget-on)' : 'var(--budget-ink)',
    fontFamily: FONT.display,
    fontWeight: 700,
    fontSize: 14,
    boxShadow: on ? 'var(--lift)' : 'var(--lift)',
  };
}

export function calcKeyStyle(kind: 'num' | 'op' | 'clear'): CSSProperties {
  return {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    height: 52,
    borderRadius: 15,
    border: `2px solid ${EDGE}`,
    background: kind === 'op' ? 'var(--budget-soft)' : kind === 'clear' ? 'var(--accent-soft)' : 'var(--paper)',
    color: kind === 'clear' ? 'var(--accent-ink)' : 'var(--budget-ink)',
    fontFamily: FONT.body,
    fontWeight: 800,
    fontSize: 18,
    boxShadow: shadowInner,
  };
}

export const fieldInput: CSSProperties = {
  width: '100%',
  height: 54,
  borderRadius: 18,
  border: `2px solid ${EDGE}`,
  background: 'var(--paper)',
  padding: '0 16px',
  fontFamily: FONT.body,
  fontWeight: 800,
  fontSize: 16,
  color: 'var(--text)',
  marginBottom: 15,
};

export const fieldInputCompact: CSSProperties = {
  width: '100%',
  height: 54,
  borderRadius: 18,
  border: `2px solid ${EDGE}`,
  background: 'var(--paper)',
  padding: '0 14px',
  fontFamily: FONT.body,
  fontWeight: 800,
  fontSize: 16,
  color: 'var(--text)',
};

export const fieldLabel: CSSProperties = {
  fontFamily: FONT.hand,
  fontWeight: 400,
  fontSize: 18,
  color: 'var(--muted)',
  marginBottom: 7,
};

export const cancelBtnStyle: CSSProperties = {
  width: 112,
  height: 56,
  borderRadius: 18,
  background: 'var(--sunk)',
  border: `2px solid ${EDGE}`,
  boxShadow: 'var(--lift)',
  fontFamily: FONT.display,
  fontWeight: 700,
  fontSize: 16,
  color: 'var(--muted)',
};

export function primaryBtnStyle(bg: string, color: string): CSSProperties {
  return {
    flex: 1,
    height: 56,
    borderRadius: 18,
    background: bg,
    border: `2.5px solid ${INK}`,
    boxShadow: 'var(--lift)',
    color,
    fontFamily: FONT.display,
    fontWeight: 700,
    fontSize: 17,
  };
}

/** The line round something that can be pressed: in ink when it is the strong colour, quiet otherwise. */
export const pressEdge = (bg: string) => (bg === 'var(--accent)' ? `2.5px solid ${INK}`
  : /^var\(--(mild|imp|cycle|budget)\)$/.test(bg) ? `2px solid color-mix(in srgb, ${bg} 72%, var(--ink))`
  : `2px solid ${EDGE}`);

/** Round chrome button (back, close, nav arrows, header actions). */
export function roundBtn(bg: string, color: string, size = 46): CSSProperties {
  return {
    width: size,
    height: size,
    flex: 'none',
    borderRadius: size / 2.6,
    background: bg,
    border: pressEdge(bg),
    boxShadow: shadowBtn,
    color,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  };
}

/** The tinted square that badges a section title. */
export function badge(bg: string, size = 30): CSSProperties {
  return {
    width: size,
    height: size,
    flex: 'none',
    borderRadius: 10,
    background: bg,
    border: `2px solid ${EDGE}`,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    color: INK,
  };
}

export const chipStyle = (bg: string, color: string): CSSProperties => ({
  display: 'inline-flex',
  alignItems: 'center',
  gap: 5,
  padding: '4px 9px',
  borderRadius: 14,
  background: bg,
  border: `2px solid ${EDGE}`,
  fontFamily: FONT.body,
  fontWeight: 800,
  fontSize: 11.5,
  color,
  whiteSpace: 'nowrap',
});

/**
 * A day's number, the same in every calendar: the chosen day is filled, today is
 * ringed, and today when it is the chosen one is filled with the strong colour.
 */
export function dayMark(chosen: boolean, isToday: boolean, size = 28): CSSProperties {
  return {
    boxSizing: 'border-box', minWidth: size, height: size, borderRadius: size / 2,
    display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
    background: chosen ? (isToday ? 'var(--accent)' : 'var(--ink)') : 'transparent',
    border: isToday && !chosen ? '2.5px solid var(--accent)' : '2.5px solid transparent',
    ...(chosen ? { color: 'var(--on-accent)' } : isToday ? { color: 'var(--accent-ink)' } : {}),
  };
}
