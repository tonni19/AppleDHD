'use client';

import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { EDGE, FONT, INK } from '@/lib/constants';
import { addDays, DOW_SHORT, hhmm, MONTHS, parseISO, pretty, prettyFull, startOfWeek, weekdayLabels } from '@/lib/date';
import { monthGrid } from '@/lib/logic';
import { dayMark, fieldInputCompact } from '@/lib/style';
import type { WeekStart } from '@/lib/types';
import { Icon } from '../icons/Icon';
import { IconButton } from './primitives';

/*
 * Choosing a day and choosing a time, drawn by the app. The browser's own pickers
 * look like a different program on every device, and none of them offers the
 * answers people actually give: today, tomorrow, next week.
 */

/** What every picker needs to know and no form should have to pass along. */
export const PickerContext = createContext<{ today: string; weekStart: WeekStart }>({ today: '1970-01-01', weekStart: 0 });

// ---------------------------------------------------------------- the card that opens

const GAP = 8;

/** A small card beside the field that opened it, kept inside the window. */
function Popover({ anchor, label, width, onClose, children }: { anchor: HTMLElement; label: string; width: number; onClose: () => void; children: ReactNode }) {
  const card = useRef<HTMLDivElement>(null);
  // Unseen until it is placed, but not hidden: something hidden cannot take the keyboard.
  const [at, setAt] = useState<CSSProperties>({ opacity: 0, left: 0, top: 0 });

  useLayoutEffect(() => {
    const place = () => {
      const box = card.current;
      if (!box) return;
      const f = anchor.getBoundingClientRect();
      const { offsetWidth: w, offsetHeight: h } = box;
      const below = f.bottom + GAP + h <= window.innerHeight - GAP;
      const above = f.top - GAP - h >= GAP;
      setAt({
        left: Math.max(GAP, Math.min(window.innerWidth - w - GAP, f.left)),
        top: below ? f.bottom + GAP : above ? f.top - GAP - h : Math.max(GAP, (window.innerHeight - h) / 2),
      });
    };
    place();
    window.addEventListener('resize', place);
    return () => window.removeEventListener('resize', place);
  }, [anchor]);

  useEffect(() => {
    (card.current?.querySelector<HTMLElement>('[data-first]') ?? card.current)?.focus({ preventScroll: true });
    return () => anchor.focus({ preventScroll: true });
  }, [anchor]);

  const onKeyDown = (e: KeyboardEvent) => {
    // Nothing typed in here is meant for the sheet or the page underneath.
    e.stopPropagation();
    e.nativeEvent.stopPropagation();
    if (e.key === 'Escape') { e.preventDefault(); onClose(); return; }
    if (e.key !== 'Tab') return;
    const all = Array.from(card.current?.querySelectorAll<HTMLElement>('button:not(:disabled):not([tabindex="-1"]), input') ?? []);
    const i = all.indexOf(document.activeElement as HTMLElement);
    e.preventDefault();
    all[(i + (e.shiftKey ? -1 : 1) + all.length) % all.length]?.focus();
  };

  return createPortal(
    <div style={{ position: 'fixed', inset: 0, zIndex: 200 }}>
      <div aria-hidden="true" onClick={onClose} style={{ position: 'absolute', inset: 0 }} />
      <div
        ref={card} role="dialog" aria-label={label} tabIndex={-1} onKeyDown={onKeyDown} className="ap-pop"
        style={{ position: 'absolute', boxSizing: 'border-box', width: `min(${width}px, calc(100vw - ${GAP * 2}px))`, maxHeight: `calc(100vh - ${GAP * 2}px)`, overflowY: 'auto', padding: 14, borderRadius: 24, background: 'var(--card)', border: `2.5px solid ${INK}`, boxShadow: '0 10px 34px var(--shade), var(--lift-card)', outline: 'none', color: 'var(--text)', ...at }}
      >
        {children}
      </div>
    </div>,
    document.body,
  );
}

const quick = (on: boolean): CSSProperties => ({
  flex: '1 1 auto', height: 40, padding: '0 11px', borderRadius: 13, border: `2px solid ${on ? 'var(--accent)' : EDGE}`, background: on ? 'var(--accent-soft)' : 'var(--paper)',
  fontFamily: FONT.body, fontWeight: 800, fontSize: 13.5, color: on ? 'var(--accent-ink)' : 'var(--title)', whiteSpace: 'nowrap',
});

