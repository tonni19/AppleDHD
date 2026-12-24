'use client';

import { useMemo, useState, type DragEvent } from 'react';
import { catOf, DONE, FONT, INK, TONE } from '@/lib/constants';
import { addDays, DOW_LONG, hhmm, MONTHS, parseISO, pretty, prettyFull, startOfWeek, weekdayLabels } from '@/lib/date';
import { DRAG_TYPE, dragProps } from '@/lib/drag';
import { isDaily, monthGrid, occurrencesInRange, openFirst, type CycleMark } from '@/lib/logic';
import { cardShell, chipStyle, hexRgb } from '@/lib/style';
import type { Task, WeekStart } from '@/lib/types';
import { Icon } from '../icons/Icon';
import { SectionIcon } from '../icons/SectionIcon';
import { IconButton } from '../ui/primitives';
import { Legend } from './CalendarCard';

export type CalendarMode = 'month' | 'week';

interface Props {
  mode: CalendarMode;
  view: { y: number; m: number };
  tasks: Task[];
  cycleMap: Record<string, CycleMark>;
  /** The day shown beside the calendar. There always is one here. */
  selected: string;
  today: string;
  weekStart: WeekStart;
  alpha: number;
  /** How many tasks a month cell names before it counts the rest. */
  rows: number;
  onChangeMode: (m: CalendarMode) => void;
  onSelectDate: (date: string) => void;
  onChangeView: (v: { y: number; m: number }) => void;
  onToday: () => void;
  onToggleTask: (id: string, date: string) => void;
  onEditTask: (id: string, date: string) => void;
  onAddTask: (date: string) => void;
  onMoveTask: (id: string, from: string, to: string) => void;
}

/**
 * The calendar where there is room for it: tasks by name instead of by dot, a
 * month or a week at a time, and any of them can be dragged to another day.
 */
export function CalendarBoard(props: Props) {
  const { mode, view, selected, today, weekStart, alpha } = props;
  const weekFrom = startOfWeek(selected, weekStart);
  const weekTo = addDays(weekFrom, 6);

  const step = (dir: 1 | -1) => {
    if (mode === 'week') {
      props.onSelectDate(addDays(selected, 7 * dir));
      return;
    }
    const d = new Date(view.y, view.m + dir, 1);
    props.onChangeView({ y: d.getFullYear(), m: d.getMonth() });
  };

  const sameMonth = weekFrom.slice(0, 7) === weekTo.slice(0, 7);
  const title = mode === 'month' ? `${MONTHS[view.m]} ${view.y}`
    : sameMonth ? `${parseISO(weekFrom).getDate()} – ${parseISO(weekTo).getDate()} ${MONTHS[parseISO(weekTo).getMonth()]}`
    : `${pretty(weekFrom)} – ${pretty(weekTo)}`;
  const atToday = selected === today && (mode === 'week' || today.startsWith(`${view.y}-${String(view.m + 1).padStart(2, '0')}`));

  return (
    <section data-tour="calendar" aria-label="calendar" style={{ ...cardShell(alpha, hexRgb(TONE.brand.bg)), padding: '15px 17px 16px' }}>
      <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
        <SectionIcon slot="calendar" size={38} style={{ filter: 'drop-shadow(1px 2px 0 rgba(80,26,18,.3))' }} />
        <h2 aria-live="polite" style={{ flex: 1, minWidth: 0, margin: 0, fontFamily: FONT.display, fontWeight: 700, fontSize: 24, lineHeight: 1.1, color: '#5a2f28', whiteSpace: 'nowrap' }}>{title}</h2>
        {!atToday && (
          <button type="button" onClick={props.onToday} style={{ ...chipStyle('#ffd2cb', '#8f2c20'), height: 40, padding: '0 14px', fontSize: 14 }}>today</button>
        )}
        <div role="group" aria-label="calendar view" style={{ display: 'flex', borderRadius: 15, border: `3px solid ${INK}`, overflow: 'hidden', background: '#fffdfa' }}>
          {(['month', 'week'] as const).map(m => (
            <button
              key={m}
              type="button"
              data-still
              onClick={() => props.onChangeMode(m)}
              aria-pressed={mode === m}
              style={{ height: 38, padding: '0 13px', background: mode === m ? '#ffc9bf' : 'transparent', fontFamily: FONT.display, fontWeight: 600, fontSize: 14, color: mode === m ? '#8f2c20' : '#7d4a41' }}
            >
              {m}
            </button>
          ))}
        </div>
        <IconButton icon="chevronLeft" label={`previous ${mode}`} onClick={() => step(-1)} bg="#fffdfa" color="#8a3f31" size={40} iconSize={17} />
        <IconButton icon="chevronRight" label={`next ${mode}`} onClick={() => step(1)} bg="#fffdfa" color="#8a3f31" size={40} iconSize={17} />
      </div>

      {mode === 'month' ? <Month {...props} /> : <Week {...props} from={weekFrom} />}

      <Legend showCycle={Object.keys(props.cycleMap).length > 0} />
    </section>
  );
}

