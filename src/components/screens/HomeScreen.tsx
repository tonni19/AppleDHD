'use client';

import { Children, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { useLayout } from '@/hooks/useLayout';
import { CARD, FONT } from '@/lib/constants';
import { DOW_LONG, MONTHS, parseISO } from '@/lib/date';
import { isOpen, tasksForDate } from '@/lib/logic';
import { cardShell } from '@/lib/style';
import { Scene } from '../Scene';
import { CalendarBoard } from '../cards/CalendarBoard';
import { CalendarCard } from '../cards/CalendarCard';
import { BudgetCard, CycleCard, GoalsCard, NotesCard, PinnedCard, SlippedCard, UpcomingCard, type HomeProps } from '../home/cards';
import { MissedCard, SomedayCard, TodayFlow, WrapCard } from '../home/today';
import { StreakBadge } from '../streak/StreakBadge';
import { ArtButton } from '../ui/primitives';
import { Screen } from '../ui/Screen';

/**
 * Home, arranged for the room there is.
 *
 *   phone       what to do now, then the rest of today; the month has a page of its own
 *   landscape   the same, with the month on the left
 *   tablet      what to do now and the month across the page, then the day next to a stack of cards
 *   tabletWide, desktop   the month over the cards, with the day always open beside them
 *   wide        the same, with what is ahead in a third column
 */
export function HomeScreen(props: HomeProps) {
  const { mode } = useLayout();
  switch (mode) {
    case 'phone': return <PhoneHome {...props} />;
    case 'landscape': return <LandscapeHome {...props} />;
    case 'tablet': return <TabletHome {...props} />;
    default: return <DeskHome {...props} />;
  }
}

// ---------------------------------------------------------------- pieces

export function CompactCalendar(props: HomeProps & { bare?: boolean }) {
  const { data, today, bare } = props;
  const { settings } = data;
  if (!settings.sections.calendar) return null;
  const calendar = (
    <CalendarCard
      view={props.view}
      tasks={data.tasks}
      cycleMap={props.cycleMap}
      selected={props.selected}
      today={today}
      weekStart={settings.weekStart}
      alpha={settings.cardOpacity}
      cellHeight={bare ? 37 : 44}
      headless={!bare}
      onSelectDate={props.onSelectDate}
      onChangeView={props.onChangeView}
      onToday={props.onToday}
      onToggleTask={props.onToggleTask}
      onEditTask={props.onEditTask}
      onDeleteTask={props.onDeleteTask}
      onAddTask={props.onAddTask}
      onOpenDay={props.onOpenDay}
    />
  );
  // On its side a phone has no height to spend on a title the month already is.
  if (bare) return <section data-tour="calendar" aria-label="calendar" style={{ ...cardShell(settings.cardOpacity, CARD), padding: '9px 13px 12px' }}>{calendar}</section>;

  return calendar;
}

function Board(props: HomeProps & { rows: number | null }) {
  const { data, today } = props;
  if (!data.settings.sections.calendar) return null;
  return (
    <div style={{ marginBottom: 16 }}>
      <CalendarBoard
        mode={props.calendarMode}
        view={props.view}
        tasks={data.tasks}
        cycleMap={props.cycleMap}
        selected={props.selected ?? today}
        today={today}
        nowMs={props.nowMs}
        settings={data.settings}
        grid={props.grid}
        rows={props.rows}
        onChangeMode={props.onChangeCalendarMode}
        onSelectDate={props.onSelectDate}
        onChangeView={props.onChangeView}
        onToday={props.onToday}
        onEditTask={props.onEditTask}
        onAddTask={props.onAddTask}
        onMoveTask={props.onMoveTaskToDay}
      />
    </div>
  );
}

/** What day it is and how much of it is left, across the top of every layout with a side navigation. */
function Greeting({ data, today, streak }: HomeProps) {
  const { labels } = useLayout();
  const list = tasksForDate(data.tasks, today);
  const toGo = list.filter(isOpen).length;
  const d = parseISO(today);
  return (
    <header style={{ display: 'flex', alignItems: 'center', gap: 14, margin: '0 4px 14px', minHeight: 56 }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <h1 style={{ margin: 0, fontFamily: FONT.display, fontWeight: 700, fontSize: 30, lineHeight: 1.1, color: 'var(--text)' }}>
          {DOW_LONG[d.getDay()]}, {d.getDate()} {MONTHS[d.getMonth()]}
        </h1>
        <div style={{ fontFamily: FONT.hand, fontSize: 19, lineHeight: 1.25, color: 'var(--title)' }}>
          {!list.length ? 'nothing planned today' : toGo ? `${toGo} ${toGo === 1 ? 'thing' : 'things'} to go today` : 'everything for today is done'}
        </div>
      </div>
      {!labels && data.settings.streak && <span data-tour="streak" style={{ display: 'contents' }}><StreakBadge info={streak} /></span>}
    </header>
  );
}

/** Across both columns, for a last card that would stand alone on its line. */
const BOTH = 2;
/**
 * Two columns side by side. Each card goes under the shorter one, so hiding a section never leaves a hole beside the others.
 * Where they go is worked out when home opens or a card comes or goes, not while something in them changes: a card that jumps across is hard to follow.
 */
function Stacks({ parts = '1fr', children }: { parts?: string; children: ReactNode }) {
  const cards = Children.toArray(children);
  const box = useRef<HTMLDivElement>(null);
  const seen = useRef('');
  const [places, setPlaces] = useState<number[]>([]);
  // After every drawing, because a card shows and hides by itself; the check against the last time ends it.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    const tall = cards.map((_, i) => box.current?.querySelector<HTMLElement>(`[data-card="${i}"]`)?.offsetHeight ?? 0);
    const shown = tall.map(h => (h ? 1 : 0)).join('');
    if (shown === seen.current) return;
    seen.current = shown;
    const last = shown.lastIndexOf('1');
    const ends = [0, 0];
    setPlaces(tall.map((h, i) => {
      if (i === last && Math.abs(ends[0] - ends[1]) <= 24) return BOTH;
      const to = ends[1] < ends[0] ? 1 : 0;
      ends[to] += h;
      return to;
    }));
  });
  const column = (n: number) => cards.map((c, i) => ((places[i] ?? i % 2) === n ? <div key={i} data-card={i} style={{ display: 'flow-root' }}>{c}</div> : null));
  return (
    <div ref={box} style={{ display: 'grid', gridTemplateColumns: `minmax(0,${parts}) minmax(0,1fr)`, columnGap: 16, alignItems: 'start' }}>
      <div>{column(0)}</div>
      <div>{column(1)}</div>
      <div style={{ gridColumn: '1 / -1' }}>{column(BOTH)}</div>
    </div>
  );
}

