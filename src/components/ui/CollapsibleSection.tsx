'use client';

import type { ReactNode } from 'react';
import { EDGE, FONT, TONE, type ToneKey } from '@/lib/constants';
import { cardShell } from '@/lib/style';
import { Icon } from '../icons/Icon';
import { SectionIcon, type ArtSlot } from '../icons/SectionIcon';

interface Props {
  slot: ArtSlot;
  tone: ToneKey;
  title: string;
  /** One-line status, always visible — the point of the collapsed state. */
  summary?: string;
  open: boolean;
  /** Always open, with no control to fold it: for layouts where every card has its own place. */
  fixed?: boolean;
  onToggle: () => void;
  /** Adds an arrow into the section's own full screen. */
  onOpen?: () => void;
  openLabel?: string;
  /** Controls that belong in the heading while the section is open. */
  actions?: ReactNode;
  alpha: number;
  tint?: string;
  /** Marks the section for the first-run tour. */
  tourId?: string;
  children: ReactNode;
}

/**
 * A Home section that folds shut.
 *
 * Home shows everything the user has enabled, but only the sections they leave
 * open take up room — so the page stays short without hiding anything, and the
 * collapsed header still reports the one number that matters.
 */
export function CollapsibleSection({ slot, tone, title, summary, open, fixed, onToggle, onOpen, openLabel, actions, alpha, tint, tourId, children }: Props) {
  const t = TONE[tone];
  const label = (
    <>
      <SectionIcon slot={slot} size={32} strokeWidth={2.6} style={{ flex: 'none', filter: 'drop-shadow(1px 2px 0 var(--shade))' }} />
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: 'block', fontFamily: FONT.display, fontWeight: 700, fontSize: 18, lineHeight: 1.2, color: 'var(--title)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{title}</span>
        {summary && (
          <span style={{ display: 'block', fontFamily: FONT.hand, fontWeight: 400, fontSize: 15, lineHeight: 1.25, color: 'var(--muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {summary}
          </span>
        )}
      </span>
    </>
  );

  return (
    <section data-tour={tourId} style={{ ...cardShell(alpha, tint), padding: open ? '14px 14px 15px' : '12px 14px', marginBottom: 14 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        {fixed
          ? <h2 style={{ ...bar, margin: 0 }}>{label}</h2>
          : (
            <button type="button" data-still onClick={onToggle} aria-expanded={open} style={bar}>
              {label}
              <span aria-hidden="true" style={{ color: 'var(--muted)', flex: 'none' }}>
                <Icon name={open ? 'chevronUp' : 'chevronDown'} size={17} strokeWidth={2.8} />
              </span>
            </button>
          )}

        {open && actions}

        {onOpen && open && (
          // Just the arrow. The word "open" beside a chevron said the same thing
          // twice; the accessible name still carries it for screen readers.
          <button
            type="button"
            onClick={onOpen}
            className="ap-hit"
            aria-label={openLabel ?? `open ${title}`}
            title={openLabel ?? `open ${title}`}
            style={{
              position: 'relative', flex: 'none', width: 36, height: 36, borderRadius: 12,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              background: t.bg, border: `2px solid ${EDGE}`, color: t.ink,
            }}
          >
            <Icon name="chevronRight" size={15} strokeWidth={3} />
          </button>
        )}
      </div>

      {open && <div style={{ marginTop: 13 }}>{children}</div>}
    </section>
  );
}

const bar = { flex: 1, minWidth: 0, minHeight: 42, display: 'flex', alignItems: 'center', gap: 10, textAlign: 'left' } as const;
