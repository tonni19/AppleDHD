'use client';

import { useState, type ReactNode } from 'react';
import { CARD, EDGE, FONT, INK } from '@/lib/constants';
import { addDays, DOW_LONG, MONTHS, parseISO, relativeDay } from '@/lib/date';
import { isOpen, money, perDayBudget, periodEndingOn, spentOn, tasksForDate, type CycleMark } from '@/lib/logic';
import type { QuickAdd as Read } from '@/lib/quickAdd';
import { cardShell, chipStyle, rowShell, shadowRow } from '@/lib/style';
import type { PersistedData, Task } from '@/lib/types';
import { Icon } from '../icons/Icon';
import { SectionIcon } from '../icons/SectionIcon';
import { TimeGrid, type GridActions } from '../cards/TimeGrid';
import { goneBy, minuteOf } from '@/lib/plan';
import { QuickAdd } from '../QuickAdd';
import { TaskRow } from '../TaskRow';
import { DeleteButton, EmptyState, IconButton, SectionLabel, Segments } from '../ui/primitives';
import { DateField } from '../ui/pickers';

export type DayView = 'list' | 'hours';

interface Props {
  /** A card beside the calendar rather than a page of its own, so it carries its own heading. */
  embedded?: boolean;
  /** Something above already names the day and moves between days. */
  headless?: boolean;
  data: PersistedData;
  nowMs: number;
  /** The day as rows, or as hours. */
  view: DayView;
  onChangeView: (v: DayView) => void;
  grid: GridActions;
  date: string;
  today: string;
  mark: CycleMark | undefined;
  /** A task to mark and scroll to — the one a tapped reminder was for. */
  focusTaskId?: string | null;
  onToggleTask: (id: string, date: string) => void;
  onEditTask: (id: string) => void;
  onDeleteTask: (id: string, date: string) => void;
  onMoveTask: (id: string, dir: -1 | 1) => void;
  onChangeDate: (date: string) => void;
  onAddTask: () => void;
  onQuickAdd: (read: Read) => void;
  onStartPeriod: () => void;
  onEndPeriod: () => void;
  onDeleteSpend: (id: string) => void;
}

