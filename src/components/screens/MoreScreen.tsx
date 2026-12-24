'use client';

import { EDGE, FONT } from '@/lib/constants';
import { Icon } from '../icons/Icon';
import { SectionIcon, type ArtSlot } from '../icons/SectionIcon';

export interface MoreItem {
  key: string;
  slot: ArtSlot;
  title: string;
  says: string;
  onOpen: () => void;
}

/** Everything without a place in the bar, each saying how it stands so it need not be opened to find out. */
export function MoreScreen({ items }: { items: MoreItem[] }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
      {items.map(i => (
        <button
          key={i.key} type="button" onClick={i.onOpen}
          style={{ display: 'flex', alignItems: 'center', gap: 13, width: '100%', minHeight: 72, padding: '10px 14px', borderRadius: 22, background: 'var(--paper)', border: `2px solid ${EDGE}`, boxShadow: 'var(--lift)', textAlign: 'left' }}
        >
          <SectionIcon slot={i.slot} size={42} strokeWidth={2.6} style={{ filter: 'drop-shadow(1px 2px 0 var(--shade))' }} />
          <span style={{ flex: 1, minWidth: 0 }}>
            <span style={{ display: 'block', fontFamily: FONT.display, fontWeight: 700, fontSize: 18.5, lineHeight: 1.2, color: 'var(--text)' }}>{i.title}</span>
            <span style={{ display: 'block', fontFamily: FONT.hand, fontSize: 16, lineHeight: 1.25, color: 'var(--muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{i.says}</span>
          </span>
          <span aria-hidden="true" style={{ color: 'var(--muted)' }}><Icon name="chevronRight" size={17} strokeWidth={2.8} /></span>
        </button>
      ))}
    </div>
  );
}