interface FieldProps { label: string; text: string | null; placeholder: string; icon: 'calendar' | 'clock'; style?: CSSProperties; children: (anchor: HTMLElement, close: () => void) => ReactNode }

function PickerField({ label, text, placeholder, icon, style, children }: FieldProps) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  return (
    <>
      <button
        type="button" data-still aria-haspopup="dialog" aria-expanded={!!anchor} aria-label={`${label}: ${text ?? placeholder}`}
        onClick={e => setAnchor(e.currentTarget)}
        style={{ ...fieldInputCompact, height: 50, padding: '0 12px 0 14px', display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, fontSize: 15, textAlign: 'left', ...style, ...(anchor ? { borderColor: 'var(--accent)', boxShadow: '0 0 0 3px var(--accent-soft)' } : {}) }}
      >
        <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', ...(text ? {} : { fontWeight: 700, color: 'var(--muted)' }) }}>{text ?? placeholder}</span>
        <Icon name={icon} size={16} strokeWidth={2.5} color="var(--muted)" />
      </button>
      {anchor && children(anchor, () => setAnchor(null))}
    </>
  );
}

// ---------------------------------------------------------------- a day

interface DateProps { label: string; value: string | null; min?: string; max?: string; placeholder?: string; onChange: (d: string) => void; clearable?: boolean; style?: CSSProperties }

export function DateField({ label, value, min, max, placeholder = 'pick a day', onChange, clearable, style }: DateProps) {
  const { today } = useContext(PickerContext);
  const year = value && value.slice(0, 4) !== today.slice(0, 4) ? ` ${value.slice(0, 4)}` : '';
  const text = value ? `${value === today ? 'today' : DOW_SHORT[parseISO(value).getDay()]}, ${pretty(value)}${year}` : null;
  return (
    <PickerField label={label} text={text} placeholder={placeholder} icon="calendar" style={style}>
      {(anchor, close) => (
        <Popover anchor={anchor} label={label} width={332} onClose={close}>
          <DayPicker value={value} min={min} max={max} onPick={d => { onChange(d); close(); }} onClear={clearable && value ? () => { onChange(''); close(); } : undefined} />
        </Popover>
      )}
    </PickerField>
  );
}