// ---------------------------------------------------------------- dragging

/** Makes a day accept a dropped task. */
function useDrop(onMoveTask: Props['onMoveTask']) {
  const [over, setOver] = useState<string | null>(null);
  const target = (date: string) => ({
    onDragOver: (e: DragEvent) => {
      if (!e.dataTransfer.types.includes(DRAG_TYPE)) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      if (over !== date) setOver(date);
    },
    onDragLeave: (e: DragEvent) => {
      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(o => (o === date ? null : o));
    },
    onDrop: (e: DragEvent) => {
      e.preventDefault();
      setOver(null);
      const [id, from] = e.dataTransfer.getData(DRAG_TYPE).split('|');
      if (id && from && from !== date) onMoveTask(id, from, date);
    },
  });
  return { over, target };
}

const countWords = (n: number) => (n ? `, ${n} ${n === 1 ? 'thing' : 'things'}` : ', nothing planned');

// ---------------------------------------------------------------- month

function Month({ view, tasks, cycleMap, selected, today, weekStart, rows, onSelectDate, onEditTask, onAddTask, onMoveTask }: Props) {
  const cells = useMemo(() => {
    // Six rows cover every month, but a last row that is all next month says nothing.
    const all = monthGrid(view.y, view.m, weekStart);
    let end = all.length;
    while (end > 7 && !all.slice(end - 7, end).some(c => c.inMonth)) end -= 7;
    return all.slice(0, end);
  }, [view.y, view.m, weekStart]);
  const byDate = useMemo(() => occurrencesInRange(tasks, cells[0].key, cells[cells.length - 1].key), [tasks, cells]);
  const { over, target } = useDrop(onMoveTask);

  return (
    <>
      <div aria-hidden="true" style={{ display: 'grid', gridTemplateColumns: 'repeat(7,minmax(0,1fr))', gap: 5, marginBottom: 5 }}>
        {weekdayLabels(weekStart).map(d => (
          <div key={d} style={{ textAlign: 'center', fontFamily: FONT.hand, fontSize: 16, color: '#7d5347' }}>{d}</div>
        ))}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7,minmax(0,1fr))', gap: 5 }}>
        {cells.map(cell => {
          // What happens once is what a month is read for. Daily habits are a dot by the
          // number: written out they filled every cell with the same words.
          const every = byDate.get(cell.key) ?? [];
          const list = openFirst(every.filter(t => !isDaily(t)));
          const habits = every.filter(isDaily);
          const mark = cycleMap[cell.key];
          const isSel = cell.key === selected;
          const isToday = cell.key === today;
          // One line is given up to the count only when something is actually left out.
          const shown = list.length > rows ? list.slice(0, rows - 1) : list;
          return (
            <div
              key={cell.key}
              {...target(cell.key)}
              className="ap-day"
              style={{
                position: 'relative', boxSizing: 'border-box', minWidth: 0, height: 34 + rows * 21, padding: '5px 5px 0', borderRadius: 14,
                background: over === cell.key ? '#ffe9a8' : mark === 'logged' ? '#ffe1ea' : cell.inMonth ? '#fffaf5' : 'rgba(255,250,245,.42)',
                border: isSel || over === cell.key ? `3px solid ${INK}` : `2px ${mark === 'predicted' ? 'dashed #e58aa7' : `solid rgba(107,50,38,${cell.inMonth ? 0.28 : 0.13})`}`,
                margin: isSel || over === cell.key ? 0 : 1,
                boxShadow: isSel ? '3px 3px 0 rgba(80,26,18,.4)' : 'none',
              }}
            >
              <button
                type="button"
                data-still
                onClick={() => onSelectDate(cell.key)}
                onDoubleClick={() => onAddTask(cell.key)}
                aria-label={`${prettyFull(cell.key)}${countWords(every.length)}${mark ? `, cycle day${mark === 'predicted' ? ' expected' : ''}` : ''}`}
                aria-current={isToday ? 'date' : undefined}
                aria-pressed={isSel}
                style={{ position: 'absolute', inset: 0, borderRadius: 11 }}
              />
              <div style={{ position: 'relative', pointerEvents: 'none', display: 'flex', alignItems: 'center', height: 22, marginBottom: 2 }}>
                <span style={isToday ? {
                  minWidth: 24, height: 24, borderRadius: 12, background: '#c93d2b', color: '#fff6f0', display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontFamily: FONT.body, fontWeight: 800, fontSize: 13.5,
                } : { paddingLeft: 4, fontFamily: FONT.body, fontWeight: 800, fontSize: 14, color: cell.inMonth ? '#5a3229' : '#7d5347' }}>{cell.day}</span>
                <span aria-hidden="true" style={{ display: 'flex', gap: 3, marginLeft: 6 }}>
                  {habits.slice(0, 4).map(t => <span key={t.id} style={{ width: 6, height: 6, borderRadius: '50%', background: t.done ? '#cdb3a8' : catOf(t.cat).color, opacity: cell.inMonth ? 1 : 0.5 }} />)}
                </span>
                {mark && <span aria-hidden="true" style={{ marginLeft: 'auto', width: 9, height: 9, borderRadius: '50%', background: mark === 'logged' ? '#ef7a9b' : 'transparent', border: `2px solid ${mark === 'logged' ? INK : '#d9648a'}` }} />}
              </div>
              {shown.map(t => <TaskLine key={t.id} task={t} onOpen={() => onEditTask(t.id, cell.key)} />)}
              {list.length > shown.length && (
                <div style={{ position: 'relative', pointerEvents: 'none', paddingLeft: 5, fontFamily: FONT.body, fontWeight: 800, fontSize: 11.5, lineHeight: '19px', color: '#7d5347' }}>
                  {list.length - shown.length} more
                </div>
              )}
            </div>
          );
        })}
      </div>
    </>
  );
}

