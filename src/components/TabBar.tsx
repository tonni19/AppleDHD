'use client';

import type { ReactNode } from 'react';
import { FONT, INK } from '@/lib/constants';
import { TAB_LABEL, type TabName } from '@/lib/routes';
import { SectionIcon, type ArtSlot } from './icons/SectionIcon';

export const TAB_ART: Record<TabName, ArtSlot> = {
  home: 'today',
  calendar: 'calendar',
  more: 'more',
  goals: 'goals',
  cycle: 'cycle',
  budget: 'budget',
  notes: 'notes',
};

interface Props {
  tabs: TabName[];
  active: TabName;
  onSelect: (tab: TabName) => void;
  /** Sits at the end of the same row — the add button. */
  trailing?: ReactNode;
}

/**
 * One bar along the bottom: every section by picture and by name, then the add
 * button. It is solid and keeps the page behind it out of sight, so nothing
 * shows through between the buttons.
 */
export function TabBar({ tabs, active, onSelect, trailing }: Props) {
  return (
    <nav
      aria-label="sections"
      data-tour="tabs"
      style={{
        position: 'absolute',
        left: 'calc(var(--sa-left) + 10px)',
        right: 'calc(var(--sa-right) + 10px)',
        bottom: 'calc(var(--sa-bottom) + var(--tabbar-gap))',
        height: 'var(--tabbar-h)',
        padding: '0 3px 0 5px',
        display: 'flex',
        alignItems: 'center',
        gap: 1,
        zIndex: 25,
        borderRadius: 27,
        background: 'var(--paper)',
        border: `2.5px solid ${INK}`,
        boxShadow: 'var(--lift-card)',
      }}
    >
      {tabs.map(t => {
        const on = active === t;
        return (
          <button
            key={t}
            type="button"
            onClick={() => onSelect(t)}
            aria-current={on ? 'page' : undefined}
            aria-label={TAB_LABEL[t]}
            style={{
              flex: '1 1 0',
              minWidth: 0,
              height: 58,
              borderRadius: 19,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 2,
              background: on ? 'var(--accent-soft)' : 'transparent',
              color: on ? 'var(--accent-ink)' : 'var(--muted)',
            }}
          >
            <SectionIcon slot={TAB_ART[t]} size={t === 'calendar' ? 28 : 30} strokeWidth={2.6} />
            <span aria-hidden="true" style={{ fontFamily: FONT.display, fontWeight: on ? 700 : 600, fontSize: 12, lineHeight: 1 }}>{TAB_LABEL[t]}</span>
          </button>
        );
      })}
      {trailing}
    </nav>
  );
}
