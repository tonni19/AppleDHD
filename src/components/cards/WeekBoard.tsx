'use client';

import { catOf, EDGE, FONT, INK } from '@/lib/constants';
import { addDays, daysBetween, DOW_SHORT, hhmm, parseISO, prettyFull } from '@/lib/date';
import { dragProps } from '@/lib/drag';
import { occurrencesInRange } from '@/lib/logic';
import { goneBy, minuteOf } from '@/lib/plan';
import { daysOf } from '@/lib/shape';
import { dayMark } from '@/lib/style';
import type { Task } from '@/lib/types';
import { Icon } from '../icons/Icon';
import type { DropTarget } from './useDrop';

interface Props {
  /** The first of the seven days. */
  from: string;
  tasks: Task[];
  today: string;
  nowMs: number;
  selected: string;
  drop: DropTarget;
  onSelectDate: (date: string) => void;
  onToggle: (id: string, date: string) => void;
  onEditTask: (id: string, date: string) => void;
  onAddTask: (date: string) => void;
}

/** "10 AM", and "4:30 PM" when it is not on the hour. */
const clock = (t: string) => hhmm(t).replace(':00', '');

/**
 * A week to read: every day with what is on it by its full name. What has an hour
 * comes first with the hour in front, then whatever can be done at any time.
 */
