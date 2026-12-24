'use client';

import type { ReactNode } from 'react';
import type { CalendarMode } from '../cards/CalendarBoard';
import { parseLines, progressOf } from '@/lib/checklist';
import { catOf, FONT, INK, PIN, STICKY_TINT, TONE } from '@/lib/constants';
import { daysBetween, DOW_LONG, dueIn, MONTHS, parseISO, relativeDay } from '@/lib/date';
import { cycleInfo, goalStats, money, openFirst, perDayBudget, scopeRange, slippedTasks, spentIn, tasksForDate, upcomingTasks, type CycleMark, type StreakInfo } from '@/lib/logic';
import type { TabName } from '@/lib/routes';
import { cardShell, chipStyle, hexRgb, rowShell, shadowRow } from '@/lib/style';
import type { PersistedData, SectionKey } from '@/lib/types';
import { Icon } from '../icons/Icon';
import { SectionIcon } from '../icons/SectionIcon';
import { TaskRow } from '../TaskRow';
import { CollapsibleSection } from '../ui/CollapsibleSection';
import { DeleteButton, EmptyState } from '../ui/primitives';

/** Everything Home's cards need. One shape, whichever layout arranges them. */
export interface HomeProps {
  data: PersistedData;
  today: string;
  nowMs: number;
  view: { y: number; m: number };
  selected: string | null;
  calendarMode: CalendarMode;
  cycleMap: Record<string, CycleMark>;
  streak: StreakInfo;
  /** The chosen day in full, for the layouts that show it next to the month. */
  dayPage: ReactNode;
  onChangeView: (v: { y: number; m: number }) => void;
  onChangeCalendarMode: (m: CalendarMode) => void;
  onSelectDate: (d: string | null) => void;
  onToday: () => void;
  onToggleTask: (id: string, date: string) => void;
  onEditTask: (id: string, date: string) => void;
  onDeleteTask: (id: string, date: string) => void;
  onAddTask: (date: string) => void;
  onMoveTaskToDay: (id: string, from: string, to: string) => void;
  onBringToToday: (ids: string[]) => void;
  onOpenDay: (date: string) => void;
  onOpenNote: (id: string) => void;
  onTickPinned: (lineIndex: number) => void;
  onOpenSettings: () => void;
  onOpenSearch: () => void;
  onToggleSection: (key: SectionKey) => void;
  onGo: (tab: TabName) => void;
}

interface CardProps extends HomeProps {
  /** Always open, for layouts with room to spare: folding is for short screens. */
  fixed?: boolean;
}

const cards = (props: CardProps) => {
  const { data, fixed } = props;
  return {
    alpha: data.settings.cardOpacity,
    open: (k: SectionKey) => fixed || !data.settings.collapsed[k],
  };
};

// ---------------------------------------------------------------- slipped past

/**
 * One-off tasks whose day went by. They used to vanish from every list at
 * midnight, which for a planner is the one thing it must not do. Said gently,
 * and one tap away from being today's.
 */