/** One task on a month cell. The day page lists the same ones, so these stay out of the tab order. */
function TaskLine({ task, onOpen }: { task: Task; onOpen: () => void }) {
  const c = catOf(task.cat);
  return (
    <button
      type="button"
      tabIndex={-1}
      data-still
      {...dragProps(task)}
      onClick={onOpen}
      title={`${task.title}${task.time ? ` · ${hhmm(task.time)}` : ''}`}
      style={{
        position: 'relative', display: 'flex', alignItems: 'center', gap: 4, width: '100%', height: 19, marginBottom: 2, padding: '0 5px', borderRadius: 6,
        background: task.done ? 'transparent' : c.soft, textAlign: 'left',
      }}
    >
      <span aria-hidden="true" style={{ width: 6, height: 6, flex: 'none', borderRadius: '50%', background: task.done ? '#b89a8e' : c.color }} />
      <span style={{ minWidth: 0, overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis', fontFamily: FONT.body, fontWeight: 700, fontSize: 12, lineHeight: '19px', color: task.done ? DONE.ink : c.ink, textDecoration: task.done ? 'line-through' : 'none' }}>
        {task.title}
      </span>
    </button>
  );
}

// ---------------------------------------------------------------- week

function Week({ from, tasks, cycleMap, selected, today, onSelectDate, onToggleTask, onEditTask, onAddTask, onMoveTask }: Props & { from: string }) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(from, i));
  const byDate = occurrencesInRange(tasks, days[0], days[6]);
  const { over, target } = useDrop(onMoveTask);

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7,minmax(0,1fr))', gap: 6 }}>
      {days.map(date => {
        const list = openFirst(byDate.get(date) ?? []);
        const mark = cycleMap[date];
        const isSel = date === selected;
        const isToday = date === today;
        return (
          <div
            key={date}
            {...target(date)}
            className="ap-day"
            style={{
              position: 'relative', boxSizing: 'border-box', minWidth: 0, minHeight: 440, padding: '9px 4px 52px', borderRadius: 18,
              background: over === date ? '#ffe9a8' : mark === 'logged' ? '#ffe1ea' : '#fffaf5',
              border: isSel || over === date ? `3px solid ${INK}` : `2px ${mark === 'predicted' ? 'dashed #e58aa7' : 'solid rgba(107,50,38,.28)'}`,
              margin: isSel || over === date ? 0 : 1,
              boxShadow: isSel ? '3px 4px 0 rgba(80,26,18,.4)' : 'none',
            }}
          >
            <button
              type="button"
              data-still
              onClick={() => onSelectDate(date)}
              aria-label={`${prettyFull(date)}${countWords(list.length)}`}
              aria-current={isToday ? 'date' : undefined}
              aria-pressed={isSel}
              style={{ position: 'absolute', inset: 0, borderRadius: 15 }}
            />
            <div style={{ position: 'relative', pointerEvents: 'none', textAlign: 'center', marginBottom: 9 }}>
              <div style={{ fontFamily: FONT.hand, fontSize: 16, lineHeight: 1.1, color: '#7d5347' }}>{DOW_LONG[parseISO(date).getDay()].slice(0, 3)}</div>
              <div style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', minWidth: 36, height: 36, borderRadius: 18, background: isToday ? '#c93d2b' : 'transparent', color: isToday ? '#fff6f0' : '#5a2f28', fontFamily: FONT.display, fontWeight: 700, fontSize: 21 }}>
                {parseISO(date).getDate()}
              </div>
            </div>
            <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', gap: 6 }}>
              {list.map(t => {
                const c = catOf(t.cat);
                return (
                  <div
                    key={t.id}
                    {...dragProps(t)}
                    style={{ borderRadius: 13, background: t.done ? DONE.bg : c.soft, border: `2.5px solid ${INK}`, cursor: 'grab' }}
                  >
                    <button type="button" data-still onClick={() => onEditTask(t.id, date)} aria-label={`edit ${t.title}`} style={{ display: 'block', width: '100%', minHeight: 42, padding: '7px 8px 3px', textAlign: 'left' }}>
                      <span style={{ display: '-webkit-box', WebkitBoxOrient: 'vertical', WebkitLineClamp: 3, overflow: 'hidden', overflowWrap: 'anywhere', fontFamily: FONT.body, fontWeight: 800, fontSize: 13, lineHeight: 1.25, color: t.done ? DONE.ink : '#4a251f', textDecoration: t.done ? 'line-through' : 'none' }}>{t.title}</span>
                    </button>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 2, padding: '1px 5px 6px 8px' }}>
                      <span style={{ fontFamily: FONT.body, fontWeight: 700, fontSize: 11.5, letterSpacing: -0.2, color: t.done ? DONE.ink : c.ink, whiteSpace: 'nowrap' }}>{t.time ? hhmm(t.time).replace(':00', '').replace(' ', '').toLowerCase() : 'all day'}</span>
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={t.done}
                        aria-label={`mark ${t.title} as ${t.done ? 'not done' : 'done'}`}
                        className="ap-hit"
                        onClick={() => onToggleTask(t.id, date)}
                        style={{ position: 'relative', width: 23, height: 23, flex: 'none', marginLeft: 'auto', borderRadius: '50%', border: `2.5px solid ${INK}`, background: t.done ? c.color : '#fffdfa', color: '#fff6f0', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                      >
                        {t.done && <Icon name="check" size={11} strokeWidth={3.6} />}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
            <button
              type="button"
              className="ap-day-add"
              onClick={() => onAddTask(date)}
              aria-label={`add to ${prettyFull(date)}`}
              title="add to this day"
              style={{ position: 'absolute', left: 7, right: 7, bottom: 7, height: 38, borderRadius: 12, border: '2.5px dashed rgba(107,50,38,.4)', color: '#7d4a41', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
            >
              <Icon name="plus" size={15} strokeWidth={3} />
            </button>
          </div>
        );
      })}
    </div>
  );
}