export function DayScreen(props: Props) {
  const { data, date, mark } = props;
  const all = tasksForDate(data.tasks, date);
  // By the clock, with what has no time first and in the order it was put in.
  const past = (t: Task) => t.done || goneBy(t, date, props.today, date === props.today ? minuteOf(props.nowMs) : 0);
  const open = all.filter(t => !past(t));
  const loose = open.filter(t => !t.time || t.due);
  const timed = open.filter(t => t.time && !t.due).sort((a, b) => (a.time as string).localeCompare(b.time as string));
  const finished = all.filter(past);
  const over = finished.some(t => !t.done);
  const { view } = props;
  const [sorting, setSorting] = useState(false);
  const daySpends = data.spends.filter(s => s.date === date);
  const spent = spentOn(data.spends, date);
  const perDay = perDayBudget(data.budget, date);
  const dayNotes = data.budgetNotes.filter(n => n.date === date);
  const currency = data.settings.currency;
  // This screen shows the artwork behind it, unlike the paper tab screens, so its cards follow the transparency setting too.
  const alpha = data.settings.cardOpacity;

  const future = date > props.today;
  const isStart = data.periods.some(p => p.start === date);
  const isEnd = data.periods.some(p => p.end === date);
  // Only offered where it could be true: some period has to have been running.
  const canEnd = isEnd || (!future && !!periodEndingOn(data.periods, date));
  const toGo = all.filter(isOpen).length;
  const d = parseISO(date);
  const near = relativeDay(date, props.today);
  const word = /^(today|tomorrow|yesterday)$/.test(near) ? near : DOW_LONG[d.getDay()];
  const row = (t: Task, i: number) => (
    <TaskRow
      key={t.id}
      task={t}
      on={date}
      alpha={alpha}
      focused={t.id === props.focusTaskId}
      onToggle={props.onToggleTask}
      onEdit={props.onEditTask}
      onDelete={i >= 0 && sorting && !t.done ? undefined : props.onDeleteTask}
      onMove={i >= 0 && sorting && !t.done ? props.onMoveTask : undefined}
      canMoveUp={i > 0}
      canMoveDown={i < loose.length - 1}
      draggable={props.embedded}
      compact={props.embedded}
    />
  );

  const step = (dir: 1 | -1) => (
    <IconButton icon={dir === 1 ? 'chevronRight' : 'chevronLeft'} label={dir === 1 ? 'next day' : 'previous day'} onClick={() => props.onChangeDate(addDays(date, dir))} bg="var(--soft)" color="var(--muted)" size={42} iconSize={18} />
  );

  const body = (
    <>
      {props.headless ? null : props.embedded ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
          {step(-1)}
          <div style={{ flex: 1, minWidth: 0, textAlign: 'center' }}>
            <h2 aria-live="polite" style={{ margin: 0, fontFamily: FONT.display, fontWeight: 700, fontSize: 25, lineHeight: 1.1, color: 'var(--title)' }}>{word}</h2>
            <div style={{ fontFamily: FONT.hand, fontSize: 16.5, lineHeight: 1.25, color: 'var(--muted)' }}>
              {word === DOW_LONG[d.getDay()] ? '' : `${DOW_LONG[d.getDay()]}, `}{d.getDate()} {MONTHS[d.getMonth()]}{date.slice(0, 4) === props.today.slice(0, 4) ? '' : ` ${d.getFullYear()}`}
            </div>
          </div>
          {step(1)}
        </div>
      ) : (
        // Step through days without going back to the calendar first. The date
        // field doubles as a jump to anywhere.
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
          {step(-1)}
          <div style={{ flex: 1, minWidth: 0 }}><DateField label="jump to a date" value={date} onChange={d => { if (d) props.onChangeDate(d); }} style={{ height: 42, borderRadius: 15 }} /></div>
          {step(1)}
        </div>
      )}

      {date !== props.today && !props.embedded && (
        <button
          type="button"
          onClick={() => props.onChangeDate(props.today)}
          style={{ ...chipStyle('var(--accent-soft)', 'var(--accent-ink)'), height: 42, padding: '0 14px', fontSize: 13.5, marginBottom: 14 }}
        >
          back to today
        </button>
      )}

      <QuickAdd today={props.today} onAdd={props.onQuickAdd} onOpenForm={props.onAddTask} />

      <div style={{ display: 'flex', alignItems: 'center', gap: 8, minHeight: 44, marginBottom: 9 }}>
        <h3 style={{ flex: 1, minWidth: 0, margin: 0, fontFamily: FONT.display, fontWeight: 700, fontSize: 17, color: 'var(--title)' }}>{toGo ? `${toGo} to go` : all.length ? 'all done' : 'nothing yet'}</h3>
        {view === 'list' && loose.length > 1 && (
          <button type="button" onClick={() => setSorting(v => !v)} aria-pressed={sorting} aria-label={sorting ? 'done sorting' : 'reorder'} title={sorting ? 'done sorting' : 'reorder'} className="ap-quiet" style={{ width: 42, height: 42, borderRadius: 14, display: 'flex', alignItems: 'center', justifyContent: 'center', background: sorting ? 'var(--mild-soft)' : undefined, color: sorting ? 'var(--mild-ink)' : 'var(--muted)' }}>
            <Icon name={sorting ? 'check' : 'sort'} size={17} strokeWidth={2.8} />
          </button>
        )}
        <Segments label="show the day as" value={view} options={[['list', 'list'], ['hours', 'hours']]} onChange={props.onChangeView} />
      </div>

      {view === 'hours' ? (
        <div style={{ marginBottom: 18, padding: props.embedded ? '10px 10px 12px 4px' : '10px 12px 12px 4px', borderRadius: 20, ...rowShell(alpha), border: `2px solid ${EDGE}` }}>
          <TimeGrid {...props.grid} tasks={data.tasks} days={[date]} today={props.today} nowMs={props.nowMs} settings={data.settings} hour={58} focusTaskId={props.focusTaskId} />
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 9, marginBottom: 18 }}>
          {loose.length > 0 && timed.length > 0 && <Part>any time</Part>}
          {loose.map(row)}
          {timed.length > 0 && loose.length > 0 && <Part>by the clock</Part>}
          {timed.map(t => row(t, -1))}
          {finished.length > 0 && open.length > 0 && <Part>{over ? 'done, or gone by' : `${finished.length} done`}</Part>}
          {finished.map(t => row(t, -1))}
          {all.length === 0 && <EmptyState title="nothing here yet" hint="type it above, or press + for every option" />}
        </div>
      )}

      {data.settings.sections.budget && perDay > 0 && (
        <>
          <SectionLabel as="h3" color="var(--budget-ink)">spending</SectionLabel>
          <div style={{ borderRadius: 22, padding: 14, ...rowShell(alpha, '247,245,255'), border: `2px solid ${EDGE}`, boxShadow: shadowRow, marginBottom: 10 }}>
            <div style={{ fontFamily: FONT.body, fontWeight: 800, fontSize: 17, lineHeight: 1.2, color: 'var(--budget-ink)' }}>
              {spent > 0 ? `${money(spent, currency)} spent` : 'nothing logged'}
            </div>
            <div style={{ fontFamily: FONT.hand, fontWeight: 400, fontSize: 15, lineHeight: 1.25, color: 'var(--budget-ink)' }}>
              {spent > 0
                ? spent > perDay
                  ? `${money(spent - perDay, currency)} over your daily pace`
                  : `${money(perDay - spent, currency)} under your daily pace`
                : `daily pace is ${money(perDay, currency)}`}
            </div>
          </div>
          {daySpends.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 10 }}>
              {daySpends.map(s => (
                <div key={s.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px', borderRadius: 16, ...rowShell(alpha), border: `2px solid ${EDGE}` }}>
                  <div style={{ flex: 1, minWidth: 0, fontFamily: FONT.body, fontWeight: 800, fontSize: 14.5, color: 'var(--text)' }}>
                    {money(s.amount, currency)}{s.label ? ` · ${s.label}` : ''}
                  </div>
                  <DeleteButton label={`delete spend of ${money(s.amount, currency)}`} onClick={() => props.onDeleteSpend(s.id)} />
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {dayNotes.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 7, marginBottom: 12 }}>
          {dayNotes.map(n => (
            <div key={n.id} style={{ display: 'flex', alignItems: 'center', gap: 9, padding: '9px 12px', borderRadius: 16, ...rowShell(alpha), border: `2px solid ${EDGE}` }}>
              <span aria-hidden="true" style={{ width: 12, height: 12, flex: 'none', borderRadius: '50%', background: n.done ? 'var(--mild)' : 'var(--budget)', boxShadow: `0 0 0 2.5px ${INK}` }} />
              <div data-selectable style={{ flex: 1, minWidth: 0, fontFamily: FONT.body, fontWeight: 800, fontSize: 14, lineHeight: 1.3, color: 'var(--text)', overflowWrap: 'anywhere', textDecoration: n.done ? 'line-through' : 'none' }}>{n.text}</div>
            </div>
          ))}
        </div>
      )}

      {data.settings.sections.cycle && (
        <>
          <SectionLabel as="h3" color="var(--cycle-ink)">cycle on this day</SectionLabel>
          <div style={{ display: 'flex', gap: 9, marginBottom: 10 }}>
            <button type="button" onClick={props.onStartPeriod} disabled={future} aria-pressed={isStart} style={periodBtn(isStart, future)}>
              <SectionIcon slot="cycle" size={16} strokeWidth={2.6} />started here
            </button>
            <button type="button" onClick={props.onEndPeriod} disabled={!canEnd} aria-pressed={isEnd} style={periodBtn(isEnd, !canEnd)}>
              <Icon name="check" size={14} strokeWidth={2.8} />ended here
            </button>
          </div>
          {(isStart || isEnd) && (
            <div style={{ fontFamily: FONT.hand, fontSize: 15, color: 'var(--cycle-ink)' }}>tap it again if that was not right</div>
          )}
          {mark === 'logged' && !isStart && !isEnd && (
            <div style={{ fontFamily: FONT.hand, fontSize: 15, color: 'var(--cycle-ink)' }}>a cycle day</div>
          )}
          {mark === 'predicted' && (
            <div style={{ fontFamily: FONT.hand, fontWeight: 400, fontSize: 15, color: 'var(--cycle-ink)' }}>
              expected around now. log it when it starts
            </div>
          )}
        </>
      )}
    </>
  );

  if (!props.embedded) return body;
  return (
    <section data-tour="today" aria-label="the day" style={{ ...cardShell(alpha, CARD), padding: '15px 15px 16px' }}>{body}</section>
  );
}

function Part({ children }: { children: ReactNode }) {
  return <h3 style={{ margin: '6px 0 0', fontFamily: FONT.hand, fontWeight: 400, fontSize: 17, lineHeight: 1.1, color: 'var(--muted)' }}>{children}</h3>;
}

function periodBtn(on: boolean, off: boolean): React.CSSProperties {
  return {
    flex: 1,
    height: 50,
    borderRadius: 18,
    border: `2px solid ${EDGE}`,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    background: on ? 'var(--cycle)' : 'var(--cycle-soft)',
    color: on ? 'var(--cycle-on)' : 'var(--cycle-ink)',
    fontFamily: FONT.display,
    fontWeight: 700,
    fontSize: 14,
    boxShadow: off ? 'none' : 'var(--lift)',
    opacity: off ? 0.5 : 1,
  };
}