export function WeekBoard(props: Props) {
  const { from, today, selected, drop } = props;
  const days = Array.from({ length: 7 }, (_, i) => addDays(from, i));
  const byDate = occurrencesInRange(props.tasks, from, days[6]);
  const now = minuteOf(props.nowMs);

  return (
    <>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
        {days.map(d => {
          const past = d < today, isToday = d === today, isSel = d === selected;
          const every = byDate.get(d) ?? [];
          const over = (t: Task) => t.done || goneBy(t, d, today, now);
          const timed = every.filter(t => t.time && !t.due).sort((a, b) => (a.time as string).localeCompare(b.time as string));
          const list = [...timed, ...every.filter(t => !timed.includes(t))].sort((a, b) => Number(over(a)) - Number(over(b)));
          const left = every.filter(t => !t.done && !t.fixed).length;
          const says = past ? (every.length ? '' : 'nothing') : left ? `${left} to do` : every.some(t => t.fixed) ? '' : 'free';
          return (
            <section
              key={d}
              aria-label={prettyFull(d)}
              {...drop.target(d)}
              style={{
                position: 'relative', boxSizing: 'border-box', minWidth: 0, borderRadius: 18,
                display: 'flex', alignItems: 'flex-start', gap: 8,
                padding: past ? '0 5px' : '4px 5px',
                background: drop.over === d ? 'var(--glow)' : isToday ? 'var(--now-soft, var(--imp-soft))' : past ? 'transparent' : 'var(--sunk)',
                border: `2.5px solid ${isSel || drop.over === d ? INK : 'transparent'}`,
              }}
            >
              <button
                type="button" data-still onClick={() => props.onSelectDate(d)} aria-pressed={isSel} aria-current={isToday ? 'date' : undefined} aria-label={`${prettyFull(d)}${says ? `, ${says}` : ''}`}
                style={{ flex: 'none', width: 104, minHeight: 42, display: 'flex', alignItems: 'center', gap: 7, padding: '0 4px', textAlign: 'left', color: past ? 'var(--muted)' : 'var(--title)' }}
              >
                <span style={{ fontFamily: FONT.display, fontWeight: 700, fontSize: 17, lineHeight: 1, ...dayMark(isToday, isToday, 30) }}>{Number(d.slice(8))}</span>
                <span style={{ minWidth: 0 }}>
                  <span style={{ display: 'block', fontFamily: FONT.display, fontWeight: 700, fontSize: 14.5, lineHeight: 1.1 }}>{isToday ? 'today' : DOW_SHORT[parseISO(d).getDay()]}</span>
                  {says && <span style={{ display: 'block', fontFamily: FONT.hand, fontSize: 14, lineHeight: 1.1, color: 'var(--muted)', whiteSpace: 'nowrap' }}>{says}</span>}
                </span>
              </button>
              <div style={{ flex: 1, minWidth: 0, display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                {list.map(t => <Item key={t.id} task={t} on={d} dim={over(t)} onToggle={props.onToggle} onOpen={props.onEditTask} />)}
              </div>
              {!past && (
                <button
                  type="button" onClick={() => props.onAddTask(d)} aria-label={`add something on ${prettyFull(d)}`} title="add something"
                  style={{ flex: 'none', width: 42, height: 42, display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: 14, color: 'var(--muted)', border: `2px dashed color-mix(in srgb, var(--ink) 26%, transparent)` }}
                >
                  <Icon name="plus" size={15} strokeWidth={3} />
                </button>
              )}
            </section>
          );
        })}
      </div>
      <p style={{ margin: '11px 4px 0', textAlign: 'center', fontFamily: FONT.hand, fontSize: 15.5, lineHeight: 1.25, color: 'var(--muted)' }}>
        press the circle when it is done, press the name to change it, or drag it to another day
      </p>
    </>
  );
}

function Item({ task: t, on, dim, onToggle, onOpen }: { task: Task; on: string; dim: boolean; onToggle: Props['onToggle']; onOpen: Props['onEditTask'] }) {
  const c = catOf(t.cat), many = daysOf(t);
  const when = many > 1 ? `day ${daysBetween(t.date, on) + 1} of ${many}` : t.time ? `${t.due ? 'due ' : ''}${clock(t.time)}` : t.due ? 'due' : '';
  return (
    <div
      {...(t.fixed ? {} : dragProps(t, on))}
      style={{
        boxSizing: 'border-box', maxWidth: '100%', minHeight: 42, display: 'flex', alignItems: 'center', gap: 2, borderRadius: 14, cursor: t.fixed ? undefined : 'grab',
        background: t.fixed || dim ? 'transparent' : 'var(--paper)', border: `2px solid ${t.fixed || dim ? 'transparent' : EDGE}`, boxShadow: t.fixed || dim ? 'none' : 'var(--lift)', opacity: dim && !t.done ? 0.72 : 1,
      }}
    >
      {t.fixed ? <span aria-hidden="true" style={{ flex: 'none', width: 24, height: 38, marginLeft: 5, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--muted)' }}><Icon name="calendar" size={15} strokeWidth={2.6} /></span> : (
        <button
          type="button" role="checkbox" aria-checked={t.done} aria-label={`mark ${t.title} as ${t.done ? 'not done' : 'done'}`} onClick={() => onToggle(t.id, t.date)}
          style={{ flex: 'none', width: 36, height: 38, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
        >
          <span style={{ width: 21, height: 21, boxSizing: 'border-box', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', border: `2.5px solid ${t.done ? 'var(--faint)' : c.color}`, background: t.done ? 'var(--faint)' : c.soft, color: 'var(--paper)' }}>{t.done && <Icon name="check" size={11} strokeWidth={4} />}</span>
        </button>
      )}
      <button
        type="button" data-still onClick={() => onOpen(t.id, t.date)} aria-label={`change ${t.title}`}
        style={{ flex: 1, minWidth: 0, minHeight: 38, padding: '4px 11px 4px 2px', textAlign: 'left', fontFamily: FONT.body, fontSize: 13.5, lineHeight: 1.25, color: dim || t.fixed ? 'var(--muted)' : 'var(--text)', overflowWrap: 'anywhere' }}
      >
        {when && <span style={{ fontWeight: 800, color: dim || t.fixed ? 'var(--muted)' : 'var(--title)', marginRight: 6 }}>{when}</span>}
        <span style={{ fontWeight: t.fixed ? 700 : 800, textDecoration: t.done ? 'line-through' : 'none' }}>{t.title}</span>
      </button>
    </div>
  );
}
