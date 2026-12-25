'use client';

import { useEffect, useState, type CSSProperties } from 'react';
import type { Shared } from '@/hooks/useCloud';
import { useLayout } from '@/hooks/useLayout';
import { EDGE, FONT, INK } from '@/lib/constants';
import { DOW_LONG, DOW_SHORT, howLong } from '@/lib/date';
import type { StreakInfo } from '@/lib/logic';
import { allowExactReminders, exactRemindersAllowed, onAppResume } from '@/lib/native';
import { canScheduleReminders, canVibrate, hasFinePointer } from '@/lib/platform';
import { storageIsEphemeral } from '@/lib/storage';
import { chipStyle, fieldInputCompact, panel } from '@/lib/style';
import { type Look, PICKED_TABS, SECTION_KEYS, SECTION_LABEL, type BestTime, type PersistedData, type PickedTab, type SectionKey, type Settings, type WeekStart } from '@/lib/types';
import { Icon, type IconName } from '../icons/Icon';
import { Sticker, type StickerName } from '../icons/Stickers';
import { Key } from '../SideNav';
import { Flame, flameStateOf } from '../streak/Flame';
import { Dropdown, RowBadge, SectionLabel, SettingGroup, SettingRow, Switch } from '../ui/primitives';
import { TimeField } from '../ui/pickers';

/** The transparency slider tops out here, matching the least-opaque a card is allowed to go. */
const MAX_TRANSPARENCY = 60;

const WEEK_START_OPTIONS = DOW_LONG.map((day, i) => ({ value: i, label: day }));

const LIMITS = [60, 120, 180, 240, 360].map(value => ({ value, label: howLong(value) }));
const BEST: (BestTime | null)[] = [null, 'morning', 'afternoon', 'evening'];
const BEST_OPTIONS = BEST.map((t, value) => ({ value, label: t ? `${t}s` : 'no preference' }));
const REMIND = [
  { value: -1, label: 'none' },
  { value: 0, label: 'at the time' },
  { value: 5, label: '5 min before' },
  { value: 10, label: '10 min before' },
  { value: 30, label: '30 min before' },
  { value: 60, label: '1 hour before' },
];

/** How far ahead the home "upcoming" list is allowed to look. */
const UPCOMING_OPTIONS: { value: number; label: string }[] = [
  { value: 7, label: '7 days' },
  { value: 14, label: '2 weeks' },
  { value: 30, label: '30 days' },
  { value: 60, label: '2 months' },
];

interface Props {
  data: PersistedData;
  onSet: (patch: Partial<Settings>) => void;
  onToggleSection: (key: SectionKey) => void;
  onExport: () => void;
  onImport: () => void;
  onLoadSample: () => void;
  onResetAll: () => void;
  onStartTour: () => void;
  onShowShortcuts: () => void;
  streak: StreakInfo;
  cloud: Shared;
  now: number;
}

const CURRENCIES: { sign: string; name: string; coin: StickerName }[] = [
  { sign: '৳', name: 'taka', coin: 'taka' }, { sign: '₹', name: 'indian rupee', coin: 'rupee' }, { sign: '$', name: 'dollar', coin: 'dollar' }, { sign: '€', name: 'euro', coin: 'euro' },
  { sign: '£', name: 'pound', coin: 'pound' }, { sign: '¥', name: 'yen or yuan', coin: 'yen' }, { sign: '₦', name: 'naira', coin: 'naira' }, { sign: '₨', name: 'rupee', coin: 'rs' },
];

