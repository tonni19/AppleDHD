'use client';

import type { ReactNode } from 'react';
import { useLayout } from '@/hooks/useLayout';
import { EDGE, FONT, INK, TONE, type ToneKey } from '@/lib/constants';
import { roundBtn } from '@/lib/style';
import { Icon } from '../icons/Icon';

interface HeaderProps {
  title: string;
  subtitle?: string;
  tone?: ToneKey;
  onBack?: () => void;
  /** Rendered at the trailing edge — usually one or two round buttons. */
  actions?: ReactNode;
  /** Leading badge, typically a SectionIcon. */
  badge?: ReactNode;
}

/**
 * The bar at the top of every screen, in its section's own tint. Back is always
 * there when there is somewhere to go back to.
 *
 * On a phone it is a card dropping down from the notch: square against the top,
 * rounded where it meets the page. Beside a sidebar the whole page is a card, so
 * the bar is simply its top edge.
 */
export function ScreenHeader({ title, subtitle, tone = 'neutral', onBack, actions, badge }: HeaderProps) {
  const { side, mode } = useLayout();
  const t = TONE[tone];
  return (
    <header
      style={{
        position: 'relative',
        flex: 'none',
        zIndex: 20,
        display: 'flex',
        alignItems: 'center',
        gap: 10,
        background: t.bg,
        borderBottom: `2.5px solid ${INK}`,
        ...(side ? { padding: mode === 'landscape' ? '7px 14px' : '12px 20px' } : {
          padding: 'calc(var(--sa-top) + 10px) calc(var(--sa-right) + 14px) 14px calc(var(--sa-left) + 14px)',
          borderLeft: `2.5px solid ${INK}`,
          borderRight: `2.5px solid ${INK}`,
          borderBottomLeftRadius: 26,
          borderBottomRightRadius: 26,
          boxShadow: '4px 5px 0 var(--shade)',
        }),
      }}
    >
      {onBack && (
        <button type="button" onClick={onBack} aria-label="go back" style={roundBtn('var(--paper)', t.ink)}>
          <Icon name="chevronLeft" size={20} strokeWidth={2.8} />
        </button>
      )}
      {badge}
      <div style={{ flex: 1, minWidth: 0 }}>
        <h1 style={{ margin: 0, fontFamily: FONT.display, fontWeight: 700, fontSize: side ? 22 : 20, lineHeight: 1.15, color: 'var(--title)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {title}
        </h1>
        {subtitle && (
          <div style={{ fontFamily: FONT.hand, fontWeight: 400, fontSize: 15.5, lineHeight: 1.2, color: 'var(--muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {subtitle}
          </div>
        )}
      </div>
      {actions && <div style={{ display: 'flex', gap: 8, flex: 'none' }}>{actions}</div>}
    </header>
  );
}

interface ScreenProps {
  children: ReactNode;
  header?: ReactNode;
  /** Solid page background — detail screens sit on paper, not on the artwork. */
  paper?: boolean;
  /** Overrides the paper colour, so a note can wear its own tint. */
  paperColor?: string;
  /** A list down the left of the page, with the chosen item's own header and colour on the right. */
  split?: { width: number; list: ReactNode; header: ReactNode; color?: string };
  /** The widest the content gets on a large screen before it stays centred. */
  measure?: number;
}

/** Where a page sits beside the side navigation: a sheet of paper on the wall, with the wall showing round it. */
export const sheetOfPaper = {
  // With a floor in the room it stands behind it; without one it hangs clear of the edge.
  inset: 'calc(var(--sa-top) + 16px) calc(var(--sa-right) + 22px) var(--sheet-bottom) 4px',
  borderRadius: '30px 30px var(--sheet-corner) var(--sheet-corner)',
  border: `2.5px solid ${INK}`,
  boxShadow: 'var(--lift-card)',
  overflow: 'hidden',
} as const;

export function Screen({ children, header, paper = false, paperColor, measure, split }: ScreenProps) {
  const { side, mode } = useLayout();
  const framed = side && paper;

  return (
    // Screens swap instantly. Animating every navigation made ordinary tapping
    // feel heavy; the only motion left in the app is the sheet rise, where it
    // actually communicates where the panel came from.
    <main
      style={{
        position: 'absolute',
        inset: 0,
        display: 'flex',
        flexDirection: 'column',
        background: paper ? (paperColor ?? 'var(--card)') : 'transparent',
        ...(framed ? sheetOfPaper : {}),
        ...(framed && mode === 'landscape' ? { inset: '8px calc(var(--sa-right) + 12px) 8px 2px', borderRadius: 22 } : {}),
      }}
    >
      {header}
      {split && (
        <div style={{ flex: 1, minHeight: 0, display: 'flex' }}>
          <div className="ap-scroll" style={{ flex: 'none', boxSizing: 'border-box', width: split.width, overflowY: 'auto', overflowX: 'hidden', padding: '16px 14px 24px', borderRight: `2px solid ${EDGE}` }}>{split.list}</div>
          <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', background: split.color }}>
            {split.header}
            <div className="ap-scroll" style={{ flex: 1, overflowY: 'auto', overflowX: 'hidden', padding: '18px 24px 28px' }}>
              <div style={{ maxWidth: 860, margin: '0 auto' }}>{children}</div>
            </div>
          </div>
        </div>
      )}
      {!split && <div
        className="ap-scroll"
        style={{
          flex: 1,
          overflowY: 'auto',
          overflowX: 'hidden',
          padding: framed ? (mode === 'landscape' ? '14px 16px 20px' : '20px 22px 28px')
            : `${header ? '14px' : 'calc(var(--sa-top) + 14px)'} calc(var(--sa-right) + 16px) var(--content-bottom) calc(var(--sa-left) + 16px)`,
        }}
      >
        {side && measure ? <div style={{ maxWidth: measure, margin: '0 auto' }}>{children}</div> : children}
      </div>}
    </main>
  );
}