export function SlippedCard(props: CardProps) {
  const { data, today } = props;
  const { alpha } = cards(props);
  const all = slippedTasks(data.tasks, today);
  if (!all.length) return null;
  const { fixed } = props;
  const shown = all.slice(0, fixed ? 2 : 3);
  const more = all.length - shown.length;

  const heading = (
    <div style={{ flex: fixed ? 'none' : 1, minWidth: 150 }}>
      <h2 style={{ margin: 0, fontFamily: FONT.display, fontWeight: 700, fontSize: 17, lineHeight: 1.2, color: '#5a2f28' }}>
        {all.length === 1 ? 'one thing slipped past' : `${all.length} things slipped past`}
      </h2>
      <div style={{ fontFamily: FONT.hand, fontSize: 15.5, lineHeight: 1.25, color: '#7d5347' }}>it happens. still want {all.length === 1 ? 'it' : 'them'}?</div>
    </div>
  );
  const bring = (
    <button type="button" onClick={() => props.onBringToToday(all.map(t => t.id))} style={{ ...chipStyle('#ffe0c2', '#8a3f31'), flex: fixed ? 'none' : 1, justifyContent: 'center', height: 44, padding: '0 14px', fontSize: 14 }}>
      <Icon name="sun" size={15} strokeWidth={2.4} />{all.length === 1 ? 'bring it to today' : 'bring all to today'}
    </button>
  );
  const list = (
    <div style={{ flex: '1 1 240px', minWidth: 0, display: 'grid', gridTemplateColumns: `repeat(auto-fit, minmax(min(100%, ${fixed ? 210 : 260}px), 1fr))`, gap: 8 }}>
      {shown.map(t => (
        <div key={t.id} style={{ display: 'flex', alignItems: 'center', gap: 9, padding: '6px 7px 6px 10px', borderRadius: 16, ...rowShell(alpha), border: `2.5px solid ${INK}` }}>
          <button
            type="button" role="checkbox" aria-checked={false} aria-label={`mark ${t.title} as done`} className="ap-hit"
            onClick={() => props.onToggleTask(t.id, t.date)}
            style={{ position: 'relative', width: 28, height: 28, flex: 'none', borderRadius: '50%', border: `3px solid ${INK}`, background: '#fffdfa' }}
          />
          <button type="button" data-still onClick={() => props.onEditTask(t.id, t.date)} aria-label={`edit ${t.title}`} style={{ flex: 1, minWidth: 0, minHeight: 42, textAlign: 'left' }}>
            <span style={{ display: 'block', fontFamily: FONT.body, fontWeight: 800, fontSize: 14.5, lineHeight: 1.25, color: '#4a251f', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.title}</span>
            <span style={{ display: 'block', fontFamily: FONT.hand, fontSize: 14.5, lineHeight: 1.2, color: '#7d5347' }}>{daysBetween(t.date, today) === 1 ? 'yesterday' : `${daysBetween(t.date, today)} days ago`}</span>
          </button>
          <DeleteButton label={`let ${t.title} go`} onClick={() => props.onDeleteTask(t.id, t.date)} />
        </div>
      ))}
    </div>
  );
  const rest = more > 0 && <span style={{ fontFamily: FONT.hand, fontSize: 15, color: '#7d5347' }}>and {more} more</span>;

  return (
    <section aria-label="slipped past" style={{ ...cardShell(alpha, '255,246,240'), padding: fixed ? '10px 14px' : '13px 14px 14px', marginBottom: 16 }}>
      {fixed
        // With width to spare it is one line, so it never pushes the month down far.
        ? <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '10px 16px' }}>{heading}{list}{rest}{bring}</div>
        : (
          <>
            <div style={{ marginBottom: 10 }}>{heading}</div>
            {list}
            {rest && <div style={{ marginTop: 8 }}>{rest}</div>}
            <div style={{ display: 'flex', marginTop: 10 }}>{bring}</div>
          </>
        )}
    </section>
  );
}

// ---------------------------------------------------------------- today

const toGoOf = (list: { done: boolean }[]) => list.filter(t => !t.done).length;

export function TodayCard(props: CardProps) {
  const { data, today } = props;
  const { alpha, open } = cards(props);
  if (!data.settings.sections.today) return null;
  const todayTasks = openFirst(tasksForDate(data.tasks, today));
  const d = parseISO(today);
  const count = todayTasks.length ? (toGoOf(todayTasks) ? `${toGoOf(todayTasks)} to go` : 'all done') : 'nothing planned';
  return (
    <CollapsibleSection
      slot="today" tone="today" title="today" alpha={alpha} tint={hexRgb(TONE.today.bg)} tourId="today" fixed={props.fixed}
      summary={`${DOW_LONG[d.getDay()]}, ${d.getDate()} ${MONTHS[d.getMonth()]} · ${count}`}
      onToggle={() => props.onToggleSection('today')}
      open={open('today')}
      onOpen={() => props.onOpenDay(today)}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
        {todayTasks.map(t => (
          <TaskRow key={t.id} task={t} alpha={alpha} onToggle={props.onToggleTask} onEdit={id => props.onEditTask(id, today)} />
        ))}
        {todayTasks.length === 0 && <EmptyState title="nothing planned" hint="tap the apple to add something" />}
      </div>
    </CollapsibleSection>
  );
}