export function SettingsScreen({ data, onSet, onToggleSection, onExport, onImport, onLoadSample, onResetAll, onStartTour, onShowShortcuts, streak, cloud, now }: Props) {
  const { side } = useLayout();
  const full = data.tasks.length + data.goals.length + data.lists.length + data.periods.length + data.spends.length + data.budgetNotes.length > 0;
  const s = data.settings;
  // Framed as transparency, not solidity: dragging the slider up makes cards
  // MORE see-through, so the displayed number is the inverse of the stored
  // opacity. cardOpacity is clamped to a 0.4 floor, so 60% is as transparent
  // as a card can go — past that, body text over busy artwork stopped reading.
  const transparencyPct = Math.round((1 - s.cardOpacity) * 100);

  // Re-checked on return, since the fix happens in Android's own settings screen.
  const [exactOk, setExactOk] = useState(true);
  useEffect(() => {
    const check = () => { void exactRemindersAllowed().then(setExactOk); };
    check();
    return onAppResume(check);
  }, []);
  const fixExact = () => { void allowExactReminders().then(setExactOk); };

  const about = (
    <>
      <SectionLabel>what you use</SectionLabel>
      <p style={note}>hide what you do not use. it leaves home and the menu, and nothing in it is deleted.</p>
      <SettingGroup>
        {SECTION_KEYS.map(key => (
          <SettingRow
            key={key}
            title={SECTION_LABEL[key]}
            trailing={<Switch on={s.sections[key]} onChange={() => onToggleSection(key)} label={`show ${SECTION_LABEL[key]}`} />}
          />
        ))}
        <SettingRow
          title="daily streak"
          hint={s.streak
            ? `${streak.current} ${streak.current === 1 ? 'day' : 'days'} · best ${streak.best}. a day off now and then does not end it`
            : 'your days are still counted'}
          leading={<Flame size={20} state={s.streak ? flameStateOf(streak.current, streak.activeToday) : 'out'} />}
          trailing={<Switch on={s.streak} onChange={v => onSet({ streak: v })} label="daily streak" />}
        />
      </SettingGroup>

      <SectionLabel>help</SectionLabel>
      <SettingGroup>
        <SettingRow
          title="take the tour again"
          hint="a quick walk around the app, one step at a time"
          onClick={onStartTour}
          trailing={<RowBadge icon="info" bg="var(--soft)" color="var(--muted)" />}
        />
        {side && hasFinePointer() && (
          <SettingRow
            title="keyboard shortcuts"
            hint="press ? anywhere to see them"
            onClick={onShowShortcuts}
            trailing={<Key>?</Key>}
          />
        )}
        {side && hasFinePointer() && (
          <SettingRow
            title="show the keys in the menu"
            hint="a small key next to each page. the keys work either way"
            trailing={<Switch on={s.showKeys} onChange={v => onSet({ showKeys: v })} label="show the keys in the menu" />}
          />
        )}
      </SettingGroup>
    </>
  );
  /** Taking a third page lets go of the one picked first, so there are always two. */
  const pickTab = (t: PickedTab) => { if (!s.tabs.includes(t)) onSet({ tabs: [...s.tabs, t].slice(-2) }); };
  const time = (key: 'dayStart' | 'dayEnd', label: string) => (
    <TimeField
      label={label} value={s[key]} style={{ width: 136, height: 44, flex: 'none' }}
      // A day has to last a while: a start after its end would leave nothing to plan in.
      onChange={v => { if (v && (key === 'dayStart' ? v < s.dayEnd : v > s.dayStart)) onSet({ [key]: v }); }}
    />
  );
  const rest = (
    <>
      <SectionLabel>your day</SectionLabel>
      <p style={note}>used when the app looks for free time. it only ever suggests.</p>
      <SettingGroup>
        <SettingRow title="starts at" trailing={time('dayStart', 'your day starts at')} />
        <SettingRow title="ends at" trailing={time('dayEnd', 'your day ends at')} />
        <SettingRow title="planned work a day" hint="no day gets more than this" trailing={<Dropdown value={s.dailyLimit} options={LIMITS.some(l => l.value === s.dailyLimit) ? LIMITS : [...LIMITS, { value: s.dailyLimit, label: howLong(s.dailyLimit) }]} onChange={v => onSet({ dailyLimit: v })} label="planned work a day, at most" />} />
        <SettingRow title="easiest to focus" trailing={<Dropdown value={BEST.indexOf(s.bestTime)} options={BEST_OPTIONS} onChange={v => onSet({ bestTime: BEST[v] })} label="when it is easiest to focus" />} />
        <div style={{ padding: '11px 13px 13px' }}>
          <div style={{ ...rowTitle, marginBottom: 8 }}>rest days</div>
          <div role="group" aria-label="rest days" style={{ display: 'grid', gridTemplateColumns: 'repeat(7,minmax(0,1fr))', gap: 5 }}>
            {Array.from({ length: 7 }, (_, i) => (i + s.weekStart) % 7).map(d => {
              const on = s.restDays.includes(d);
              return <button key={d} type="button" aria-pressed={on} aria-label={DOW_LONG[d]} onClick={() => onSet({ restDays: on ? s.restDays.filter(x => x !== d) : [...s.restDays, d].sort() })} style={{ ...chipStyle(on ? 'var(--mild-soft)' : 'var(--paper)', on ? 'var(--mild-ink)' : 'var(--muted)'), justifyContent: 'center', height: 42, padding: 0, fontSize: 13 }}>{DOW_SHORT[d]}</button>;
            })}
          </div>
        </div>
      </SettingGroup>

      {!side && (
        <>
          <SectionLabel>your menu</SectionLabel>
          <p style={note}>today and the calendar are always there. pick two more, the rest wait under more.</p>
          <div role="group" aria-label="pages in the menu" style={{ display: 'grid', gridTemplateColumns: 'repeat(2,minmax(0,1fr))', gap: 8, marginBottom: 20 }}>
            {PICKED_TABS.filter(t => s.sections[t]).map(t => {
              const on = s.tabs.includes(t);
              return <button key={t} type="button" aria-pressed={on} onClick={() => pickTab(t)} style={{ ...chipStyle(on ? 'var(--accent-soft)' : 'var(--paper)', on ? 'var(--accent-ink)' : 'var(--muted)'), justifyContent: 'center', height: 46, fontSize: 14.5 }}>{on && <Icon name="check" size={13} strokeWidth={3.2} />}{t}</button>;
            })}
          </div>
        </>
      )}

      <SectionLabel>look</SectionLabel>
      <SettingGroup>
        <div style={{ padding: '12px 14px 14px' }}>
          <div style={{ ...rowTitle, marginBottom: 9 }}>colours</div>
          <div role="group" aria-label="colours" style={{ display: 'grid', gridTemplateColumns: 'repeat(3,minmax(0,1fr))', gap: 9 }}>
            {LOOKS.map(l => <Swatch key={l} look={l} on={s.look === l} onPick={() => onSet({ look: l })} />)}
          </div>
        </div>
        <div style={{ padding: '11px 13px 9px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 4 }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={rowTitle}>see-through cards</div>
              <div style={{ ...note, fontSize: 14.5, margin: 0 }}>higher lets more of the wall show through</div>
            </div>
            <span style={chipStyle('var(--sunk)', 'var(--muted)')}>{transparencyPct}%</span>
          </div>
          <input
            type="range"
            className="ap-slider"
            min={0}
            max={MAX_TRANSPARENCY}
            step={2}
            value={transparencyPct}
            onChange={e => onSet({ cardOpacity: 1 - Number(e.target.value) / 100 })}
            aria-label="transparency"
            style={{ '--pct': `${(transparencyPct / MAX_TRANSPARENCY) * 100}%` } as CSSProperties}
          />
        </div>
        <SettingRow
          title="show artwork"
          hint="turn off for a plain painted background"
          trailing={<Switch on={s.artworkEnabled} onChange={v => onSet({ artworkEnabled: v })} label="show artwork" />}
        />
        <SettingRow
          title="week starts on"
          hint="calendars and weekly totals follow this"
          trailing={
            <Dropdown
              value={s.weekStart}
              options={WEEK_START_OPTIONS}
              onChange={v => onSet({ weekStart: v as WeekStart })}
              label="week starts on"
            />
          }
        />
      </SettingGroup>

      <SectionLabel>upcoming</SectionLabel>
      <div style={{ ...panel('var(--paper)'), marginBottom: 20 }}>
        <div style={{ fontFamily: FONT.body, fontWeight: 800, fontSize: 15, color: 'var(--text)' }}>show tasks due within</div>
        <div style={{ fontFamily: FONT.hand, fontWeight: 400, fontSize: 14.5, color: 'var(--muted)', marginBottom: 9 }}>
          how far ahead the upcoming list on home looks
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7 }}>
          {UPCOMING_OPTIONS.map(opt => (
            <button
              key={opt.value}
              type="button"
              onClick={() => onSet({ upcomingDays: opt.value })}
              aria-pressed={s.upcomingDays === opt.value}
              style={{ ...chipStyle(s.upcomingDays === opt.value ? 'var(--imp-soft)' : 'var(--sunk)', s.upcomingDays === opt.value ? 'var(--imp-ink)' : 'var(--muted)'), height: 42, padding: '0 14px', fontSize: 13.5 }}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <SectionLabel>money</SectionLabel>
      <div style={{ ...panel('var(--paper)'), marginBottom: 20 }}>
        <div style={{ fontFamily: FONT.body, fontWeight: 800, fontSize: 15, color: 'var(--text)', marginBottom: 9 }}>currency</div>
        <div role="group" aria-label="currency" style={{ display: 'grid', gridTemplateColumns: `repeat(${side ? 8 : 4},minmax(0,1fr))`, justifyItems: 'center', gap: side ? 0 : 6, margin: side ? '0 -6px 12px' : '0 0 12px' }}>
          {CURRENCIES.map(c => (
            <button
              key={c.sign}
              type="button"
              onClick={() => onSet({ currency: c.sign })}
              aria-pressed={s.currency === c.sign}
              aria-label={c.name}
              title={c.name}
              style={{
                width: 56, height: 56, padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: 17,
                border: s.currency === c.sign ? `2.5px solid ${INK}` : '2.5px solid transparent',
                background: s.currency === c.sign ? 'var(--accent-soft)' : 'transparent',
              }}
            >
              <Sticker name={c.coin} size={46} />
            </button>
          ))}
        </div>
        <label style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <span style={{ flex: 1, fontFamily: FONT.hand, fontSize: 15.5, color: 'var(--muted)' }}>not here? type your own</span>
        <input
          value={s.currency}
          onChange={e => onSet({ currency: e.target.value.slice(0, 3) })}
          aria-label="custom currency symbol"
          style={{ ...fieldInputCompact, width: 92, textAlign: 'center', fontSize: 17 }}
        />
        </label>
      </div>

      {(canScheduleReminders() || canVibrate()) && (
        <>
          <SectionLabel>alerts</SectionLabel>
          <SettingGroup>
            {canScheduleReminders() && (
              <SettingRow
                title="task reminders"
                hint="only fires for tasks you give a reminder to"
                trailing={<Switch on={s.notifications} onChange={v => onSet({ notifications: v })} label="task reminders" />}
              />
            )}
            {canScheduleReminders() && s.notifications && (
              <SettingRow title="usual reminder" hint="what a new task with a time starts with" trailing={<Dropdown value={s.remindBy ?? -1} options={REMIND.some(r => r.value === (s.remindBy ?? -1)) ? REMIND : [...REMIND, { value: s.remindBy as number, label: `${s.remindBy} min before` }]} onChange={v => onSet({ remindBy: v === -1 ? null : v })} label="usual reminder" />} />
            )}
            {canScheduleReminders() && s.notifications && !exactOk && (
              <SettingRow
                title="reminders on the dot"
                hint="android is letting reminders run a few minutes late. tap to allow exact timing."
                onClick={fixExact}
                trailing={<RowBadge icon="clock" bg="var(--imp-soft)" color="var(--imp-ink)" />}
              />
            )}
            {canVibrate() && (
              <SettingRow
                title="haptics"
                hint="a small tap when you tick something off"
                trailing={<Switch on={s.haptics} onChange={v => onSet({ haptics: v })} label="haptics" />}
              />
            )}
          </SettingGroup>
        </>
      )}

    </>
  );
  const safety = (
    <>
      <SectionLabel>your data</SectionLabel>
      <div style={{ fontFamily: FONT.hand, fontWeight: 400, fontSize: 15.5, color: 'var(--muted)', marginTop: -4, marginBottom: 10 }}>
        {cloud.on ? 'AppleDHD keeps everything on this device, and a copy in your own google drive. nobody else gets it.' : 'AppleDHD keeps everything on this device and sends it nowhere. keep a backup somewhere safe.'}
      </div>

      {/* Private browsing and blocked site data mean nothing survives the tab
          closing. For an app whose only asset is the user's own records, that
          has to be said out loud rather than discovered later. */}
      {storageIsEphemeral() && (
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, padding: '12px 13px', borderRadius: 18, background: 'var(--accent-soft)', border: `2px solid ${EDGE}`, marginBottom: 12 }}>
          <span style={{ flex: 'none', color: 'var(--accent-ink)', marginTop: 1 }}><Icon name="info" size={18} strokeWidth={2.6} /></span>
          <div>
            <div style={{ fontFamily: FONT.body, fontWeight: 800, fontSize: 14.5, lineHeight: 1.3, color: 'var(--accent-ink)' }}>
              this device is not saving anything
            </div>
            <div style={{ fontFamily: FONT.hand, fontWeight: 400, fontSize: 15, lineHeight: 1.3, color: 'var(--accent-ink)' }}>
              private browsing, or site data is blocked. everything will be gone when you close the app, so back it up first.
            </div>
          </div>
        </div>
      )}
      <SettingGroup>
        <SettingRow
          title="back up to a file"
          hint="saves every task, goal, note and record"
          onClick={onExport}
          trailing={<RowBadge icon="download" bg="var(--mild-soft)" color="var(--mild-ink)" />}
        />
        <ConfirmRow
          title="restore from a backup"
          hint="replaces what is on this device"
          all={cloud.on}
          ask={full}
          onConfirm={onImport}
          badge={{ icon: 'upload', bg: 'var(--budget-soft)', color: 'var(--budget-ink)' }}
        />
        <ConfirmRow
          title="load sample data"
          hint="fills the app with an example week to explore"
          all={cloud.on}
          ask={full}
          onConfirm={onLoadSample}
          badge={{ icon: 'refresh', bg: 'var(--imp-soft)', color: 'var(--imp-ink)' }}
        />
      </SettingGroup>

      <EraseButton onConfirm={onResetAll} all={cloud.on} />
      <div style={{ fontFamily: FONT.hand, fontWeight: 400, fontSize: 14.5, color: 'var(--muted)', textAlign: 'center', marginTop: 10 }}>
        AppleDHD · your planner, on your device
      </div>
    </>
  );

  const shared = cloud.can ? <Together cloud={cloud} now={now} /> : null;

  if (!side) return <>{shared}{about}{rest}{safety}</>;
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) minmax(0,1fr)', gap: 28, alignItems: 'start', maxWidth: 1040, margin: '0 auto' }}>
      <div>{shared}{about}{safety}</div>
      <div>{rest}</div>
    </div>
  );
}

