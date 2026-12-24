'use client';

import { useMemo, useState, type DragEvent } from 'react';
import { catOf, DONE, FONT, INK, TONE } from '@/lib/constants';
import { addDays, daysBetween, MONTHS, parseISO, pretty, prettyFull, startOfWeek, weekdayLabels } from '@/lib/date';
import { DRAG_TYPE, dragProps } from '@/lib/drag';
import { isRoutine, monthGrid, occurrencesInRange, openFirst, type CycleMark, type MonthCell } from '@/lib/logic';
import { whenOf } from '@/lib/say';
import { daysOf } from '@/lib/shape';
import { cardShell, chipStyle, hexRgb } from '@/lib/style';
import type { Settings, Task } from '@/lib/types';
import { SectionIcon } from '../icons/SectionIcon';
import { IconButton, Segments } from '../ui/primitives';
import { Legend } from './CalendarCard';
import { TimeGrid, type GridActions } from './TimeGrid';

export type CalendarMode = 'month' | 'week';

interface Props {
  mode: CalendarMode;
  view: { y: number; m: number };
  tasks: Task[];
  cycleMap: Record<string, CycleMark>;
  /** The day shown beside the calendar. There always is one here. */
  selected: string;
  today: string;
  nowMs: number;
  settings: Settings;
  grid: GridActions;
  /** How many tasks a month cell names before it counts the rest. */
  rows: number;
  onChangeMode: (m: CalendarMode) => void;
  onSelectDate: (date: string) => void;
  onChangeView: (v: { y: number; m: number }) => void;
  onToday: () => void;
  onEditTask: (id: string, date: string) => void;
  onAddTask: (date: string) => void;
  onMoveTask: (id: string, from: string, to: string) => void;
}

/**
 * The calendar where there is room for it: tasks by name instead of by dot, a
 * month or a week at a time, and any of them can be dragged to another day.
 */
export function CalendarBoard(props: Props) {
  const { mode, view, selected, today } = props;
  const { weekStart, cardOpacity: alpha } = props.settings;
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
        <Segments label="calendar view" value={mode} options={[['month', 'month'], ['week', 'week']]} onChange={props.onChangeMode} />
        <IconButton icon="chevronLeft" label={`previous ${mode}`} onClick={() => step(-1)} bg="#fffdfa" color="#8a3f31" size={40} iconSize={17} />
        <IconButton icon="chevronRight" label={`next ${mode}`} onClick={() => step(1)} bg="#fffdfa" color="#8a3f31" size={40} iconSize={17} />
      </div>

      {mode === 'month' ? <Month {...props} /> : (
        <TimeGrid
          {...props.grid} tasks={props.tasks} days={Array.from({ length: 7 }, (_, i) => addDays(weekFrom, i))} today={today} nowMs={props.nowMs} settings={props.settings}
          hour={46} selected={selected} onSelectDate={props.onSelectDate}
        />
      )}

      {mode === 'month' && <Legend showCycle={Object.keys(props.cycleMap).length > 0} />}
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
      const [id, from, on = from] = e.dataTransfer.getData(DRAG_TYPE).split('|');
      // Picked up by its second day, it still moves by as many days as it was carried.
      if (id && from && on !== date) onMoveTask(id, from, addDays(from, daysBetween(on, date)));
    },
  });
  return { over, target };
}

const countWords = (n: number) => (n ? `, ${n} ${n === 1 ? 'thing' : 'things'}` : ', nothing planned');

// ---------------------------------------------------------------- month

/**
 * Which line each thing that takes several days sits on, week by week, so it runs
 * straight across the days as one bar instead of being a new row in each.
 */
function barsOf(cells: MonthCell[], byDate: Map<string, Task[]>): Map<string, (Task | null)[]> {
  const out = new Map<string, (Task | null)[]>();
  for (let w = 0; w < cells.length; w += 7) {
    const lines = new Map<string, number>();
    cells.slice(w, w + 7).forEach(({ key }) => {
      const here = (byDate.get(key) ?? []).filter(t => daysOf(t) > 1);
      const keyOf = (t: Task) => `${t.id}|${t.date}`;
      const row: (Task | null)[] = [];
      here.filter(t => lines.has(keyOf(t))).forEach(t => { row[lines.get(keyOf(t)) as number] = t; });
      here.filter(t => !lines.has(keyOf(t))).forEach(t => {
        let line = 0;
        while (row[line]) line++;
        lines.set(keyOf(t), line);
        row[line] = t;
      });
      out.set(key, Array.from(row, t => t ?? null));
    });
  }
  return out;
}