/** A column that scrolls by itself, with room for the hard shadows its cards throw. */
function Column({ width, label, children }: { width?: number; label?: string; children: ReactNode }) {
  return (
    <div
      className="ap-scroll"
      data-column
      role={label ? 'region' : undefined}
      aria-label={label}
      style={{
        ...(width ? { flex: 'none', width } : { flex: 1, minWidth: 0 }),
        position: 'relative', height: '100%', display: 'flex', flexDirection: 'column', boxSizing: 'border-box', overflowY: 'auto', overflowX: 'hidden',
        padding: 'calc(var(--sa-top) + 20px) 9px var(--content-bottom) 5px',
      }}
    >
      {children}
    </div>
  );
}

const columns: CSSProperties = { position: 'absolute', inset: 0, display: 'flex', gap: 8, paddingRight: 'calc(var(--sa-right) + 8px)' };

// ---------------------------------------------------------------- arrangements

/** The day's name is the title: knowing where in the week you are is half of planning it. */
function PhoneHeader(props: HomeProps) {
  const { settings } = props.data;
  const d = parseISO(props.today);
  return (
    <header style={{ display: 'flex', alignItems: 'center', gap: 6, margin: '0 0 13px 4px' }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <h1 style={{ margin: 0, fontFamily: FONT.display, fontWeight: 700, fontSize: 27, lineHeight: 1.05, color: 'var(--text)' }}>{DOW_LONG[d.getDay()]}</h1>
        <div style={{ fontFamily: FONT.hand, fontSize: 18, lineHeight: 1.15, color: 'var(--title)' }}>{d.getDate()} {MONTHS[d.getMonth()]}</div>
      </div>
      {settings.streak && <span data-tour="streak" style={{ display: 'contents' }}><StreakBadge info={props.streak} /></span>}
      <ArtButton slot="search" label="search" onClick={props.onOpenSearch} />
    </header>
  );
}

function PhoneHome(props: HomeProps) {
  return (
    <Screen>
      <div style={{ minHeight: '100%', display: 'flex', flexDirection: 'column' }}>
      <PhoneHeader {...props} />
      {props.nowCard}
      <WrapCard {...props} />
      <MissedCard {...props} />
      <SlippedCard {...props} />
      <TodayFlow {...props} />
      <PinnedCard {...props} />
      <UpcomingCard {...props} />
      <SomedayCard {...props} />
      {/* Whole, after the last card: behind the cards only bits of it showed between them. */}
      {props.data.settings.artworkEnabled && <Scene room style={{ marginTop: 'auto' }} />}
      </div>
    </Screen>
  );
}

function LandscapeHome(props: HomeProps) {
  return (
    <main style={columns}>
      <Column label="now">
        {props.nowCard}
        <CompactCalendar {...props} bare />
      </Column>
      <Column label="today and the rest">
        <WrapCard {...props} />
        <MissedCard {...props} />
        <SlippedCard {...props} />
        <TodayFlow {...props} />
        <PinnedCard {...props} />
        <UpcomingCard {...props} />
        <SomedayCard {...props} />
        <GoalsCard {...props} />
        <CycleCard {...props} />
        <BudgetCard {...props} />
        <NotesCard {...props} />
      </Column>
    </main>
  );
}

function TabletHome(props: HomeProps) {
  return (
    <main className="ap-scroll" style={{ position: 'absolute', inset: 0, overflowY: 'auto', overflowX: 'hidden', padding: 'calc(var(--sa-top) + 18px) calc(var(--sa-right) + 22px) var(--content-bottom) 6px' }}>
      <Greeting {...props} />
      {props.nowCard}
      <Board {...props} rows={3} />
      <Stacks parts="1.15fr">
        <div style={{ marginBottom: 14 }}>{props.dayPage}</div>
        <WrapCard {...props} />
        <MissedCard {...props} />
        <SlippedCard {...props} />
        <PinnedCard {...props} fixed />
        <SomedayCard {...props} fixed />
        <UpcomingCard {...props} fixed />
        <GoalsCard {...props} fixed />
        <CycleCard {...props} fixed />
        <BudgetCard {...props} fixed />
        <NotesCard {...props} fixed />
      </Stacks>
      {props.data.settings.artworkEnabled && <Scene width={560} style={{ height: 384, margin: '22px auto calc(-1 * var(--content-bottom))' }} />}
    </main>
  );
}

function DeskHome(props: HomeProps) {
  const { mode } = useLayout();
  const wide = mode === 'wide';
  const { sections } = props.data.settings;
  const aside = wide && (sections.upcoming || sections.goals || (sections.notes && !!props.data.settings.pinnedNote));
  return (
    <main style={columns}>
      <Column>
        {/* The day is named in its own card beside the month; only a rail with no room for the streak needs a line up here. */}
        {mode === 'tabletWide' ? <Greeting {...props} /> : <h1 className="sr-only">home</h1>}
        <Board {...props} rows={null} />
        <Stacks>
          {!wide && <UpcomingCard {...props} fixed />}
          {!wide && <PinnedCard {...props} fixed />}
          {!wide && <GoalsCard {...props} fixed />}
          <SomedayCard {...props} fixed />
          <CycleCard {...props} fixed />
          <BudgetCard {...props} fixed />
          <NotesCard {...props} fixed />
        </Stacks>
      </Column>
      <Column width={mode === 'tabletWide' ? 350 : wide ? 420 : 392} label="the day">
        {props.nowCard}
        <WrapCard {...props} />
        <MissedCard {...props} />
        <SlippedCard {...props} />
        {props.dayPage}
        {/* No sidebar wide enough for the café here, so it sits under the day, at the foot of the window or of a long list. */}
        {mode === 'tabletWide' && props.data.settings.artworkEnabled && <Scene width={364} style={{ flex: 'none', height: 232, margin: 'auto -9px calc(-1 * var(--content-bottom)) -5px' }} />}
      </Column>
      {aside && (
        <Column width={360} label="ahead">
          <UpcomingCard {...props} fixed />
          <PinnedCard {...props} fixed />
          <GoalsCard {...props} fixed />
        </Column>
      )}
    </main>
  );
}