const note: CSSProperties = { margin: '-4px 0 10px', fontFamily: FONT.hand, fontSize: 15.5, lineHeight: 1.3, color: 'var(--muted)' };
const rowTitle: CSSProperties = { fontFamily: FONT.body, fontWeight: 800, fontSize: 15, lineHeight: 1.3, color: 'var(--text)' };

/** Asks once more before going ahead, in place: the second tap has to come within a few seconds. */
function useSecondTap(ask: boolean, run: () => void) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const t = window.setTimeout(() => setArmed(false), 5000);
    return () => window.clearTimeout(t);
  }, [armed]);
  const tap = () => {
    if (ask && !armed) { setArmed(true); return; }
    setArmed(false);
    run();
  };
  return { armed, tap };
}

/** Whether the devices share a planner, and what can be done about it. */
function Together({ cloud: c, now }: { cloud: Shared; now: number }) {
  const { armed, tap } = useSecondTap(true, c.remove);
  const ago = (t: number) => {
    const m = Math.floor((now - t) / 60000), many = (n: number, what: string) => `${n} ${what}${n === 1 ? '' : 's'} ago`;
    return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? many(Math.floor(m / 60), 'hour') : many(Math.floor(m / 1440), 'day');
  };
  const chip = (text: string, act: () => void, main = false) => (
    <button type="button" onClick={act} style={{ ...chipStyle(main ? 'var(--accent)' : 'var(--soft)', main ? 'var(--on-accent)' : 'var(--muted)'), flex: 'none', height: 42, padding: '0 14px', fontSize: 13.5 }}>{text}</button>
  );
  const bad = c.at === 'failed';
  return (
    <>
      <SectionLabel>your devices</SectionLabel>
      <p style={note}>{c.on
        ? 'what you change on one is on the others a moment later. it goes through your own google drive, in a folder only AppleDHD can open.'
        : 'sign in with google on each of them, and they share one planner. it is kept in your own google drive, in a folder only AppleDHD can open.'}</p>
      <SettingGroup>
        {!c.on ? (
          <SettingRow title="not signed in" hint={c.why || 'your planner is only on this device'} trailing={chip('sign in with google', c.signIn, true)} />
        ) : (
          <>
            <SettingRow
              title={c.email || 'your google account'}
              hint={c.at === 'busy' ? 'syncing now' : bad ? c.why : `up to date${c.last ? `, ${ago(c.last)}` : ''}`}
              leading={<RowBadge icon="check" bg={bad ? 'var(--soft)' : 'var(--mild-soft)'} color={bad ? 'var(--muted)' : 'var(--mild-ink)'} />}
              trailing={chip('sync now', c.look)}
            />
            {c.devices.map(d => <SettingRow key={d.id} title={d.name} hint={d.here ? 'this device' : `last wrote something ${ago(d.seen)}`} />)}
            <SettingRow title="sign out on this device" hint="your planner stays here, and on your other devices" onClick={c.signOut} trailing={<RowBadge icon="undo" bg="var(--soft)" color="var(--muted)" />} />
            <SettingRow title={armed ? 'tap again to delete it' : 'delete the copy in google drive'} hint={armed ? 'all your devices stop syncing. each keeps the planner it has' : 'for when you want to stop syncing altogether'} onClick={tap} trailing={<RowBadge icon="trash" bg="var(--vimp-soft)" color="var(--vimp-ink)" />} />
          </>
        )}
      </SettingGroup>
    </>
  );
}

