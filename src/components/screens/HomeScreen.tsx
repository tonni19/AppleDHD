'use client';

import type { CSSProperties, ReactNode } from 'react';
import { useLayout } from '@/hooks/useLayout';
import { FONT, INK, TONE } from '@/lib/constants';
import { DOW_LONG, MONTHS, parseISO, pretty } from '@/lib/date';
import { tasksForDate } from '@/lib/logic';
import { cardShell, hexRgb } from '@/lib/style';
import { Scene } from '../ArtworkLayer';
import { CalendarBoard } from '../cards/CalendarBoard';
import { CalendarCard, MonthArrows, monthName } from '../cards/CalendarCard';
import { BudgetCard, CycleCard, GoalsCard, NotesCard, PinnedCard, SlippedCard, TodayCard, UpcomingCard, type HomeProps } from '../home/cards';
import { SectionIcon } from '../icons/SectionIcon';
import { StreakBadge } from '../streak/StreakBadge';
import { CollapsibleSection } from '../ui/CollapsibleSection';
import { ArtButton } from '../ui/primitives';
import { Screen } from '../ui/Screen';

/**
 * Home, arranged for the room there is.
 *
 *   phone       a single column of folding sections
 *   landscape   the month on the left, everything else scrolling beside it
 *   tablet      the month across the page, then the day next to a stack of cards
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

function CompactCalendar(props: HomeProps & { bare?: boolean }) {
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
  if (bare) return <section data-tour="calendar" aria-label="calendar" style={{ ...cardShell(settings.cardOpacity, hexRgb(TONE.brand.bg)), padding: '9px 13px 12px' }}>{calendar}</section>;

  const open = !settings.collapsed.calendar;
  return (
    <CollapsibleSection
      slot="calendar" tone="brand" title={open ? monthName(props.view, today) : 'calendar'} alpha={settings.cardOpacity} tint={hexRgb(TONE.brand.bg)} tourId="calendar"
      summary={open ? undefined : pretty(today)}
      onToggle={() => props.onToggleSection('calendar')}
      open={open}
      actions={<MonthArrows view={props.view} onChangeView={props.onChangeView} />}
    >
      {calendar}
    </CollapsibleSection>
  );
}

function Board(props: HomeProps & { rows: number }) {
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
        weekStart={data.settings.weekStart}
        alpha={data.settings.cardOpacity}
        rows={props.rows}
        onChangeMode={props.onChangeCalendarMode}
        onSelectDate={props.onSelectDate}
        onChangeView={props.onChangeView}
        onToday={props.onToday}
        onToggleTask={props.onToggleTask}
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
  const toGo = list.filter(t => !t.done).length;
  const d = parseISO(today);
  return (
    <header style={{ display: 'flex', alignItems: 'center', gap: 14, margin: '0 4px 14px', minHeight: 56 }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <h1 style={{ margin: 0, fontFamily: FONT.display, fontWeight: 700, fontSize: 30, lineHeight: 1.1, color: '#4f271f' }}>
          {DOW_LONG[d.getDay()]}, {d.getDate()} {MONTHS[d.getMonth()]}
        </h1>
        <div style={{ fontFamily: FONT.hand, fontSize: 19, lineHeight: 1.25, color: '#5e2f25' }}>
          {!list.length ? 'nothing planned today' : toGo ? `${toGo} ${toGo === 1 ? 'thing' : 'things'} to go today` : 'everything for today is done'}
        </div>
      </div>
      {!labels && data.settings.streak && <span data-tour="streak" style={{ display: 'contents' }}><StreakBadge info={streak} /></span>}
    </header>
  );
}

/** Two stacks side by side, so a short card never leaves a hole beside a tall one. */
function Stacks({ left, right }: { left: ReactNode; right: ReactNode }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', columnGap: 16, alignItems: 'start' }}>
      <div>{left}</div>
      <div>{right}</div>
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

function PhoneHome(props: HomeProps) {
  const { data } = props;
  const { settings } = data;
  return (
    <Screen>
      {/* Tight gaps and no spacer element: the row has to fit a 360px-wide phone. */}
      <header style={{ display: 'flex', alignItems: 'center', gap: 7, marginTop: 2, marginBottom: 15 }}>
        <div style={{ marginRight: 'auto', display: 'flex', alignItems: 'center', gap: 9, padding: '6px 14px 6px 7px', borderRadius: 24, background: `rgba(255,246,240,${Math.max(0.82, settings.cardOpacity)})`, border: `3px solid ${INK}`, boxShadow: '3px 4px 0 rgba(80,26,18,.45)' }}>
          <SectionIcon slot="brand" size={32} style={{ margin: '-4px 0' }} />
          <h1 style={{ margin: 0, fontFamily: FONT.display, fontWeight: 700, fontSize: 18, lineHeight: 1, color: '#5a2f28', letterSpacing: 0.2 }}>appledhd</h1>
        </div>
        {settings.streak && <span data-tour="streak" style={{ display: 'contents' }}><StreakBadge info={props.streak} /></span>}
        {/* Drawings are the buttons here, the same way the flame and the apple are. */}
        <ArtButton slot="search" label="search" onClick={props.onOpenSearch} />
        <span data-tour="settings" style={{ display: 'contents' }}>
          <ArtButton slot="settings" label="settings" onClick={props.onOpenSettings} />
        </span>
      </header>
      {/* What there is to do now comes first; the month is for looking further. */}
      <SlippedCard {...props} />
      <TodayCard {...props} />
      <CompactCalendar {...props} />
      <PinnedCard {...props} />
      <UpcomingCard {...props} />
      <GoalsCard {...props} />
      <CycleCard {...props} />
      <BudgetCard {...props} />
      <NotesCard {...props} />
    </Screen>
  );
}

function LandscapeHome(props: HomeProps) {
  return (
    <main style={columns}>
      {props.data.settings.sections.calendar && <Column label="calendar"><CompactCalendar {...props} bare /></Column>}
      <Column label="today and the rest">
        <SlippedCard {...props} />
        <TodayCard {...props} />
        <PinnedCard {...props} />
        <UpcomingCard {...props} />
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
      <SlippedCard {...props} fixed />
      <Board {...props} rows={3} />
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1.15fr) minmax(0,1fr)', columnGap: 16, alignItems: 'start' }}>
        <div>{props.dayPage}</div>
        <div>
          <PinnedCard {...props} fixed />
          <UpcomingCard {...props} fixed />
          <GoalsCard {...props} fixed />
          <CycleCard {...props} fixed />
          <BudgetCard {...props} fixed />
          <NotesCard {...props} fixed />
        </div>
      </div>
      {props.data.settings.artworkEnabled && <Scene style={{ maxWidth: 560, margin: '10px auto calc(-1 * var(--content-bottom))' }} />}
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
        <SlippedCard {...props} fixed />
        <Board {...props} rows={mode === 'tabletWide' ? 2 : wide ? 4 : 3} />
        <Stacks
          left={wide ? <CycleCard {...props} fixed /> : <><UpcomingCard {...props} fixed /><CycleCard {...props} fixed /></>}
          right={wide ? <><BudgetCard {...props} fixed /><NotesCard {...props} fixed /></> : <><PinnedCard {...props} fixed /><GoalsCard {...props} fixed /><BudgetCard {...props} fixed /><NotesCard {...props} fixed /></>}
        />
      </Column>
      <Column width={mode === 'tabletWide' ? 350 : wide ? 420 : 392} label="the day">
        {props.dayPage}
        {/* No sidebar wide enough for the café here, so it sits under the day, at the foot of the window or of a long list. */}
        {mode === 'tabletWide' && props.data.settings.artworkEnabled && <Scene style={{ flex: 'none', margin: 'auto -9px calc(-1 * var(--content-bottom)) -5px' }} />}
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
