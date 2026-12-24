'use client';

import { useMemo, useState, type KeyboardEvent } from 'react';
import { catOf, EDGE, FONT } from '@/lib/constants';
import { dayHeading, relativeDay } from '@/lib/date';
import { chipStyle, shadowRow } from '@/lib/style';
import { datesOf, repeatWords } from '@/lib/say';
import { daysOf } from '@/lib/shape';
import { hrs, money, nextOccurrences } from '@/lib/logic';
import type { PersistedData } from '@/lib/types';
import { Icon } from '../icons/Icon';
import { SectionIcon, type ArtSlot } from '../icons/SectionIcon';
import { EmptyState } from '../ui/primitives';

interface Props {
  data: PersistedData;
  today: string;
  onOpenDay: (date: string) => void;
  onEditTask: (id: string, date: string) => void;
  onOpenNote: (id: string) => void;
  onGoGoals: () => void;
  onGoBudget: () => void;
}

interface Hit {
  id: string;
  slot: ArtSlot;
  kind: string;
  title: string;
  sub: string;
  tint: string;
  ink: string;
  onOpen: () => void;
}

export function SearchScreen({ data, today, onOpenDay, onEditTask, onOpenNote, onGoGoals, onGoBudget }: Props) {
  const [q, setQ] = useState('');
  const term = q.trim().toLowerCase();

  const hits = useMemo<Hit[]>(() => {
    if (term.length < 1) return [];
    const out: Hit[] = [];

    data.tasks
      .filter(t => t.title.toLowerCase().includes(term) || (t.note ?? '').toLowerCase().includes(term) || !!t.steps?.some(x => x.text.toLowerCase().includes(term)))
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 20)
      .forEach(t => {
        const c = catOf(t.cat);
        // A repeating task is found at its next turn, not at the day it began.
        const when = t.repeat ? nextOccurrences(t, Date.parse(`${today}T00:00:00`) - 1, 1, 400)[0]?.date ?? t.date : t.date;
        out.push({
          id: 'task-' + t.id,
          slot: 'today',
          kind: t.done ? 'done' : 'task',
          title: t.title,
          sub: t.someday ? 'some day' : t.repeat ? `${repeatWords(t.repeat, t.date)} · next ${relativeDay(when, today)}` : `${t.due ? 'due ' : ''}${daysOf(t) > 1 ? datesOf(t, today) : dayHeading(t.date, today)}`,
          tint: c.soft,
          ink: c.ink,
          onOpen: () => onEditTask(t.id, when),
        });
      });

    data.lists
      .filter(l => l.title.toLowerCase().includes(term) || l.text.toLowerCase().includes(term) || l.stickies.some(x => x.text.toLowerCase().includes(term)))
      .slice(0, 12)
      .forEach(l => {
        // Show the matching line, not just the note title.
        const line = [...l.text.split('\n'), ...l.stickies.map(x => x.text)].find(x => x.toLowerCase().includes(term));
        out.push({
          id: 'note-' + l.id,
          slot: 'notes',
          kind: l.kind === 'board' ? 'board' : 'note',
          title: l.title,
          sub: line ? line.trim().slice(0, 60) : 'matches the title',
          tint: 'var(--imp-soft)',
          ink: 'var(--imp-ink)',
          onOpen: () => onOpenNote(l.id),
        });
      });

    data.goals
      .filter(g => g.name.toLowerCase().includes(term))
      .slice(0, 8)
      .forEach(g => {
        out.push({
          id: 'goal-' + g.id,
          slot: 'goals',
          kind: 'goal',
          title: g.name,
          sub: `${hrs(g.perDay)} a day × ${g.targetD} days`,
          tint: 'var(--mild-soft)',
          ink: 'var(--mild-ink)',
          onOpen: onGoGoals,
        });
      });

    data.budgetNotes
      .filter(n => n.text.toLowerCase().includes(term))
      .slice(0, 8)
      .forEach(n => {
        out.push({
          id: 'bnote-' + n.id,
          slot: 'budget',
          kind: 'budget note',
          title: n.text,
          sub: n.date ? relativeDay(n.date, today) : '',
          tint: 'var(--budget-soft)',
          ink: 'var(--budget-ink)',
          onOpen: () => { if (n.date) onOpenDay(n.date); else onGoBudget(); },
        });
      });

    data.spends
      .filter(x => (x.label ?? '').toLowerCase().includes(term))
      .slice(-8)
      .reverse()
      .forEach(x => {
        out.push({
          id: 'spend-' + x.id,
          slot: 'budget',
          kind: 'spent',
          title: `${x.label} · ${money(x.amount, data.settings.currency)}`,
          sub: relativeDay(x.date, today),
          tint: 'var(--budget-soft)',
          ink: 'var(--budget-ink)',
          onOpen: () => onOpenDay(x.date),
        });
      });

    return out;
  }, [term, data, today, onEditTask, onOpenNote, onGoGoals, onGoBudget, onOpenDay]);

  /** Arrows walk the results, so finding something never needs the mouse. */
  const walk = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const stops = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('input, [data-hit]'));
    const to = stops.indexOf(document.activeElement as HTMLElement) + (e.key === 'ArrowDown' ? 1 : -1);
    e.preventDefault();
    stops[Math.max(0, Math.min(stops.length - 1, to))]?.focus();
  };

  return (
    <div data-arrows onKeyDown={walk}>
      {/* The magnifier sits inside the field, where people look for it. */}
      <div style={{ position: 'relative', marginBottom: 14 }}>
        <span aria-hidden="true" style={{ position: 'absolute', left: 16, top: '50%', transform: 'translateY(-50%)', display: 'flex', color: 'var(--muted)', pointerEvents: 'none' }}>
          <Icon name="search" size={19} strokeWidth={2.6} />
        </span>
        <input
          value={q}
          onChange={e => setQ(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') hits[0]?.onOpen(); }}
          placeholder="search tasks, notes, goals, spending"
          aria-label="search"
          autoFocus
          style={{
            width: '100%', height: 52, borderRadius: 18, border: `2px solid ${EDGE}`,
            background: 'var(--paper)', padding: '0 15px 0 44px',
            fontFamily: FONT.body, fontWeight: 800, fontSize: 16, color: 'var(--text)',
          }}
        />
      </div>

      {/* Each state fades in as it replaces the last, so typing never jumps. The
          mouse settles in once when the page opens; nothing keeps moving. */}
      {term.length === 0 && (
        <div style={{ animation: 'apFade .25s ease both' }}>
          <EmptyState
            art={
              <SectionIcon
                slot="search"
                size={92}
                style={{ animation: 'apSettle .5s cubic-bezier(.22,1,.36,1) .05s both', filter: 'drop-shadow(var(--lift))' }}
              />
            }
            title="search everything"
            hint="tasks, notes, stickies, goals and spending, all at once."
          />
        </div>
      )}

      {term.length > 0 && hits.length === 0 && (
        <div style={{ animation: 'apFade .2s ease both' }}>
          <EmptyState title="nothing found" hint={`no match for “${q.trim()}”`} />
        </div>
      )}

      {hits.length > 0 && (
        <div style={{ animation: 'apFade .2s ease both' }}>
          <div style={{ fontFamily: FONT.hand, fontWeight: 400, fontSize: 16, color: 'var(--muted)', marginBottom: 9 }}>
            {hits.length} {hits.length === 1 ? 'result' : 'results'}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
            {hits.map(h => (
              <button
                type="button"
                key={h.id}
                data-hit
                onClick={h.onOpen}
                style={{ display: 'flex', alignItems: 'center', gap: 11, width: '100%', padding: '11px 12px', borderRadius: 18, background: 'var(--paper)', border: `2px solid ${EDGE}`, boxShadow: shadowRow, textAlign: 'left' }}
              >
                <SectionIcon slot={h.slot} size={30} strokeWidth={2.6} style={{ flex: 'none', filter: 'drop-shadow(1px 1px 0 var(--shade))' }} />
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: 'block', fontFamily: FONT.body, fontWeight: 800, fontSize: 15, lineHeight: 1.25, color: 'var(--text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{h.title}</span>
                  <span style={{ display: 'block', fontFamily: FONT.hand, fontWeight: 400, fontSize: 14.5, lineHeight: 1.25, color: 'var(--muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{h.sub}</span>
                </span>
                <span style={chipStyle(h.tint, h.ink)}>{h.kind}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