function ConfirmRow({ title, hint, all, ask, onConfirm, badge }: { title: string; hint: string; all: boolean; ask: boolean; onConfirm: () => void; badge: { icon: IconName; bg: string; color: string } }) {
  const { armed, tap } = useSecondTap(ask, onConfirm);
  return (
    <SettingRow
      title={armed ? 'tap again to go ahead' : title}
      hint={armed ? (all ? 'it takes the place of what you have now, on every device' : 'it takes the place of everything you have now') : hint}
      onClick={tap}
      trailing={<RowBadge {...badge} />}
    />
  );
}

function EraseButton({ onConfirm, all }: { onConfirm: () => void; all: boolean }) {
  const { armed, tap } = useSecondTap(true, onConfirm);
  return (
    <button
      type="button"
      onClick={tap}
      style={{
        display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
        width: '100%', height: 52, borderRadius: 18,
        background: armed ? 'var(--vimp-ink)' : 'var(--vimp-soft)', border: `2px solid ${EDGE}`, boxShadow: 'var(--lift)',
        fontFamily: FONT.display, fontWeight: 700, fontSize: 15, color: armed ? '#ffffff' : 'var(--vimp-ink)',
      }}
    >
      <Icon name="trash" size={16} strokeWidth={2.8} />{armed ? (all ? 'tap again to erase it on every device' : 'tap again to erase it all') : 'erase everything'}
    </button>
  );
}