// ---------------------------------------------------------------- pinned note

export function PinnedCard(props: CardProps) {
  const { data } = props;
  const { alpha } = cards(props);
  const pinned = data.settings.pinnedNote ? data.lists.find(l => l.id === data.settings.pinnedNote) : null;
  if (!pinned || !data.settings.sections.notes) return null;
  const progress = progressOf(pinned.text, pinned.checked);
  const items = parseLines(pinned.text, pinned.checked).filter(l => l.isItem).slice(0, 5);

  return (
    <section
      aria-label={`pinned note: ${pinned.title}`}
      style={{ ...cardShell(alpha, hexRgb(TONE.notes.bg)), padding: '13px 14px 14px', marginBottom: 14 }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 11 }}>
        <span style={{ width: 30, height: 30, flex: 'none', borderRadius: 11, background: TONE.notes.bg, border: `3px solid ${INK}`, display: 'flex', alignItems: 'center', justifyContent: 'center', color: TONE.notes.ink }}>
          <Icon name="pin" size={15} strokeWidth={2.6} />
        </span>
        <button type="button" onClick={() => props.onOpenNote(pinned.id)} style={{ flex: 1, minWidth: 0, minHeight: 42, textAlign: 'left' }}>
          <span style={{ display: 'block', fontFamily: FONT.display, fontWeight: 700, fontSize: 17, lineHeight: 1.2, color: '#5a2f28', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{pinned.title}</span>
          {progress.total > 0 && (
            <span style={{ display: 'block', fontFamily: FONT.hand, fontWeight: 400, fontSize: 15, lineHeight: 1.25, color: '#7d5347' }}>
              {progress.done} of {progress.total} ticked
            </span>
          )}
        </button>
        <span aria-hidden="true" style={{ color: '#c09a86' }}><Icon name="chevronRight" size={16} strokeWidth={2.8} /></span>
      </div>

      {pinned.kind === 'board' ? (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {pinned.stickies.slice(0, 4).map(st => (
            <span key={st.id} style={{ maxWidth: '100%', padding: '6px 10px', borderRadius: 12, background: STICKY_TINT[st.color % STICKY_TINT.length], border: `2.5px solid ${INK}`, fontFamily: FONT.body, fontWeight: 700, fontSize: 12.5, color: '#4a3a26', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {st.text}
            </span>
          ))}
          {pinned.stickies.length === 0 && (
            <span style={{ fontFamily: FONT.hand, fontWeight: 400, fontSize: 15.5, color: '#7d5347' }}>empty board</span>
          )}
        </div>
      ) : items.length > 0 ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
          {items.map(line => (
            <button
              type="button"
              key={line.index}
              onClick={() => props.onTickPinned(line.index)}
              aria-pressed={line.checked}
              style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 9, width: '100%', padding: '8px 10px', borderRadius: 14, ...rowShell(alpha, line.checked ? '244,236,228' : '255,253,250'), border: `2.5px solid ${INK}`, textAlign: 'left' }}
            >
              <span style={{ width: 22, height: 22, flex: 'none', borderRadius: 7, border: `2.5px solid ${INK}`, background: line.checked ? '#8fae74' : '#fffdfa', color: '#fffdfa', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                {line.checked && <Icon name="check" size={12} strokeWidth={3.4} />}
              </span>
              <span style={{ flex: 1, minWidth: 0, fontFamily: FONT.body, fontWeight: 700, fontSize: 14, lineHeight: 1.3, color: line.checked ? '#6b4a3f' : '#4a3a26', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {line.label || '—'}
              </span>
              {line.checked && (
                <span aria-hidden="true" style={{ position: 'absolute', left: 40, right: 10, top: '50%', height: 2, borderRadius: 2, background: 'rgba(107,50,38,.75)' }} />
              )}
            </button>
          ))}
        </div>
      ) : (
        <div style={{ fontFamily: FONT.hand, fontWeight: 400, fontSize: 15.5, color: '#7d5347' }}>
          {pinned.text.trim() ? pinned.text.trim().split('\n')[0].slice(0, 60) : 'empty page'}
        </div>
      )}
    </section>
  );
}

// ---------------------------------------------------------------- upcoming

export function UpcomingCard(props: CardProps) {
  const { data, today } = props;
  const { alpha, open } = cards(props);
  const { settings } = data;
  if (!settings.sections.upcoming) return null;
  const { nowMs } = props;
  // The setting decides how far ahead a task can qualify; Home stays a preview
  // regardless, so only the nearest handful actually render.
  const SHOWN = 6;
  // Today has a list of its own, so this one starts where that ends.
  const upcomingAll = upcomingTasks(data.tasks, nowMs, settings.upcomingDays).filter(t => !settings.sections.today || t.date > today);
  const upcoming = upcomingAll.slice(0, SHOWN);
  return (
    <CollapsibleSection
      slot="upcoming" tone="notes" title="upcoming" alpha={alpha} tint={hexRgb(TONE.notes.bg)}
      summary={open('upcoming') ? undefined : (upcoming.length ? `next: ${upcoming[0].title}` : 'nothing ahead')}
      onToggle={() => props.onToggleSection('upcoming')}
      open={open('upcoming')} fixed={props.fixed}
    >
      {upcoming.length === 0 ? (
        <EmptyState title="nothing ahead" hint={`the next ${settings.upcomingDays} days are clear`} />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
          {upcoming.map(t => {
            // Red is kept for what is nearly here; when everything is red nothing is.
            const soon = daysBetween(today, t.date) <= 1;
            return (
              <button
                type="button"
                key={`${t.id}-${t.date}`}
                onClick={() => props.onEditTask(t.id, t.date)}
                style={{ display: 'flex', alignItems: 'center', gap: 11, width: '100%', padding: '11px 12px', borderRadius: 18, ...rowShell(alpha), border: `3px solid ${INK}`, boxShadow: shadowRow, textAlign: 'left' }}
              >
                <span aria-hidden="true" style={{ width: 13, height: 13, flex: 'none', borderRadius: '50%', background: catOf(t.cat).color, border: `3px solid ${INK}` }} />
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: 'block', fontFamily: FONT.body, fontWeight: 800, fontSize: 15, lineHeight: 1.25, color: '#4a251f', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.title}</span>
                  <span style={{ display: 'block', fontFamily: FONT.hand, fontWeight: 400, fontSize: 15, lineHeight: 1.25, color: '#7d5347' }}>{relativeDay(t.date, today)}</span>
                </span>
                <span style={chipStyle(soon ? '#ffd2cb' : '#f1e2d8', soon ? '#8f2c20' : '#6d4136')}>{dueIn(t.date, t.time, nowMs, today)}</span>
              </button>
            );
          })}
          {upcomingAll.length > SHOWN && (
            <div style={{ fontFamily: FONT.hand, fontWeight: 400, fontSize: 15, color: '#7d5347', textAlign: 'center' }}>
              +{upcomingAll.length - SHOWN} more in the next {settings.upcomingDays} days
            </div>
          )}
        </div>
      )}
    </CollapsibleSection>
  );
}

// ---------------------------------------------------------------- goals

export function GoalsCard(props: CardProps) {
  const { data, today } = props;
  const { alpha, open } = cards(props);
  const { settings } = data;
  if (!settings.sections.goals) return null;
  const activeGoals = data.goals.filter(g => !g.archived);
  const goalsLoggedToday = activeGoals.filter(g => (g.log[today] ?? 0) > 0).length;
  return (
    <CollapsibleSection
      slot="goals" tone="goals" title="extra goals" alpha={alpha} tint={hexRgb(TONE.goals.bg)}
      summary={activeGoals.length ? `${goalsLoggedToday} of ${activeGoals.length} logged today` : 'none yet'}
      onToggle={() => props.onToggleSection('goals')}
      open={open('goals')} fixed={props.fixed}
      onOpen={() => props.onGo('goals')}
    >
      {activeGoals.length === 0 ? (
        <EmptyState title="no goals yet" hint="open goals to set one" />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
          {activeGoals.slice(0, 4).map(g => {
            const s = goalStats(g, today);
            return (
              <button
                type="button"
                key={g.id}
                onClick={() => props.onGo('goals')}
                style={{ display: 'flex', alignItems: 'center', gap: 10, width: '100%', padding: '10px 11px', borderRadius: 18, ...rowShell(alpha), border: `3px solid ${INK}`, boxShadow: shadowRow, textAlign: 'left' }}
              >
                <SectionIcon slot="goals" size={28} strokeWidth={2.6} style={{ flex: 'none', filter: 'drop-shadow(1px 1px 0 rgba(80,26,18,.3))' }} />
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: 'block', fontFamily: FONT.body, fontWeight: 800, fontSize: 14.5, lineHeight: 1.3, color: '#4a251f', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{g.name}</span>
                  <span style={{ display: 'block', height: 9, borderRadius: 6, background: '#fff6f0', border: `2px solid ${INK}`, overflow: 'hidden', marginTop: 4 }}>
                    <span style={{ display: 'block', width: s.pct + '%', height: '100%', background: s.complete ? '#6ea45f' : '#8fae74' }} />
                  </span>
                </span>
                <span style={chipStyle(s.todayHours > 0 ? '#dcecc9' : '#f1e2d8', s.todayHours > 0 ? '#3a5a29' : '#7d4d41')}>
                  {s.todayHours > 0 ? `${s.todayHours}h` : '—'}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </CollapsibleSection>
  );
}

// ---------------------------------------------------------------- cycle

export function CycleCard(props: CardProps) {
  const { data, today } = props;
  const { alpha, open } = cards(props);
  const { settings } = data;
  if (!settings.sections.cycle) return null;
  const cycle = cycleInfo(data.periods, settings.cycleLength, today);
  const until = cycle.daysUntilNext;
  return (
    <CollapsibleSection
      slot="cycle" tone="cycle" title="menstrual cycle" alpha={alpha} tint={hexRgb(TONE.cycle.bg)}
      summary={cycle.ongoing ? `day ${cycle.dayOfCycle} · ongoing` : until === null ? 'nothing logged' : until === 0 ? 'expected today' : until < 0 ? `${-until} ${until === -1 ? 'day' : 'days'} late` : `${until} ${until === 1 ? 'day' : 'days'} to next`}
      onToggle={() => props.onToggleSection('cycle')}
      open={open('cycle')} fixed={props.fixed}
      onOpen={() => props.onGo('cycle')}
    >
      {cycle.lastStart ? (
        <div style={{ padding: 12, borderRadius: 18, ...rowShell(alpha, '255,246,249'), border: `3px solid ${INK}` }}>
          <div style={{ fontFamily: FONT.hand, fontWeight: 400, fontSize: 16, color: '#a34269' }}>
            {cycle.ongoing ? 'period ongoing' : (until ?? 0) < 0 ? `expected ${relativeDay(cycle.nextStart ?? today, today)}` : 'next expected'}
          </div>
          <div style={{ fontFamily: FONT.display, fontWeight: 700, fontSize: 22, lineHeight: 1.2, color: '#98305a', marginBottom: 7 }}>
            {cycle.ongoing ? `day ${cycle.dayOfCycle}` : (until ?? 0) < 0 ? `${-(until ?? 0)} ${until === -1 ? 'day' : 'days'} late` : cycle.nextStart ? relativeDay(cycle.nextStart, today) : '—'}
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            <span style={chipStyle('#ffd6e3', '#98305a')}>{cycle.length} day cycle</span>
            <span style={chipStyle('#fff0f5', '#a34269')}>~{cycle.duration} day period</span>
          </div>
        </div>
      ) : (
        <EmptyState title="nothing logged" hint="open cycle to log your first period" />
      )}
    </CollapsibleSection>
  );
}

// ---------------------------------------------------------------- budget

export function BudgetCard(props: CardProps) {
  const { data, today } = props;
  const { alpha, open } = cards(props);
  const { settings } = data;
  if (!settings.sections.budget) return null;
  const range = scopeRange(data.budget.scope, today, settings.weekStart);
  const budgeted = perDayBudget(data.budget, today) * range.days;
  const spent = spentIn(data.spends, range);
  const left = budgeted - spent;
  const spentPct = budgeted > 0 ? Math.min(100, Math.round((spent / budgeted) * 100)) : 0;
  return (
    <CollapsibleSection
      slot="budget" tone="budget" title="budget" alpha={alpha} tint={hexRgb(TONE.budget.bg)}
      summary={budgeted > 0 ? `${money(Math.abs(left), settings.currency)} ${left < 0 ? 'over' : 'left'} this ${data.budget.scope}` : 'not set up'}
      onToggle={() => props.onToggleSection('budget')}
      open={open('budget')} fixed={props.fixed}
      onOpen={() => props.onGo('budget')}
    >
      {budgeted > 0 ? (
        <div style={{ padding: 12, borderRadius: 18, ...rowShell(alpha), border: `3px solid ${INK}` }}>
          <div style={{ fontFamily: FONT.hand, fontWeight: 400, fontSize: 15.5, color: '#6b5a8f' }}>
            {left < 0 ? 'over budget' : 'left'} this {data.budget.scope}
          </div>
          <div style={{ fontFamily: FONT.display, fontWeight: 700, fontSize: 24, lineHeight: 1.2, color: left < 0 ? '#8f2c20' : '#403060', marginBottom: 8 }}>
            {money(Math.abs(left), settings.currency)}
          </div>
          <div style={{ height: 12, borderRadius: 8, background: '#f1edfa', border: `2.5px solid ${INK}`, overflow: 'hidden', marginBottom: 6 }}>
            <div style={{ width: spentPct + '%', height: '100%', background: left < 0 ? '#e0503a' : spentPct > 80 ? '#e8b13a' : '#8fae74' }} />
          </div>
          <div style={{ fontFamily: FONT.body, fontWeight: 800, fontSize: 12.5, color: '#5b4a80' }}>
            spent {money(spent, settings.currency)} of {money(budgeted, settings.currency)}
          </div>
        </div>
      ) : (
        <EmptyState title="no budget set" hint="open budget to set one up" />
      )}
    </CollapsibleSection>
  );
}

// ---------------------------------------------------------------- notepad

export function NotesCard(props: CardProps) {
  const { data } = props;
  const { alpha, open } = cards(props);
  const { settings } = data;
  if (!settings.sections.notes) return null;

  return (
    <CollapsibleSection
      slot="notes" tone="notes" title="notepad" alpha={alpha} tint={hexRgb(TONE.notes.bg)}
      summary={data.lists.length ? `${data.lists.length} ${data.lists.length === 1 ? 'note' : 'notes'}` : 'none yet'}
      onToggle={() => props.onToggleSection('notes')}
      open={open('notes')} fixed={props.fixed}
      onOpen={() => props.onGo('notes')}
    >
      {data.lists.length === 0 ? (
        <EmptyState title="no notes yet" hint="open the notepad to start one" />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {data.lists.slice().sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 4).map((l, i) => {
            const lines = String(l.text || '').split('\n').filter(t => t.trim());
            return (
              <button
                type="button"
                key={l.id}
                onClick={() => props.onOpenNote(l.id)}
                style={{ display: 'flex', alignItems: 'center', gap: 10, width: '100%', padding: '10px 11px', borderRadius: 18, ...rowShell(alpha, '255,253,247'), border: `3px solid ${INK}`, boxShadow: shadowRow, textAlign: 'left' }}
              >
                <span aria-hidden="true" style={{ width: 13, height: 13, flex: 'none', borderRadius: '50%', background: PIN[i % PIN.length], boxShadow: `0 0 0 2.5px ${INK}` }} />
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: 'block', fontFamily: FONT.display, fontWeight: 700, fontSize: 15, lineHeight: 1.25, color: '#5a2f28', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{l.title}</span>
                  <span style={{ display: 'block', fontFamily: FONT.hand, fontWeight: 400, fontSize: 14, lineHeight: 1.25, color: '#7d5347' }}>
                    {lines.length ? `${lines.length} ${lines.length === 1 ? 'line' : 'lines'}` : 'empty page'}
                  </span>
                </span>
                <span aria-hidden="true" style={{ color: '#c09a86' }}><Icon name="chevronRight" size={15} strokeWidth={2.8} /></span>
              </button>
            );
          })}
        </div>
      )}
    </CollapsibleSection>
  );
}