function DayPicker({ value, min, max, onPick, onClear }: { value: string | null; min?: string; max?: string; onPick: (d: string) => void; onClear?: () => void }) {
  const { today, weekStart } = useContext(PickerContext);
  const free = (d: string) => !(min && d < min) && !(max && d > max);
  const first = value ?? (min && today < min ? min : today);
  const [at, setAt] = useState(first);
  const grid = useRef<HTMLDivElement>(null);
  const moved = useRef(false);
  const shown = parseISO(at);
  const y = shown.getFullYear();
  const m = shown.getMonth();
  const cells = monthGrid(y, m, weekStart);
  const nextWeek = addDays(startOfWeek(today, 1), 7);
  const offers = ([['today', today], ['tomorrow', addDays(today, 1)], ['next monday', nextWeek]] as const).filter(([, d], i, all) => free(d) && all.findIndex(o => o[1] === d) === i);

  useEffect(() => { if (moved.current) grid.current?.querySelector<HTMLElement>('[tabindex="0"]')?.focus(); }, [at]);

  /** The same day of another month, or its last one when it is shorter. */
  const month = (dir: 1 | -1) => {
    const last = new Date(y, m + dir + 1, 0);
    const day = Math.min(shown.getDate(), last.getDate());
    setAt(addDays(`${last.getFullYear()}-${String(last.getMonth() + 1).padStart(2, '0')}-01`, day - 1));
  };
  const keys = (e: KeyboardEvent) => {
    const by = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
    if (!by && e.key !== 'PageUp' && e.key !== 'PageDown') return;
    e.preventDefault();
    moved.current = true;
    if (by) setAt(addDays(at, by)); else month(e.key === 'PageUp' ? -1 : 1);
  };

  return (
    <>
      {offers.length > 0 && <div style={{ display: 'flex', gap: 6, marginBottom: 12 }}>{offers.map(([name, d]) => <button key={name} type="button" onClick={() => onPick(d)} style={quick(value === d)}>{name}</button>)}</div>}
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
        <div aria-live="polite" style={{ flex: 1, paddingLeft: 5, fontFamily: FONT.display, fontWeight: 700, fontSize: 18, color: 'var(--title)' }}>{MONTHS[m]} {y}</div>
        <IconButton icon="chevronLeft" label="previous month" onClick={() => { moved.current = false; month(-1); }} size={38} iconSize={15} color="var(--muted)" />
        <IconButton icon="chevronRight" label="next month" onClick={() => { moved.current = false; month(1); }} size={38} iconSize={15} color="var(--muted)" />
      </div>
      <div aria-hidden="true" style={{ display: 'grid', gridTemplateColumns: 'repeat(7,1fr)', marginBottom: 2 }}>
        {weekdayLabels(weekStart).map(d => <span key={d} style={{ textAlign: 'center', fontFamily: FONT.hand, fontSize: 14.5, color: 'var(--muted)' }}>{d}</span>)}
      </div>
      <div ref={grid} role="group" aria-label={`${MONTHS[m]} ${y}`} onKeyDown={keys} style={{ display: 'grid', gridTemplateColumns: 'repeat(7,1fr)' }}>
        {cells.map(c => {
          const ok = free(c.key);
          return (
            <button
              key={c.key} type="button" data-still data-first={c.key === at ? '' : undefined} tabIndex={c.key === at ? 0 : -1} disabled={!ok} onClick={() => onPick(c.key)}
              aria-label={prettyFull(c.key)} aria-pressed={c.key === value} aria-current={c.key === today ? 'date' : undefined} className="ap-pick"
              style={{ height: 41, display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: 14, fontFamily: FONT.body, fontWeight: c.inMonth ? 800 : 600, fontSize: 14.5, color: c.inMonth ? 'var(--text)' : 'var(--muted)', opacity: ok ? 1 : 0.35 }}
            >
              <span style={dayMark(c.key === value, c.key === today, 34)}>{c.day}</span>
            </button>
          );
        })}
      </div>
      {onClear && <button type="button" className="ap-quiet" onClick={onClear} style={{ width: '100%', height: 42, marginTop: 6, borderRadius: 13, fontFamily: FONT.display, fontWeight: 600, fontSize: 14.5, color: 'var(--muted)' }}>take the date off</button>}
    </>
  );
}

// ---------------------------------------------------------------- a time

interface TimeProps { label: string; value: string | null; placeholder?: string; onChange: (t: string | null) => void; clearable?: boolean; style?: CSSProperties }

export function TimeField({ label, value, placeholder = 'no time', onChange, clearable, style }: TimeProps) {
  return (
    <PickerField label={label} text={value ? hhmm(value).toLowerCase() : null} placeholder={placeholder} icon="clock" style={style}>
      {(anchor, close) => (
        <Popover anchor={anchor} label={label} width={300} onClose={close}>
          <ClockPicker value={value} onChange={onChange} onClose={close} onClear={clearable && value ? () => { onChange(null); close(); } : undefined} />
        </Popover>
      )}
    </PickerField>
  );
}

const two = (n: number) => String(n).padStart(2, '0');