function Month({ view, tasks, cycleMap, selected, today, settings: { weekStart }, rows, onSelectDate, onEditTask, onAddTask, onMoveTask }: Props) {
  const cells = useMemo(() => {
    // Six rows cover every month, but a last row that is all next month says nothing.
    const all = monthGrid(view.y, view.m, weekStart);
    let end = all.length;
    while (end > 7 && !all.slice(end - 7, end).some(c => c.inMonth)) end -= 7;
    return all.slice(0, end);
  }, [view.y, view.m, weekStart]);
  const byDate = useMemo(() => occurrencesInRange(tasks, cells[0].key, cells[cells.length - 1].key), [tasks, cells]);
  const bars = useMemo(() => barsOf(cells, byDate), [cells, byDate]);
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
          // What happens once is what a month is read for. Daily habits and weekly classes are
          // a dot by the number: written out they filled every cell with the same words.
          const every = byDate.get(cell.key) ?? [];
          const spans = (bars.get(cell.key) ?? []).slice(0, rows);
          const list = openFirst(every.filter(t => !isRoutine(t) && daysOf(t) === 1));
          const habits = every.filter(isRoutine);
          const room = rows - spans.length;
          const mark = cycleMap[cell.key];
          const isSel = cell.key === selected;
          const isToday = cell.key === today;
          // One line is given up to the count only when something is actually left out.
          const shown = list.length > room ? list.slice(0, Math.max(0, room - 1)) : list;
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
              {spans.map((t, i) => (t
                ? <Bar key={t.id} task={t} on={cell.key} starts={cell.key === t.date || cells.indexOf(cell) % 7 === 0} ends={daysBetween(t.date, cell.key) === daysOf(t) - 1 || cells.indexOf(cell) % 7 === 6} onOpen={() => onEditTask(t.id, t.date)} />
                : <div key={`gap${i}`} style={{ height: 21 }} />))}
              {shown.map(t => <TaskLine key={t.id} task={t} onOpen={() => onEditTask(t.id, t.date)} />)}
              {list.length > shown.length && room > 0 && (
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
      title={`${task.title} · ${whenOf(task)}${task.session ? ' · planned time' : ''}`}
      style={{
        position: 'relative', display: 'flex', alignItems: 'center', gap: 4, width: '100%', height: 19, marginBottom: 2, padding: '0 5px', borderRadius: 6,
        background: task.done ? 'transparent' : task.fixed ? '#f1e6dc' : c.soft, textAlign: 'left',
        ...(task.session && !task.done ? { background: 'transparent', boxShadow: `inset 0 0 0 1.5px ${c.color}` } : {}),
      }}
    >
      <span aria-hidden="true" style={{ width: 6, height: 6, flex: 'none', borderRadius: '50%', background: task.done ? '#b89a8e' : c.color }} />
      <span style={{ minWidth: 0, overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis', fontFamily: FONT.body, fontWeight: 700, fontSize: 12, lineHeight: '19px', color: task.done ? DONE.ink : c.ink, textDecoration: task.done ? 'line-through' : 'none' }}>
        {task.title}
      </span>
    </button>
  );
}

/** One day of something that takes several. The title is written once a week, where the bar begins. */
function Bar({ task, on, starts, ends, onOpen }: { task: Task; on: string; starts: boolean; ends: boolean; onOpen: () => void }) {
  const c = catOf(task.cat);
  // Reaches over the gap and the borders to meet the same bar in the next cell.
  const reach = 8;
  return (
    <button
      type="button"
      tabIndex={-1}
      data-still
      {...dragProps(task, on)}
      onClick={onOpen}
      title={`${task.title} · ${whenOf(task, on)}`}
      style={{
        position: 'relative', zIndex: 2, display: 'block', height: 19, marginBottom: 2, marginLeft: starts ? 0 : -reach, marginRight: ends ? 0 : -reach, width: `calc(100% + ${(starts ? 0 : reach) + (ends ? 0 : reach)}px)`,
        padding: '0 6px', background: task.done ? '#e6dad0' : c.solid, borderRadius: `${starts ? 7 : 0}px ${ends ? 7 : 0}px ${ends ? 7 : 0}px ${starts ? 7 : 0}px`,
        fontFamily: FONT.body, fontWeight: 800, fontSize: 12, lineHeight: '19px', color: task.done ? DONE.ink : c.onSolid, textAlign: 'left', overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis', textDecoration: task.done ? 'line-through' : 'none',
      }}
    >
      {starts ? task.title : ''}
    </button>
  );
}
