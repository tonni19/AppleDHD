'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import * as A from '@/lib/actions';
import { FONT, INK, RED, STICKY_TINT, TONE, WALL, type ToneKey } from '@/lib/constants';
import { addDays, endOfMonth, prettyFull, relativeDay, startOfMonth } from '@/lib/date';
import { haptic } from '@/lib/feedback';
import { toggleChecked } from '@/lib/checklist';
import { calcTotal, cycleDayMap, cycleInfo, scopeRange, streakInfo, upcomingReminders } from '@/lib/logic';
import { renderListPng } from '@/lib/exportNote';
import { allowExactReminders, exactRemindersAllowed, onHardwareBack, onReminderTap, saveFile, saveImage, syncReminders, type SaveResult } from '@/lib/native';
import { deserialise, serialise } from '@/lib/persist';
import type { QuickAdd as Read } from '@/lib/quickAdd';
import { screen, sheet, visibleTabs, TAB_SECTION, type ScreenName, type TabName } from '@/lib/routes';
import { storageIsEphemeral } from '@/lib/storage';
import { chipStyle } from '@/lib/style';
import { sampleData } from '@/lib/seed';
import { uid } from '@/lib/uid';
import { emptyData } from '@/lib/defaults';
import type { Draft, ListNote, Scope, SectionKey, Settings } from '@/lib/types';
import { LayoutContext, useWindowLayout } from '@/hooks/useLayout';
import { useNav } from '@/hooks/useNav';
import { useNow } from '@/hooks/useNow';
import { useOffline } from '@/hooks/useOffline';
import { useShortcuts, type Shortcut } from '@/hooks/useShortcuts';
import { useStore, type Store } from '@/hooks/useStore';
import { ArtworkLayer } from './ArtworkLayer';
import type { CalendarMode } from './cards/CalendarBoard';
import { Fab } from './Fab';
import { TimerChip } from './GoalTimer';
import { SectionIcon, type ArtSlot } from './icons/SectionIcon';
import { Sheet } from './Sheet';
import { SideNav } from './SideNav';
import { TabBar } from './TabBar';
import { Tour } from './Tour';
import { BudgetScreen } from './screens/BudgetScreen';
import { CycleScreen } from './screens/CycleScreen';
import { DayScreen } from './screens/DayScreen';
import { GoalsScreen } from './screens/GoalsScreen';
import { HomeScreen } from './screens/HomeScreen';
import { BoardScreen } from './screens/BoardScreen';
import { NoteScreen } from './screens/NoteScreen';
import { NotesScreen } from './screens/NotesScreen';
import { SearchScreen } from './screens/SearchScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { BudgetSettingsSheet, GoalSheet, HoursSheet, NoteNameSheet, PeriodSheet, ShortcutsSheet, TaskSheet } from './sheets/Sheets';
import { Screen, ScreenHeader } from './ui/Screen';
import { ArtButton, EmptyState, IconButton, Toast } from './ui/primitives';

interface Notice {
  message: string;
  action?: { label: string; run: () => void };
}

/** How far ahead reminders are handed to the OS. iOS caps pending notifications, so this stays modest. */
const REMINDER_HORIZON_DAYS = 30;

const monthOf = (date: string) => ({ y: Number(date.slice(0, 4)), m: Number(date.slice(5, 7)) - 1 });

/** A new task lands on the next full hour today, and at nine on any other day. */
function emptyDraft(date: string, today: string): Draft {
  const hour = new Date().getHours() + 1;
  const time = date !== today ? '09:00' : hour > 23 ? null : `${String(hour).padStart(2, '0')}:00`;
  return { id: null, repeat: null, title: '', cat: 'mild', date, time, note: '', remind: null };
}

const paper = (tone: ToneKey) => `color-mix(in srgb, ${TONE[tone].bg} 38%, #fffdf7)`;
const headerArt = (slot: ArtSlot) => <SectionIcon slot={slot} size={32} strokeWidth={2.6} style={{ flex: 'none', filter: 'drop-shadow(1px 2px 0 rgba(80,26,18,.3))' }} />;

const PAGE_TITLE: Partial<Record<ScreenName, string>> = { goals: 'goals', cycle: 'cycle', budget: 'budget', notes: 'notepad', settings: 'settings', search: 'search' };