/** Tap the hour, tap the minutes. A time already chosen counts from the first tap. */
function ClockPicker({ value, onChange, onClose, onClear }: { value: string | null; onChange: (t: string) => void; onClose: () => void; onClear?: () => void }) {
  const h24 = value ? Number(value.slice(0, 2)) : null;
  const min = value ? Number(value.slice(3, 5)) : 0;
  const [late, setLate] = useState(h24 === null ? true : h24 >= 12);
  const hour12 = h24 === null ? null : h24 % 12 || 12;
  const set = (h: number, m: number, pm: boolean) => onChange(`${two((h % 12) + (pm ? 12 : 0))}:${two(m)}`);
  const cell = (on: boolean): CSSProperties => ({ height: 42, borderRadius: 13, border: `2px solid ${on ? 'var(--ink)' : 'transparent'}`, background: on ? 'var(--ink)' : 'var(--sunk)', color: on ? 'var(--on-accent)' : 'var(--title)', fontFamily: FONT.body, fontWeight: 800, fontSize: 15 });
  const says = { fontFamily: FONT.hand, fontSize: 15.5, lineHeight: 1.2, color: 'var(--muted)', margin: '0 0 5px 3px' } as const;
  const minutes = [...new Set([0, 15, 30, 45, min])].sort((a, b) => a - b);
  return (
    <>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
        <div aria-live="polite" style={{ flex: 1, paddingLeft: 4, fontFamily: FONT.display, fontWeight: 700, fontSize: 22, color: value ? 'var(--title)' : 'var(--muted)' }}>{value ? hhmm(value).toLowerCase() : 'what time?'}</div>
        <div role="group" aria-label="half of the day" style={{ display: 'flex', borderRadius: 14, border: `2px solid ${EDGE}`, overflow: 'hidden' }}>
          {([[false, 'am'], [true, 'pm']] as const).map(([pm, name]) => (
            <button key={name} type="button" data-still aria-pressed={late === pm} onClick={() => { setLate(pm); if (hour12 !== null) set(hour12, min, pm); }} style={{ width: 48, height: 40, background: late === pm ? 'var(--accent-soft)' : 'var(--paper)', color: late === pm ? 'var(--accent-ink)' : 'var(--muted)', fontFamily: FONT.display, fontWeight: 700, fontSize: 14.5 }}>{name}</button>
          ))}
        </div>
      </div>
      <div style={says}>hour</div>
      <div role="group" aria-label="hour" style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 6, marginBottom: 11 }}>
        {[12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map(h => <button key={h} type="button" data-still data-first={h === (hour12 ?? 12) ? '' : undefined} aria-pressed={h === hour12} onClick={() => set(h, min, late)} style={cell(h === hour12)}>{h}</button>)}
      </div>
      <div style={says}>minutes</div>
      <div role="group" aria-label="minutes" style={{ display: 'grid', gridTemplateColumns: `repeat(${minutes.length},1fr)`, gap: 6 }}>
        {minutes.map(m => <button key={m} type="button" data-still aria-pressed={hour12 !== null && m === min} disabled={hour12 === null} onClick={() => { set(hour12 ?? 12, m, late); onClose(); }} style={{ ...cell(hour12 !== null && m === min), opacity: hour12 === null ? 0.5 : 1 }}>:{two(m)}</button>)}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 12 }}>
        <label style={{ flex: 1, display: 'flex', alignItems: 'center', gap: 7, fontFamily: FONT.hand, fontSize: 15.5, color: 'var(--muted)' }}>
          or exactly
          <Exact key={value} value={value} onChange={onChange} />
        </label>
        {onClear && <button type="button" className="ap-quiet" onClick={onClear} style={{ height: 42, padding: '0 9px', borderRadius: 13, fontFamily: FONT.display, fontWeight: 600, fontSize: 14.5, color: 'var(--muted)' }}>clear</button>}
        <button type="button" onClick={onClose} style={{ ...quick(false), flex: 'none', height: 42, background: 'var(--accent)', borderColor: 'var(--accent)', color: 'var(--on-accent)' }}>done</button>
      </div>
    </>
  );
}

/** For 6:40 and the like, typed however it is usually written. */
function Exact({ value, onChange }: { value: string | null; onChange: (t: string) => void }) {
  const [text, setText] = useState('');
  const [bad, setBad] = useState(false);
  const read = () => {
    const found = /^\s*(\d{1,2})(?:[:.\s]?(\d{2}))?\s*(am|pm|a|p)?\s*$/i.exec(text);
    if (!text.trim()) return;
    let h = found ? Number(found[1]) : 99;
    const m = found?.[2] ? Number(found[2]) : 0;
    const half = found?.[3]?.[0].toLowerCase();
    if (half && h >= 1 && h <= 12) h = (h % 12) + (half === 'p' ? 12 : 0);
    // "6:40" on its own means the half of the day already chosen.
    else if (!half && h >= 1 && h < 12 && value && Number(value.slice(0, 2)) >= 12) h += 12;
    if (h > 23 || m > 59) { setBad(true); return; }
    onChange(`${two(h)}:${two(m)}`);
  };
  return <input value={text} onChange={e => { setText(e.target.value); setBad(false); }} onBlur={read} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); read(); } }} aria-label="exact time" aria-invalid={bad} placeholder="6:40" style={{ ...fieldInputCompact, width: 74, height: 40, padding: '0 9px', borderRadius: 12, borderColor: bad ? 'var(--accent)' : 'var(--edge)' }} />;
}
