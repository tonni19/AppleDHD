'use client';

import { FONT, INK, TONE, type ToneKey } from '@/lib/constants';
import { Icon } from '../icons/Icon';
import { SectionIcon, type ArtSlot } from '../icons/SectionIcon';

export interface MoreItem {
  key: string;
  slot: ArtSlot;
  title: string;
  says: string;
  tone: ToneKey;
  onOpen: () => void;
}

/** Everything without a place in the bar, each saying how it stands so it need not be opened to find out. */
export function MoreScreen({ items }: { items: MoreItem[] }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
      {items.map(i => (
        <button
          key={i.key} type="button" onClick={i.onOpen}
          style={{ display: 'flex', alignItems: 'center', gap: 13, width: '100%', minHeight: 72, padding: '10px 14px', borderRadius: 22, background: TONE[i.tone].bg, border: `3px solid ${INK}`, boxShadow: '3px 4px 0 rgba(80,26,18,.35)', textAlign: 'left' }}
        >
          <SectionIcon slot={i.slot} size={42} strokeWidth={2.6} style={{ filter: 'drop-shadow(1px 2px 0 rgba(80,26,18,.3))' }} />
          <span style={{ flex: 1, minWidth: 0 }}>
            <span style={{ display: 'block', fontFamily: FONT.display, fontWeight: 700, fontSize: 18.5, lineHeight: 1.2, color: '#4a251f' }}>{i.title}</span>
            <span style={{ display: 'block', fontFamily: FONT.hand, fontSize: 16, lineHeight: 1.25, color: '#6b3a2e', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{i.says}</span>
          </span>
          <span aria-hidden="true" style={{ color: '#8a5f50' }}><Icon name="chevronRight" size={17} strokeWidth={2.8} /></span>
        </button>
      ))}
    </div>
  );
}

