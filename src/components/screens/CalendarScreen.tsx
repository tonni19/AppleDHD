'use client';

import { useState, type ReactNode } from 'react';
import { catOf, FONT, INK } from '@/lib/constants';
import { addDays, DOW_SHORT, parseISO, prettyFull, startOfWeek } from '@/lib/date';
import { isRoutine, occurrencesInRange, openFirst } from '@/lib/logic';
import { goneBy, minuteOf } from '@/lib/plan';
import { dayWord } from '@/lib/say';
import { chipStyle, dayMark } from '@/lib/style';
import type { Task } from '@/lib/types';
import type { HomeProps } from '../home/cards';
import { Icon } from '../icons/Icon';
import { TaskRow } from '../TaskRow';
import { IconButton, Segments } from '../ui/primitives';

export type PhoneCalendar = 'month' | 'week' | 'day';

interface Props extends HomeProps {
  mode: PhoneCalendar;
  onChangeMode: (m: PhoneCalendar) => void;
  /** The month grid with the chosen day under it. */
  month: ReactNode;
}

/** The calendar as a page of its own: a month to look around in, a week to read, a day by the hour. */
export function CalendarScreen(props: Props) {
  const { mode, today } = props;
  const day = props.selected ?? today;
  const from = startOfWeek(day, props.data.settings.weekStart);
  const here = mode === 'day' ? day === today : mode === 'week' ? today >= from && today <= addDays(from, 6) : today.startsWith(`${props.view.y}-${String(props.view.m + 1).padStart(2, '0')}`);
  return (
    <>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 13 }}>
        <Segments label="calendar view" value={mode} options={[['month', 'month'], ['week', 'week'], ['day', 'day']]} onChange={props.onChangeMode} />
        <span style={{ flex: 1 }} />
        {!here && <button type="button" onClick={props.onToday} style={{ ...chipStyle('var(--accent-soft)', 'var(--accent-ink)'), height: 42, padding: '0 14px', fontSize: 13.5 }}>today</button>}
      </div>
      {mode === 'month' ? props.month : mode === 'week' ? <WeekList {...props} from={from} /> : (
        <>
          <WeekStrip {...props} from={from} day={day} />
          {props.dayPage}
        </>
      )}
    </>
  );
}

/** Seven days to tap between, each with a mark for what is on it. */
function WeekStrip({ data, today, from, day, onSelectDate }: Props & { from: string; day: string }) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(from, i));
  const byDate = occurrencesInRange(data.tasks, from, days[6]);
  return (
    <div style={{ display: 'flex', gap: 4, marginBottom: 14 }}>
      {days.map(d => {
        const on = d === day;
        const list = (byDate.get(d) ?? []).filter(t => !t.done && !isRoutine(t));
        return (
          <button
            key={d} type="button" onClick={() => onSelectDate(d)} aria-pressed={on} aria-current={d === today ? 'date' : undefined} aria-label={`${prettyFull(d)}, ${list.length} to go`}
            style={{ flex: 1, minWidth: 0, height: 68, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 3, borderRadius: 18, background: on ? 'var(--paper)' : 'transparent', border: `2.5px solid ${on ? INK : 'transparent'}`, boxShadow: on ? 'var(--lift)' : 'none', color: 'var(--title)' }}
          >
            <span style={{ fontFamily: FONT.hand, fontSize: 14.5, lineHeight: 1 }}>{DOW_SHORT[parseISO(d).getDay()]}</span>
            <span style={{ fontFamily: FONT.display, fontWeight: 700, fontSize: 16.5, lineHeight: 1, ...dayMark(on, d === today, 29) }}>{Number(d.slice(8))}</span>
            <span aria-hidden="true" style={{ display: 'flex', gap: 2, height: 6 }}>
              {list.slice(0, 3).map(t => <span key={t.id} style={{ width: 6, height: 6, borderRadius: '50%', background: catOf(t.cat).color }} />)}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** Seven columns do not fit a phone, so a week reads down the page instead. */
function WeekList({ data, today, nowMs, from, ...props }: Props & { from: string }) {
  const [early, setEarly] = useState(false);
  const all = Array.from({ length: 7 }, (_, i) => addDays(from, i));
  const byDate = occurrencesInRange(data.tasks, from, all[6]);
  // This week starts at today; the days gone by are one tap away.
  const gone = today <= all[6] ? all.filter(d => d < today) : [];
  const days = early ? all : all.filter(d => !gone.includes(d));
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {gone.length > 0 && (
        <button type="button" className="ap-quiet" onClick={() => setEarly(v => !v)} aria-expanded={early} style={{ alignSelf: 'flex-start', display: 'flex', alignItems: 'center', gap: 7, height: 42, margin: '-6px 0 -6px -8px', padding: '0 10px', borderRadius: 13, fontFamily: FONT.hand, fontSize: 16.5, color: 'var(--muted)' }}>
          <Icon name={early ? 'chevronDown' : 'chevronUp'} size={14} strokeWidth={3} />{early ? 'hide the days gone by' : 'earlier this week'}
        </button>
      )}
      {days.map(d => {
        const past = d < today;
        const every = byDate.get(d) ?? [];
        const over = (t: Task) => t.done || goneBy(t, d, today, minuteOf(nowMs));
        // By the clock, with what is behind you at the end.
        const list = past ? openFirst(every) : [...every.filter(t => !over(t)), ...every.filter(over)];
        return (
          <section key={d} aria-label={prettyFull(d)} style={{ borderTop: `2.5px solid ${d === today ? 'var(--accent)' : 'color-mix(in srgb, var(--ink) 25%, transparent)'}`, paddingTop: 4 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <button type="button" data-still onClick={() => { props.onSelectDate(d); props.onChangeMode('day'); }} style={{ flex: 1, minHeight: 44, display: 'flex', alignItems: 'center', gap: 6, textAlign: 'left', fontFamily: FONT.display, fontWeight: 700, fontSize: 17, color: d === today ? 'var(--accent-ink)' : past ? 'var(--muted)' : 'var(--text)' }}>
                {dayWord(d, today)}<Icon name="chevronRight" size={14} strokeWidth={3} />
              </button>
              {!list.length && <span style={{ fontFamily: FONT.hand, fontSize: 15.5, color: 'var(--muted)' }}>{past ? 'nothing' : 'free'}</span>}
              {!past && <IconButton icon="plus" label={`add something on ${prettyFull(d)}`} onClick={() => props.onAddTask(d)} size={42} iconSize={16} bg="var(--paper)" color="var(--muted)" />}
            </div>
            {list.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 7, marginTop: 4 }}>
                {list.map(t => <TaskRow key={t.id} task={t} on={d} alpha={1} onToggle={props.onToggleTask} onEdit={id => props.onEditTask(id, d)} />)}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