export function AppShell() {
  const layout = useWindowLayout();
  const { side, dayBeside, noteBeside } = layout;
  const { today, now } = useNow();
  const store = useStore();
  const nav = useNav();
  const { data } = store;
  // Preferences change how the app looks, not what you did, so they leave the streak alone.
  const updateQuiet = store.update;

  // ---- session-only state (never persisted) ---------------------------
  // Both follow the calendar until something else is picked, so neither is left on yesterday after midnight.
  const [selected, setSelected] = useState<string | null>(null);
  const [pickedView, setView] = useState<{ y: number; m: number } | null>(null);
  const view = useMemo(() => pickedView ?? monthOf(today), [pickedView, today]);
  const [calendarMode, setCalendarMode] = useState<CalendarMode>('month');
  const [viewScope, setViewScope] = useState<Scope>('week');
  const [calc, setCalc] = useState('');
  const [noteDraft, setNoteDraft] = useState('');
  const [spendLabel, setSpendLabel] = useState('');
  const [draft, setDraft] = useState<Draft>(() => emptyDraft(today, today));
  // One-off confirmations that are not undoable, like a file being saved. Some
  // carry a single action, such as opening a system setting.
  const [notice, setNotice] = useState<Notice | null>(null);
  /** Said once that this browser keeps nothing. */
  const [warned, setWarned] = useState(false);
  // The task a tapped reminder was for, marked on its day for a few seconds.
  const [focusTask, setFocusTask] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const cycle = useMemo(
    () => cycleInfo(data.periods, data.settings.cycleLength, today),
    [data.periods, data.settings.cycleLength, today],
  );

  // A day page reached on a phone is the chosen day once there is room beside the month.
  const dayParam = nav.screen.name === 'day' ? nav.screen.param ?? today : null;
  const shownDay = dayParam ?? selected ?? today;

  // Only the visible month and the open day need cycle shading. Turning the
  // section off empties the map at the source, so the calendar, the legend and
  // the day page all go quiet together.
  const cycleMap = useMemo(() => {
    if (!data.settings.sections.cycle) return {};
    const first = startOfMonth(`${view.y}-${String(view.m + 1).padStart(2, '0')}-01`);
    const from = [addDays(first, -7), addDays(shownDay, -7)].sort()[0];
    const to = [addDays(endOfMonth(first), 14), addDays(shownDay, 7)].sort()[1];
    return cycleDayMap(data.periods, cycle, today, from, to);
  }, [data.settings.sections.cycle, data.periods, cycle, today, view, shownDay]);

  const tabs = useMemo(() => visibleTabs(data.settings.sections), [data.settings.sections]);

  const streak = useMemo(() => streakInfo(data.activeDays, today), [data.activeDays, today]);

  // Anything done in the app counts toward today's streak — adding, ticking,
  // editing or deleting — and the badge updates the moment it happens. Opening
  // the app alone does not count.
  const storeUpdate = store.update;
  const update = useCallback<Store['update']>(
    (fn, undoLabel) => storeUpdate(d => {
      const next = fn(d);
      return next === d ? d : A.markActive(next, today);
    }, undoLabel),
    [storeUpdate, today],
  );

  // ---- helpers ---------------------------------------------------------
  const { push, pop, replace, selectTab, canPop, tab, sheets } = nav;
  const onHome = nav.screen.name === 'home';

  /** Chooses a day on Home's calendar, turning the page to its month. */
  const pickDay = useCallback((date: string | null) => {
    setSelected(date === today && dayBeside ? null : date);
    if (date) setView(date.slice(0, 7) === today.slice(0, 7) ? null : monthOf(date));
  }, [today, dayBeside]);

  const openDay = useCallback((date: string) => {
    pickDay(date);
    if (!dayBeside) push(screen('day', date));
    else if (!onHome) selectTab('home');
  }, [pickDay, dayBeside, push, onHome, selectTab]);

  const openNote = useCallback((id: string) => {
    // Beside the list, picking another note swaps the page instead of piling them up.
    if (noteBeside && nav.screen.name === 'note') replace(screen('note', id));
    else push(screen('note', id));
  }, [noteBeside, nav.screen.name, replace, push]);

  const openTaskSheet = useCallback((id: string | null, date: string) => {
    const existing = id ? data.tasks.find(t => t.id === id) : null;
    setDraft(existing
      ? { id: existing.id, repeat: existing.repeat, title: existing.title, cat: existing.cat, date: existing.date, time: existing.time, note: existing.note ?? '', remind: existing.remind }
      : emptyDraft(date, today));
    push(sheet('addTask', id ?? undefined));
  }, [data.tasks, push, today]);

  const saveTask = useCallback(() => {
    if (!draft.title.trim()) return;
    const before = draft.id ? data.tasks.find(t => t.id === draft.id) : null;
    if (draft.id) update(d => A.updateTask(d, draft.id as string, draft));
    else {
      const id = uid();
      update(d => A.addTask(d, id, draft, today));
    }
    // The moment someone sets a reminder is the moment to say if Android will hold it back.
    if (draft.remind !== null && data.settings.notifications) {
      void exactRemindersAllowed().then(ok => {
        if (!ok) setNotice({ message: 'reminders may arrive a few minutes late', action: { label: 'fix', run: () => { void allowExactReminders(); } } });
      });
    }
    // Show where it went, unless it never moved: a series is stored at its first
    // day, and editing one turn of it must not throw the calendar back to there.
    if (draft.date && (!before || (before.date !== draft.date && !draft.repeat))) pickDay(draft.date);
    pop();
  }, [draft, data.tasks, data.settings.notifications, update, today, pop, pickDay]);

  const quickAdd = useCallback((read: Read, onDay: string) => {
    const date = read.date ?? onDay;
    const id = uid();
    update(d => A.addTask(d, id, { id: null, title: read.title, cat: read.cat ?? 'mild', date, time: read.time, note: '', remind: null, repeat: read.repeat }, date));
    if (date !== onDay) setNotice({ message: `added to ${relativeDay(date, today)}`, action: { label: 'show me', run: () => openDay(date) } });
  }, [update, today, openDay]);

  const announceSaved = useCallback((result: SaveResult, what: string) => {
    if (result.kind === 'shared') setNotice({ message: `${what} shared` });
    else if (result.kind === 'fallback') setNotice({ message: `${what} saved to ${result.folder}, because the gallery said no: ${result.reason}` });
    else setNotice({ message: `${what} saved to ${result.folder}` });
  }, []);

  const saveFailed = useCallback((what: string) => setNotice({ message: `could not save the ${what}. is there space left on this device?` }), []);

  const exportBackup = useCallback(() => {
    void saveFile(`appledhd-backup-${today}.json`, serialise(data), 'application/json', 'utf8')
      .then(r => announceSaved(r, 'backup'), () => saveFailed('backup'));
  }, [data, today, announceSaved, saveFailed]);

  const exportNotePng = useCallback((note: ListNote) => {
    void renderListPng(note, today)
      .then(async png => {
        if (!png) throw new Error('nothing drawn');
        announceSaved(await saveImage(png.fileName, png.base64), 'note');
      })
      .catch(() => saveFailed('note'));
  }, [today, announceSaved, saveFailed]);

  const { replaceAll } = store;
  const importBackup = useCallback((file: File) => {
    file.text().then(
      text => { replaceAll(deserialise(text), 'restored from backup'); setSelected(null); setView(null); },
    ).catch(() => setNotice({ message: 'that file is not an appledhd backup, so nothing was changed' }));
  }, [replaceAll]);

  // Physical confirmation for the actions that change something. Reads the
  // user's setting once here so no screen has to thread it through.
  const buzz = useCallback(
    (feel: 'tap' | 'success' | 'remove' = 'tap') => haptic(data.settings.haptics, feel),
    [data.settings.haptics],
  );

  /**
   * Deleting one row of a repeating task removes just that occurrence — losing
   * a whole series to a single tap would be a nasty surprise. The series itself
   * is deleted from the edit sheet, where the intent is explicit.
   */
  const removeTask = useCallback((id: string, date: string) => {
    const task = data.tasks.find(t => t.id === id);
    buzz('remove');
    if (task?.repeat) update(d => A.skipOccurrence(d, id, date), 'occurrence removed');
    else update(d => A.deleteTask(d, id), 'task deleted');
  }, [data.tasks, update, buzz]);

  const toggleTask = useCallback((id: string, date: string) => {
    buzz('success');
    update(d => A.toggleTask(d, id, date));
  }, [update, buzz]);

  const stopTimer = useCallback(() => {
    buzz('success');
    const at = Date.now();
    update(d => A.stopTimer(d, at), 'time logged');
  }, [update, buzz]);

  // Confirmations clear themselves; there is nothing to act on.
  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice(null), notice.action ? 7000 : 4000);
    return () => window.clearTimeout(t);
  }, [notice]);

  // The step-by-step tour shows on Home until it is finished or skipped. Replaying
  // it from settings just marks it unseen again.
  const tourShowing = store.ready && !data.settings.guideSeen && onHome && sheets.length === 0;
  const finishTour = useCallback(() => {
    updateQuiet(d => A.setSettings(d, { guideSeen: true }));
  }, [updateQuiet]);
  // Android's back button drives the same stack as the on-screen back arrow, then
  // leads home, and from there lets the OS close the app.
  useEffect(() => onHardwareBack(() => {
    // Back during the tour skips it, rather than navigating underneath it.
    if (tourShowing) { finishTour(); return true; }
    if (canPop) { pop(); return true; }
    if (tab !== 'home') { selectTab('home'); return true; }
    return false;
  }), [canPop, pop, tab, selectTab, tourShowing, finishTour]);

  // Mirror the tasks that want a reminder into the OS scheduler. Debounced
  // because this runs on every edit, and rescheduling is not free. Repeating
  // tasks are scheduled a month ahead; `today` in the deps rolls that window
  // forward each day the app is used.
  const { tasks, settings } = data;
  useEffect(() => {
    if (!store.ready) return;
    const t = window.setTimeout(() => {
      if (!settings.notifications) {
        void syncReminders([]);
        return;
      }
      void syncReminders(upcomingReminders(tasks, Date.now(), REMINDER_HORIZON_DAYS));
    }, 800);
    return () => window.clearTimeout(t);
  }, [tasks, settings.notifications, store.ready, today]);

  // Tapping a reminder opens the day it belongs to, with that task marked. It is
  // pushed on top of wherever you were, so back returns you there.
  useEffect(() => {
    if (!store.ready) return;
    return onReminderTap((taskId, date) => {
      setFocusTask(taskId);
      openDay(date);
    });
  }, [store.ready, openDay]);

  useEffect(() => {
    if (!focusTask) return;
    const t = window.setTimeout(() => setFocusTask(null), 6000);
    return () => window.clearTimeout(t);
  }, [focusTask]);

  const currentGoal = sheets.length ? data.goals.find(g => g.id === sheets[sheets.length - 1].param) ?? null : null;

  // Ask the browser not to clear the planner when it runs short of space. Firefox
  // is left out because there it opens a prompt nobody asked for.
  const hasThings = tasks.length > 0;
  useEffect(() => {
    if (!hasThings || !navigator.storage?.persist || navigator.userAgent.includes('Firefox')) return;
    void navigator.storage.persist().catch(() => false);
  }, [hasThings]);

  useOffline();

  // ---- keyboard --------------------------------------------------------
  const goToday = () => { pickDay(dayBeside ? today : null); setView(null); if (!onHome) selectTab('home'); };
  const onShortcut = (s: Shortcut): boolean => {
    if (typeof s === 'object') {
      const t = tabs[s.tab];
      if (t) selectTab(t);
      return !!t;
    }
    const calendar = dayBeside && (onHome || dayParam !== null) && data.settings.sections.calendar;
    const move = (days: number) => { if (!calendar) return false; pickDay(addDays(shownDay, days)); return true; };
    switch (s) {
      case 'add': openTaskSheet(null, onHome || dayParam ? shownDay : today); return true;
      case 'search': push(screen('search')); return true;
      case 'help': push(sheet('shortcuts')); return true;
      case 'today': goToday(); return true;
      case 'undo': if (!store.undo) return false; store.runUndo(); return true;
      case 'back': if (!canPop) return false; pop(); return true;
      case 'left': return move(-1);
      case 'right': return move(1);
      case 'up': return move(-7);
      case 'down': return move(7);
      case 'month': case 'week': if (!calendar) return false; setCalendarMode(s); return true;
    }
  };
  const searchOpen = nav.screen.name === 'search';
  useShortcuts(store.ready && side && sheets.length === 0 && !tourShowing && !searchOpen, onShortcut);

  // ---- where you are ---------------------------------------------------
  const openNoteTitle = nav.screen.name === 'note' ? data.lists.find(l => l.id === nav.screen.param)?.title : undefined;
  const pageTitle = dayParam ? prettyFull(dayParam) : openNoteTitle ?? PAGE_TITLE[nav.screen.name];
  useEffect(() => { document.title = pageTitle ? `${pageTitle} · appledhd` : 'appledhd'; }, [pageTitle]);

  // ---- loading ---------------------------------------------------------
  if (!store.ready) {
    return (
      <div style={{ position: 'absolute', inset: 0, background: WALL, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
        {store.problem?.kind === 'unavailable' && (
          <div role="alert" style={{ maxWidth: 380, padding: 20, borderRadius: 28, background: '#fff7f2', border: `3px solid ${INK}`, boxShadow: '5px 6px 0 rgba(80,26,18,.45)' }}>
            <h1 style={{ margin: '0 0 8px', fontFamily: FONT.display, fontWeight: 700, fontSize: 21, color: '#5a2f28' }}>your planner did not open</h1>
            <p style={{ margin: '0 0 14px', fontFamily: FONT.body, fontWeight: 700, fontSize: 15, lineHeight: 1.45, color: '#5a3f35' }}>
              this device did not answer when asked for your saved things. nothing has been changed or lost, so it is safe to try again.
            </p>
            <button type="button" onClick={store.retry} style={{ ...chipStyle(RED, '#fff6f0'), height: 46, padding: '0 18px', fontSize: 15 }}>try again</button>
          </div>
        )}
      </div>
    );
  }

  // ---- screens ---------------------------------------------------------

  const dayPage = (date: string, embedded: boolean) => (
    <DayScreen
      key={embedded ? 'beside' : 'page'}
      embedded={embedded}
      data={data}
      date={date}
      today={today}
      mark={cycleMap[date]}
      focusTaskId={focusTask}
      onToggleTask={toggleTask}
      onEditTask={id => openTaskSheet(id, date)}
      onDeleteTask={removeTask}
      onMoveTask={(id, dir) => { buzz(); update(d => A.moveTask(d, id, dir, date)); }}
      onChangeDate={d2 => { pickDay(d2); if (!embedded) replace(screen('day', d2)); }}
      onAddTask={() => openTaskSheet(null, date)}
      onQuickAdd={read => quickAdd(read, date)}
      onStartPeriod={() => {
        const there = data.periods.find(p => p.start === date);
        const id = uid();
        if (there) update(d => A.deletePeriod(d, there.id), 'period removed');
        else update(d => A.startPeriod(d, id, date, today), 'period logged');
      }}
      onEndPeriod={() => {
        const there = data.periods.find(p => p.end === date);
        if (there) update(d => ({ ...d, periods: d.periods.map(p => (p.id === there.id ? { ...p, end: null } : p)) }), 'end taken back');
        else update(d => A.endPeriod(d, date), 'period ended');
      }}
      onDeleteSpend={id => { buzz('remove'); update(d => A.deleteSpend(d, id), 'spend deleted'); }}
    />
  );

  const settingsBody = (
    <SettingsScreen
      data={data}
      onSet={patch => updateQuiet(d => A.setSettings(d, patch as Partial<Settings>))}
      onToggleSection={(k: SectionKey) => updateQuiet(d => A.toggleSection(d, k))}
      onExport={exportBackup}
      onImport={() => fileRef.current?.click()}
      onLoadSample={() => replaceAll(sampleData(data.settings), 'sample data loaded')}
      onResetAll={() => replaceAll({ ...emptyData(), settings: { ...data.settings, pinnedNote: null } }, 'everything erased')}
      onStartTour={() => { selectTab('home'); updateQuiet(d => A.setSettings(d, { guideSeen: false })); }}
      onShowShortcuts={() => push(sheet('shortcuts'))}
      streak={streak}
    />
  );

  const searchBody = (
    <SearchScreen
      data={data}
      today={today}
      onOpenDay={openDay}
      onEditTask={openTaskSheet}
      onOpenNote={id => push(screen('note', id))}
      onGoGoals={() => push(screen('goals'))}
      onGoBudget={() => push(screen('budget'))}
    />
  );

  const noteList = (current: string | null) => (
    <NotesScreen
      lists={data.lists}
      pinnedNote={data.settings.pinnedNote}
      today={today}
      current={current}
      onOpen={openNote}
      onNew={() => push(sheet('newNote'))}
      onDelete={id => {
        buzz('remove');
        update(d => A.deleteList(d, id), 'note deleted');
        if (nav.screen.name === 'note' && nav.screen.param === id) pop();
      }}
    />
  );

  // ---- a note, on its own page or beside the list ----------------------
  const noteOf = (id: string | undefined) => data.lists.find(l => l.id === id);
  // A wash of the note's own colour rather than the full tint: the page is mostly
  // text, and a saturated sheet would fight it.
  const noteColor = (id: string | undefined) => {
    const note = noteOf(id);
    return note ? `color-mix(in srgb, ${STICKY_TINT[note.color % STICKY_TINT.length]} 38%, #fffdf7)` : undefined;
  };

  const noteHeader = (id: string | undefined, onBack: (() => void) | undefined) => {
    const note = noteOf(id);
    if (!note) return <ScreenHeader title="note" tone="notes" onBack={onBack} />;
    return (
      <ScreenHeader
        title={note.title}
        subtitle="saves as you type"
        tone="notes"
        onBack={onBack}
        actions={(
                  <>
                    <IconButton
                      icon={data.settings.pinnedNote === note.id ? 'pinOff' : 'pin'}
                      label={data.settings.pinnedNote === note.id ? 'unpin from home' : 'pin to home'}
                      onClick={() => { buzz(); update(d => A.togglePinnedNote(d, note.id)); }}
                      bg={data.settings.pinnedNote === note.id ? TONE.notes.bg : '#fffdfa'}
                      color={TONE.notes.ink}
                    />
                    <IconButton icon="pencil" label={`rename ${note.title}`} onClick={() => push(sheet('renameNote', note.id))} bg={TONE.notes.bg} color={TONE.notes.ink} />
                    {note.kind === 'page' && (
                      <IconButton icon="download" label="save as image" onClick={() => exportNotePng(note)} bg={TONE.goals.bg} color={TONE.goals.ink} />
                    )}
                    <IconButton icon="trash" label={`delete ${note.title}`} onClick={() => { update(d => A.deleteList(d, note.id), 'note deleted'); if (nav.screen.name === 'note') pop(); }} bg="#ffd2cb" color="#8f2c20" />
                  </>
        )}
      />
    );
  };

  const noteBody = (id: string | undefined) => {
    const note = noteOf(id);
    // Reachable if a note is deleted from another surface while open. Say so
    // rather than rendering an empty page that reads as a broken app.
    if (!note) {
      return (
              <EmptyState
                title="this note is gone"
                hint="it may have been deleted"
                action={(
                  <button type="button" onClick={pop} style={{ ...chipStyle(TONE.notes.bg, TONE.notes.ink), height: 42, padding: '0 15px', fontSize: 14 }}>
                    back to the notepad
                  </button>
                )}
              />
      );
    }
    return (
      note.kind === 'board' ? (
              <BoardScreen
                key={note.id}
                note={note}
                onAdd={sid => update(d => A.addSticky(d, note.id, sid, '', note.stickies.length % 6))}
                onSetText={(sid, text) => update(d => A.updateSticky(d, note.id, sid, { text }))}
                onSetColor={(sid, color) => update(d => A.updateSticky(d, note.id, sid, { color }))}
                onDelete={sid => { buzz('remove'); update(d => A.deleteSticky(d, note.id, sid), 'sticky deleted'); }}
                onDiscard={sid => updateQuiet(d => A.deleteSticky(d, note.id, sid))}
                onMove={(sid, to) => update(d => A.moveSticky(d, note.id, sid, to))}
                onTick={() => buzz()}
              />
            ) : (
              <NoteScreen
                key={note.id}
                note={note}
                onSetText={v => update(d => A.setListText(d, note.id, v))}
                onSetChecked={c => update(d => A.setListChecked(d, note.id, c))}
                onSetContent={(t, c) => update(d => A.setListContent(d, note.id, t, c))}
                onSetColor={c => update(d => A.setListColor(d, note.id, c))}
                onClearTicked={(t, c) => { buzz('remove'); update(d => A.setListContent(d, note.id, t, c), 'ticked items cleared'); }}
                onTick={() => buzz('success')}
              />
            )
    );
  };

  /** The notepad as an open notebook: the list on the left, the chosen page on the right. */
  const notebook = (id: string | undefined) => {
    const latest = data.lists.slice().sort((a, b) => b.updatedAt - a.updatedAt)[0]?.id;
    const open = id ?? latest;
    return (
      <Screen
        paper
        paperColor={paper('notes')}
        header={<ScreenHeader title="notepad" subtitle="lists, boards and quick notes" tone="notes" badge={headerArt('notes')} />}
        split={open ? { width: 340, list: noteList(open), color: noteColor(open), header: noteHeader(open, undefined) } : undefined}
      >
        {open ? noteBody(open) : noteList(null)}
      </Screen>
    );
  };

  const renderScreen = (requested: ScreenName, param: string | undefined): ReactNode => {
    // A section switched off in Settings takes its screen with it, so you cannot
    // be left standing on one after hiding it.
    const gated = TAB_SECTION[requested as TabName];
    const name = (gated && !data.settings.sections[gated]) || (requested === 'day' && dayBeside) ? 'home' : requested;
    const back = canPop ? pop : undefined;

    switch (name) {
      case 'goals':
        return (
          <Screen paper paperColor={paper('goals')} header={<ScreenHeader title="extra goals" subtitle="hours you want to put in" tone="goals" onBack={back} badge={headerArt('goals')} />}>
            <GoalsScreen
              goals={data.goals}
              today={today}
              onAdd={() => push(sheet('editGoal'))}
              onEdit={id => push(sheet('editGoal', id))}
              onDelete={id => { buzz('remove'); update(d => A.deleteGoal(d, id), 'goal deleted') }}
              onNudge={(id, delta) => { buzz(); update(d => A.addGoalHours(d, id, today, delta)); }}
              onSetHours={id => push(sheet('logHours', id))}
              timer={data.timer}
              onArchive={(id, archived) => update(d => A.archiveGoal(d, id, archived))}
              onStartTimer={id => { buzz(); const at = Date.now(); update(d => A.startTimer(d, id, at)); }}
              onStopTimer={stopTimer}
            />
          </Screen>
        );

      case 'cycle':
        return (
          <Screen paper paperColor={paper('cycle')} header={<ScreenHeader title="menstrual cycle" subtitle={cycle.estimated ? `averaging ${cycle.length} days` : cycle.lastStart ? `counting on ${cycle.length} days` : 'log a period to start'} tone="cycle" onBack={back} badge={headerArt('cycle')} />}>
            <CycleScreen
              periods={data.periods}
              cycleLength={data.settings.cycleLength}
              today={today}
              onAdd={() => push(sheet('logPeriod'))}
              onEdit={id => push(sheet('logPeriod', id))}
              onDelete={id => { buzz('remove'); update(d => A.deletePeriod(d, id), 'period deleted') }}
              onEndOngoing={() => update(d => A.endPeriod(d, today))}
              onSetLength={n => update(d => A.setSettings(d, { cycleLength: n }))}
            />
          </Screen>
        );

      case 'budget':
        return (
          <Screen paper paperColor={paper('budget')} header={<ScreenHeader title="budget planner" subtitle="spend within what you set" tone="budget" onBack={back} badge={headerArt('budget')} actions={<ArtButton slot="settings" label="budget settings" size={36} onClick={() => push(sheet('budgetSettings'))} />} />}>
            <BudgetScreen
              data={data}
              today={today}
              viewScope={viewScope}
              calc={calc}
              spendLabel={spendLabel}
              noteDraft={noteDraft}
              onSetViewScope={setViewScope}
              onPressCalc={ch => setCalc(c => (c + ch).slice(0, 40))}
              onClearCalc={() => setCalc('')}
              onBackspaceCalc={() => setCalc(c => c.slice(0, -1))}
              onSetSpendLabel={setSpendLabel}
              onLogSpend={() => {
                const v = calcTotal(calc);
                if (v) { buzz('success'); update(d => A.logSpend(d, uid(), today, v, spendLabel)); }
                setCalc('');
                setSpendLabel('');
              }}
              onDeleteSpend={id => { buzz('remove'); update(d => A.deleteSpend(d, id), 'spend deleted') }}
              onSetNoteDraft={setNoteDraft}
              onAddNote={() => { if (noteDraft.trim()) update(d => A.addBudgetNote(d, uid(), noteDraft, today)); setNoteDraft(''); }}
              onToggleNote={id => { buzz('success'); update(d => A.toggleBudgetNote(d, id)); }}
              onDeleteNote={id => { buzz('remove'); update(d => A.deleteBudgetNote(d, id), 'note deleted') }}
              onClearDoneNotes={() => { buzz('remove'); update(d => A.clearDoneBudgetNotes(d), 'finished notes cleared'); }}
              onOpenSettings={() => push(sheet('budgetSettings'))}
              onReset={() => {
                buzz('remove');
                const r = scopeRange(viewScope, today, data.settings.weekStart);
                update(d => A.clearSpends(d, r.from, r.to), 'spending cleared');
              }}
            />
          </Screen>
        );

      case 'notes':
        return noteBeside ? notebook(undefined) : (
          <Screen paper paperColor={paper('notes')} header={<ScreenHeader title="notepad" subtitle="lists, boards and quick notes" tone="notes" onBack={back} badge={headerArt('notes')} />}>
            {noteList(null)}
          </Screen>
        );

      case 'note':
        return noteBeside ? notebook(param) : <Screen paper paperColor={noteColor(param)} header={noteHeader(param, pop)}>{noteBody(param)}</Screen>;

      case 'day': {
        const date = param ?? today;
        return (
          <Screen
            paper
            measure={720}
            paperColor={paper('today')}
            header={<ScreenHeader title={date === today ? `today · ${prettyFull(date)}` : prettyFull(date)} subtitle="everything on this day" tone="today" onBack={back} badge={headerArt('today')} />}
          >
            {dayPage(date, false)}
          </Screen>
        );
      }

      case 'search':
        return <Screen paper header={<ScreenHeader title="search" onBack={back} />}>{searchBody}</Screen>;

      case 'settings':
        return <Screen paper header={<ScreenHeader title="settings" onBack={back} badge={headerArt('settings')} />}>{settingsBody}</Screen>;

      default:
        return (
          <HomeScreen
            data={data}
            today={today}
            nowMs={now}
            view={view}
            selected={dayBeside ? shownDay : selected}
            calendarMode={calendarMode}
            cycleMap={cycleMap}
            streak={streak}
            dayPage={dayPage(shownDay, true)}
            onChangeView={setView}
            onChangeCalendarMode={setCalendarMode}
            // Beside the month the page always turns with the day; on a phone a peek at the 1st leaves it be.
            onSelectDate={dayBeside ? pickDay : setSelected}
            onToday={() => { pickDay(today); setView(null); }}
            onToggleTask={toggleTask}
            onEditTask={openTaskSheet}
            onDeleteTask={removeTask}
            onAddTask={date => openTaskSheet(null, date)}
            onMoveTaskToDay={(id, from, to) => {
              const newId = uid();
              update(d => A.moveTaskToDay(d, id, from, to, newId), `moved to ${relativeDay(to, today)}`);
            }}
            onBringToToday={ids => { buzz('success'); update(d => A.bringTasksTo(d, ids, today), ids.length === 1 ? 'moved to today' : `${ids.length} moved to today`); }}
            onOpenDay={openDay}
            onOpenNote={openNote}
            onTickPinned={lineIndex => {
              const id = data.settings.pinnedNote;
              const pinned = data.lists.find(l => l.id === id);
              if (!id || !pinned) return;
              buzz('success');
              const next = toggleChecked(pinned.checked, lineIndex);
              update(d => A.setListChecked(d, id, next));
            }}
            onOpenSettings={() => push(screen('settings'))}
            onOpenSearch={() => push(screen('search'))}
            onToggleSection={k => updateQuiet(d => A.toggleCollapsed(d, k))}
            onGo={t => push(screen(t))}
          />
        );
    }
  };

  // Search is a page on a phone and a box over the page you were on elsewhere.
  const searchBox = side && searchOpen;
  const shown = searchBox ? nav.under : nav.screen;
  const showTabs = !side && nav.screen.name !== 'note' && nav.screen.name !== 'settings';
  const timedGoal = data.timer ? data.goals.find(g => g.id === data.timer?.goalId) : undefined;

  // One message at a time, the most pressing first.
  const toast: (Notice & { onDismiss: () => void }) | null = store.undo
    ? { message: store.undo.label, action: { label: 'undo', run: () => { buzz('success'); store.runUndo(); } }, onDismiss: store.dismissUndo }
    : store.problem?.kind === 'broken'
      ? {
        message: 'your saved planner could not be read, so this one is empty. the old copy is kept: save it as a file and it may still be rescued.',
        action: {
          label: 'save it',
          run: () => {
            const raw = store.problem?.kind === 'broken' ? store.problem.raw : '';
            void saveFile(`appledhd-unreadable-${today}.json`, raw, 'application/json', 'utf8').then(r => announceSaved(r, 'old copy'), () => saveFailed('old copy'));
            store.dismissProblem();
          },
        },
        onDismiss: store.dismissProblem,
      }
      : store.problem?.kind === 'unsaved'
        ? { message: 'your last change could not be saved. this device may be out of space.', action: { label: 'back up', run: exportBackup }, onDismiss: store.dismissProblem }
        : notice
          ? { ...notice, onDismiss: () => setNotice(null) }
          : !warned && hasThings && storageIsEphemeral()
            ? { message: 'this browser will not keep anything after you close it. private browsing, perhaps?', action: { label: 'back up', run: () => { setWarned(true); exportBackup(); } }, onDismiss: () => setWarned(true) }
            : null;

  return (
    <LayoutContext.Provider value={layout}>
      <div data-side={side || undefined} data-layout={layout.mode} style={{ position: 'relative', width: '100%', height: '100%', overflow: 'hidden', background: WALL, display: 'flex' }}>
        <ArtworkLayer artworkUrl={data.settings.artworkUrl} enabled={data.settings.artworkEnabled} />

        {side && (
          <SideNav
            tabs={tabs}
            active={searchOpen ? 'search' : nav.screen.name === 'settings' ? 'settings' : tab}
            streak={data.settings.streak ? streak : null}
            artwork={data.settings.artworkEnabled}
            timer={data.timer && timedGoal && (
              <TimerChip timer={data.timer} name={timedGoal.name} words={layout.labels} onStop={stopTimer} onOpen={() => selectTab('goals')} />
            )}
            onSelect={selectTab}
            onAdd={() => openTaskSheet(null, onHome || dayParam ? shownDay : today)}
            onSearch={() => push(screen('search'))}
            onSettings={() => push(screen('settings'))}
          />
        )}

        <div style={{ position: 'relative', flex: 1, minWidth: 0 }}>{renderScreen(shown.name, shown.param)}</div>

        {showTabs && (
          <TabBar
            tabs={tabs}
            active={tab}
            onSelect={selectTab}
            trailing={<Fab onClick={() => openTaskSheet(null, dayParam ?? (onHome ? shownDay : today))} />}
          />
        )}

        {searchBox && <Sheet onClose={pop} title="search" top width={620} badge={headerArt('search')}>{searchBody}</Sheet>}

        {toast && !tourShowing && <Toast message={toast.message} actionLabel={toast.action?.label} onAction={toast.action ? () => { toast.action?.run(); if (toast.message === notice?.message) setNotice(null); } : undefined} onDismiss={toast.onDismiss} />}

      {/* Sheets, rendered from the nav stack so back dismisses them. */}
      {sheets.map((s, i) => {
        const key = `${s.name}-${s.param ?? ''}-${i}`;
        switch (s.name) {
          case 'addTask':
            return (
              <TaskSheet
                key={key}
                today={today}
                draft={draft}
                editing={!!draft.id}
                onClose={pop}
                onChange={patch => setDraft(prev => ({ ...prev, ...patch }))}
                onSave={saveTask}
                onDelete={draft.id ? () => { update(d => A.deleteTask(d, draft.id as string), 'task deleted'); pop(); } : undefined}
              />
            );
          case 'editGoal':
            return (
              <GoalSheet
                key={key}
                goal={currentGoal}
                today={today}
                onClose={pop}
                onSave={(nm, hrs, days) => {
                  update(d => (currentGoal ? A.updateGoal(d, currentGoal.id, { name: nm, perDay: hrs, targetD: days }) : A.addGoal(d, uid(), nm, hrs, days, today)));
                  pop();
                }}
                onDelete={currentGoal ? () => { update(d => A.deleteGoal(d, currentGoal.id), 'goal deleted'); pop(); } : undefined}
              />
            );
          case 'logHours':
            return currentGoal ? (
              <HoursSheet
                key={key}
                goal={currentGoal}
                today={today}
                onClose={pop}
                onSave={hrs => { update(d => A.setGoalHours(d, currentGoal.id, today, hrs)); pop(); }}
              />
            ) : null;
          case 'budgetSettings':
            return (
              <BudgetSettingsSheet
                key={key}
                today={today}
                scope={data.budget.scope}
                amount={data.budget.amount}
                saving={data.budget.saving}
                currency={data.settings.currency}
                onClose={pop}
                onSave={(sc, amt, sav) => { update(d => A.setBudget(d, sc, amt, sav)); setViewScope(sc); pop(); }}
              />
            );
          case 'newNote':
            return (
              <NoteNameSheet
                key={key}
                onClose={pop}
                onSave={(title, kind) => {
                  const newId = uid();
                  // Cycle the palette so a new note is not always the same colour.
                  update(d => A.addList(d, newId, title, kind, d.lists.length % STICKY_TINT.length));
                  // Swap this sheet for the note screen rather than pop-then-push:
                  // pop goes through history.back(), which lands asynchronously and
                  // would race the push.
                  replace(screen('note', newId));
                }}
              />
            );

          case 'renameNote': {
            const target = data.lists.find(l => l.id === s.param);
            if (!target) return null;
            return (
              <NoteNameSheet
                key={key}
                initial={target.title}
                onClose={pop}
                onSave={title => { update(d => A.renameList(d, target.id, title)); pop(); }}
              />
            );
          }
          case 'logPeriod': {
            const editing = data.periods.find(p => p.id === s.param) ?? null;
            return (
              <PeriodSheet
                key={key}
                period={editing}
                today={today}
                onClose={pop}
                onSave={(start, end) => {
                  const id = editing?.id ?? uid();
                  update(d => A.logPeriod(d, id, start, end, today));
                  pop();
                }}
                onDelete={editing ? () => { update(d => A.deletePeriod(d, editing.id), 'period deleted'); pop(); } : undefined}
              />
            );
          }
          case 'shortcuts':
            return <ShortcutsSheet key={key} onClose={pop} />;
          default:
            return null;
        }
      })}

      {tourShowing && (
        <Tour
          onClose={finishTour}
          onAddFirst={() => { finishTour(); openTaskSheet(null, today); }}
        />
      )}

      <input
        ref={fileRef}
        type="file"
        accept="application/json,.json"
        onChange={e => { const f = e.target.files?.[0]; if (f) importBackup(f); e.target.value = ''; }}
        style={{ display: 'none' }}
        aria-hidden="true"
        tabIndex={-1}
      />
      </div>
    </LayoutContext.Provider>
  );
}