const LOOKS: Look[] = ['peach', 'matcha', 'blueberry'];

/** A tiny page in the colours it offers, so the choice is made by looking and not by a name. */
function Swatch({ look, on, onPick }: { look: Look; on: boolean; onPick: () => void }) {
  return (
    <button type="button" onClick={onPick} aria-pressed={on} aria-label={look} style={{ minWidth: 0, textAlign: 'center' }}>
      <span data-look={look} aria-hidden="true" style={{ display: 'block', padding: '9px 9px 0', height: 74, boxSizing: 'border-box', overflow: 'hidden', borderRadius: 17, background: 'var(--wall)', border: `2.5px solid ${on ? 'var(--ink)' : 'var(--edge)'}` }}>
        <span style={{ display: 'block', height: 70, padding: 7, borderRadius: 11, background: 'var(--card)', border: '2px solid var(--ink)' }}>
          <span style={{ display: 'block', width: '62%', height: 6, borderRadius: 3, background: 'var(--title)' }} />
          <span style={{ display: 'flex', gap: 4, marginTop: 7 }}>
            <span style={{ flex: 1.4, height: 15, borderRadius: 6, background: 'var(--accent)' }} />
            <span style={{ flex: 1, height: 15, borderRadius: 6, background: 'var(--now)' }} />
          </span>
          <span style={{ display: 'block', height: 6, marginTop: 7, borderRadius: 3, background: 'var(--sunk)' }} />
        </span>
      </span>
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, marginTop: 6, fontFamily: FONT.display, fontWeight: on ? 700 : 600, fontSize: 14, color: on ? 'var(--title)' : 'var(--muted)' }}>{on && <Icon name="check" size={13} strokeWidth={3.4} />}{look}</span>
    </button>
  );
}
