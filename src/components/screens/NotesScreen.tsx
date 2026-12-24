'use client';

import { progressOf } from '@/lib/checklist';
import { EDGE, FONT, INK, STICKY_TINT } from '@/lib/constants';
import { relativeDay } from '@/lib/date';
import { chipStyle, dashedFooterStyle } from '@/lib/style';
import type { ListNote } from '@/lib/types';
import { iso } from '@/lib/date';
import { Icon } from '../icons/Icon';
import { SectionIcon } from '../icons/SectionIcon';
import { DeleteButton, EmptyState } from '../ui/primitives';

interface Props {
  lists: ListNote[];
  pinnedNote: string | null;
  today: string;
  /** The note open beside the list, on layouts that show both. */
  current?: string | null;
  onOpen: (id: string) => void;
  onNew: () => void;
  onDelete: (id: string) => void;
}

export function NotesScreen({ lists, pinnedNote, today, current, onOpen, onNew, onDelete }: Props) {
  const sorted = lists.slice().sort((a, b) => b.updatedAt - a.updatedAt);

  return (
    <>
      {sorted.length === 0 ? (
        <EmptyState
          icon={<SectionIcon slot="notes" size={44} />}
          title="no notes yet"
          hint="lists, rent, resolutions, anything you want to keep in one place."
        />
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 300px), 1fr))', gap: 10 }}>
          {sorted.map(l => {
            const lines = String(l.text || '').split('\n').filter(t => t.trim());
            const progress = progressOf(l.text, l.checked);
            // A board counts stickies, a checklist counts ticks, and anything
            // else falls back to its first line.
            const preview = l.kind === 'board'
              ? (l.stickies.length ? `${l.stickies.length} ${l.stickies.length === 1 ? 'sticky' : 'stickies'}` : 'empty board')
              : progress.total > 0
                ? `${progress.done} of ${progress.total} ticked`
                : lines.length
                  ? `${lines.length} ${lines.length === 1 ? 'line' : 'lines'} · ${lines[0].slice(0, 26)}`
                  : 'empty page';
            return (
              <div
                key={l.id}
                style={{
                  display: 'flex', alignItems: 'center', gap: 11, padding: '12px 13px',
                  borderRadius: 20, background: current === l.id ? 'var(--imp-soft)' : 'var(--paper)', border: `2px solid ${EDGE}`, minWidth: 0,
                  boxShadow: current === l.id ? 'var(--lift)' : 'var(--lift)',
                }}
              >
                <span aria-hidden="true" style={{ width: 16, height: 16, flex: 'none', borderRadius: '50%', background: STICKY_TINT[l.color % STICKY_TINT.length], boxShadow: `0 0 0 2.5px ${INK}` }} />
                <button type="button" onClick={() => onOpen(l.id)} style={{ flex: 1, minWidth: 0, minHeight: 42, textAlign: 'left' }} aria-label={`open ${l.title}`} aria-current={current === l.id || undefined}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span style={{ flex: 1, minWidth: 0, fontFamily: FONT.display, fontWeight: 700, fontSize: 16, lineHeight: 1.25, color: 'var(--title)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{l.title}</span>
                    {pinnedNote === l.id && <span aria-label="pinned to home" style={{ flex: 'none', color: 'var(--muted)' }}><Icon name="pin" size={13} strokeWidth={2.8} /></span>}
                    {l.kind === 'board' && <span style={{ ...chipStyle('var(--budget-soft)', 'var(--budget-ink)'), flex: 'none', fontSize: 10.5, padding: '2px 7px' }}>board</span>}
                  </span>
                  <span style={{ display: 'block', fontFamily: FONT.hand, fontWeight: 400, fontSize: 14.5, lineHeight: 1.3, color: 'var(--muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {preview} · {relativeDay(iso(new Date(l.updatedAt)), today)}
                  </span>
                </button>
                <DeleteButton label={`delete ${l.title}`} onClick={() => onDelete(l.id)} />
              </div>
            );
          })}
        </div>
      )}

      <button type="button" onClick={onNew} style={dashedFooterStyle('var(--imp-ink)', sorted.length ? 14 : 18)}>
        <Icon name="plus" size={17} strokeWidth={3} />new note
      </button>
    </>
  );
}
