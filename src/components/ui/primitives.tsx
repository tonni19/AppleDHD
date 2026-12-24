'use client';

import { createContext, useContext, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { EDGE, FONT } from '@/lib/constants';
import { shadowBtn, pressEdge } from '@/lib/style';
import { Icon, type IconName } from '../icons/Icon';
import { SectionIcon, type ArtSlot } from '../icons/SectionIcon';

// ---------------------------------------------------------------- buttons

/**
 * A button that is just a drawing — no chip behind it, a soft shadow following
 * its outline. The tap area stays a little larger than the art.
 */
export function ArtButton({ slot, label, onClick, size = 42 }: { slot: ArtSlot; label: string; onClick: () => void; size?: number }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      style={{ flex: 'none', width: size + 6, height: size + 6, padding: 0, background: 'transparent', border: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
    >
      <SectionIcon slot={slot} size={size} style={{ filter: 'drop-shadow(var(--lift))' }} />
    </button>
  );
}

// ---------------------------------------------------------------- dropdown

interface DropdownOption {
  value: number;
  label: string;
}

/**
 * A themed stand-in for a native <select>. A bare <select> cannot be restyled
 * once it is open — every browser paints its list itself — and the plain grey
 * popup that came with it looked like it belonged to a different app. This
 * opens a small card of its own instead, sized and bordered like everything
 * else here, right under the trigger. Closes on a pick, a tap outside, or
 * Escape.
 */
export function Dropdown({ value, options, onChange, label }: { value: number; options: DropdownOption[]; onChange: (v: number) => void; label: string }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const current = options.find(o => o.value === value) ?? options[0];

  useEffect(() => {
    if (!open) return;
    const onDocDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    const list = rootRef.current?.querySelector('[role=listbox]');
    (list?.querySelector('[aria-selected=true]') as HTMLElement | null)?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Tab') {
        if (e.key === 'Escape') e.preventDefault();
        setOpen(false);
        rootRef.current?.querySelector('button')?.focus();
        return;
      }
      const items = Array.from(list?.querySelectorAll<HTMLElement>('[role=option]') ?? []);
      const at = items.indexOf(document.activeElement as HTMLElement);
      const to = e.key === 'ArrowDown' ? at + 1 : e.key === 'ArrowUp' ? at - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1 : -2;
      if (to === -2) return;
      e.preventDefault();
      items[Math.max(0, Math.min(items.length - 1, to))]?.focus();
    };
    document.addEventListener('mousedown', onDocDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={rootRef} style={{ position: 'relative', flex: 'none' }}>
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={label}
        style={{
          display: 'flex', alignItems: 'center', gap: 8,
          height: 44, padding: '0 12px 0 14px', borderRadius: 15,
          border: `2px solid ${EDGE}`, background: 'var(--paper)',
          fontFamily: FONT.body, fontWeight: 800, fontSize: 14, color: 'var(--text)',
        }}
      >
        {current?.label}
        <Icon name="chevronDown" size={13} strokeWidth={3} style={{ transform: open ? 'rotate(180deg)' : undefined, transition: 'transform .15s ease' }} />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label={label}
          style={{
            position: 'absolute', top: 'calc(100% + 6px)', right: 0, zIndex: 40,
            minWidth: '100%', maxHeight: 260, overflowY: 'auto',
            padding: 6, borderRadius: 18,
            background: 'var(--paper)', border: `2px solid ${EDGE}`,
            boxShadow: shadowBtn,
          }}
        >
          {options.map(o => {
            const on = o.value === value;
            return (
              <button
                key={o.value}
                type="button"
                role="option"
                aria-selected={on}
                onClick={() => { onChange(o.value); setOpen(false); }}
                style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 14,
                  width: '100%', height: 40, padding: '0 10px', borderRadius: 12,
                  background: on ? 'var(--accent-soft)' : 'transparent',
                  fontFamily: FONT.body, fontWeight: on ? 800 : 700, fontSize: 14,
                  color: on ? 'var(--accent-ink)' : 'var(--budget-ink)', textAlign: 'left', whiteSpace: 'nowrap',
                }}
              >
                {o.label}
                {on && <Icon name="check" size={13} strokeWidth={3} />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

interface IconButtonProps {
  icon: IconName;
  label: string;
  onClick: () => void;
  bg?: string;
  color?: string;
  size?: number;
  iconSize?: number;
  radius?: number;
  style?: CSSProperties;
}

/**
 * A labelled icon button. Every icon-only control in the app goes through here so
 * it always carries an accessible name — the old emoji buttons announced
 * themselves as "flower" or nothing at all.
 */
export function IconButton({ icon, label, onClick, bg = 'var(--paper)', color = 'var(--muted)', size = 40, iconSize = 18, radius, style }: IconButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      style={{
        width: size,
        height: size,
        flex: 'none',
        borderRadius: radius ?? size / 2.6,
        background: bg,
        border: pressEdge(bg),
        boxShadow: shadowBtn,
        color,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        ...style,
      }}
    >
      <Icon name={icon} size={iconSize} strokeWidth={2.6} />
    </button>
  );
}

/**
 * Trailing delete control for list rows. Safe to be one tap because of undo.
 *
 * Only the drawing, no box: as a red button on every row it was the loudest
 * thing on the page, louder than the task it sat beside.
 */
export function DeleteButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className="ap-quiet"
      style={{ width: 42, height: 42, flex: 'none', marginRight: -6, borderRadius: 14, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--muted)' }}
    >
      <Icon name="trash" size={18} strokeWidth={2.4} />
    </button>
  );
}

// ---------------------------------------------------------------- empty state

interface EmptyProps {
  /** A line icon, shown dimmed. */
  icon?: ReactNode;
  /** A drawing, shown at full strength — dimming washes out its colours. */
  art?: ReactNode;
  title: string;
  hint?: string;
  action?: ReactNode;
}

/** The designed nothing-here state, shown instead of fabricated sample rows. */
export function EmptyState({ icon, art, title, hint, action }: EmptyProps) {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 8,
        padding: '24px 16px',
        borderRadius: 22,
        border: '3px dashed color-mix(in srgb, var(--ink) 40%, transparent)',
        textAlign: 'center',
      }}
    >
      {art && <div style={{ marginBottom: 2 }}>{art}</div>}
      {icon && <div style={{ opacity: 0.55, marginBottom: 2 }}>{icon}</div>}
      <div style={{ fontFamily: FONT.hand, fontWeight: 400, fontSize: 22, lineHeight: 1.1, color: 'var(--muted)' }}>{title}</div>
      {hint && <div style={{ fontFamily: FONT.hand, fontWeight: 400, fontSize: 16, lineHeight: 1.25, color: 'var(--muted)', maxWidth: 260 }}>{hint}</div>}
      {action && <div style={{ marginTop: 6 }}>{action}</div>}
    </div>
  );
}

// ---------------------------------------------------------------- toast

interface ToastProps {
  message: string;
  actionLabel?: string;
  onAction?: () => void;
  onDismiss: () => void;
}

/** Sits above the tab bar and inside the safe area. */
export function Toast({ message, actionLabel, onAction, onDismiss }: ToastProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      style={{
        position: 'absolute',
        left: 14,
        right: 14,
        maxWidth: 520,
        margin: '0 auto',
        bottom: 'var(--toast-bottom)',
        // Above sheets too: what it says is about what was just done in one.
        zIndex: 70,
        display: 'flex',
        alignItems: 'center',
        gap: 10,
        padding: '11px 12px',
        borderRadius: 20,
        background: 'var(--on-accent)',
        border: `2px solid ${EDGE}`,
        boxShadow: '4px 5px 0 var(--shade)',
        animation: 'apToastIn .2s ease',
      }}
    >
      <div style={{
        flex: 1, minWidth: 0, fontFamily: FONT.body, fontWeight: 800, fontSize: 14,
        lineHeight: 1.35, color: 'var(--title)',
        // Wraps rather than truncating: a clipped message is unreadable exactly
        // when it matters, which is when something has gone wrong.
        display: '-webkit-box', WebkitBoxOrient: 'vertical', WebkitLineClamp: 4, overflow: 'hidden',
        overflowWrap: 'anywhere',
      }}>
        {message}
      </div>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          style={{
            display: 'flex', alignItems: 'center', gap: 6, height: 42, padding: '0 14px', borderRadius: 14, whiteSpace: 'nowrap',
            background: 'var(--mild-soft)', border: `2px solid ${EDGE}`, color: 'var(--mild-ink)',
            fontFamily: FONT.display, fontWeight: 700, fontSize: 14,
          }}
        >
          {actionLabel === 'undo' && <Icon name="undo" size={15} strokeWidth={2.8} />}{actionLabel}
        </button>
      )}
      <IconButton icon="close" label="dismiss" onClick={onDismiss} size={42} iconSize={15} bg="var(--sunk)" />
    </div>
  );
}

// ---------------------------------------------------------------- segments

/** Two or three ways to look at the same thing. */
export function Segments<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: readonly (readonly [T, string])[]; onChange: (v: T) => void }) {
  return (
    <div role="group" aria-label={label} style={{ flex: 'none', display: 'flex', borderRadius: 15, border: `2px solid ${EDGE}`, overflow: 'hidden', background: 'var(--paper)' }}>
      {options.map(([k, name]) => (
        <button key={k} type="button" data-still onClick={() => onChange(k)} aria-pressed={value === k} style={{ height: 42, padding: '0 13px', background: value === k ? 'var(--accent-soft)' : 'transparent', fontFamily: FONT.display, fontWeight: 600, fontSize: 14, color: value === k ? 'var(--accent-ink)' : 'var(--muted)' }}>{name}</button>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------- switch

interface SwitchProps {
  on: boolean;
  onChange: (next: boolean) => void;
  label: string;
}

export function Switch({ on, onChange, label }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => onChange(!on)}
      className="ap-hit"
      style={{
        position: 'relative',
        width: 58,
        height: 34,
        flex: 'none',
        borderRadius: 18,
        background: on ? 'var(--mild)' : 'var(--sunk)',
        border: `2px solid ${EDGE}`,
        boxShadow: shadowBtn,
        display: 'flex',
        alignItems: 'center',
        justifyContent: on ? 'flex-end' : 'flex-start',
        padding: 2,
        transition: 'background .18s ease',
      }}
    >
      <span
        style={{
          width: 24,
          height: 24,
          borderRadius: '50%',
          background: 'var(--paper)',
          border: `2px solid ${EDGE}`,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: 'var(--mild-ink)',
          transition: 'transform .18s ease',
        }}
      >
        {on && <Icon name="check" size={12} strokeWidth={3.4} />}
      </span>
    </button>
  );
}

// ---------------------------------------------------------------- rows

const Grouped = createContext(false);

/** Rows that belong together, as one panel with lines between them instead of a stack of separate boxes. */
export function SettingGroup({ children }: { children: ReactNode }) {
  return (
    <Grouped.Provider value>
      <div className="ap-group" style={{ marginBottom: 22, borderRadius: 20, background: 'var(--paper)', border: `2px solid ${EDGE}`, boxShadow: 'var(--lift)' }}>{children}</div>
    </Grouped.Provider>
  );
}

/** The badge at the end of a row that is itself the button. A drawing, not a second button. */
export function RowBadge({ icon, bg, color }: { icon: IconName; bg: string; color: string }) {
  return (
    <span aria-hidden="true" style={{ width: 38, height: 38, flex: 'none', borderRadius: 14, background: bg, border: `2px solid ${EDGE}`, color, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <Icon name={icon} size={17} strokeWidth={2.6} />
    </span>
  );
}

/** A settings/list row: label, optional hint, trailing control (or a RowBadge when the row is the button). */
export function SettingRow({ title, hint, leading, trailing, onClick }: { title: string; hint?: string; leading?: ReactNode; trailing?: ReactNode; onClick?: () => void }) {
  const inner = (
    <>
      {leading}
      <div style={{ flex: 1, minWidth: 0, textAlign: 'left' }}>
        <div style={{ fontFamily: FONT.body, fontWeight: 800, fontSize: 15, lineHeight: 1.3, color: 'var(--text)' }}>{title}</div>
        {hint && <div style={{ fontFamily: FONT.hand, fontWeight: 400, fontSize: 14.5, lineHeight: 1.25, color: 'var(--muted)' }}>{hint}</div>}
      </div>
      {trailing}
    </>
  );

  const grouped = useContext(Grouped);
  const style: CSSProperties = grouped ? { display: 'flex', alignItems: 'center', gap: 12, width: '100%', minHeight: 58, padding: '9px 13px' } : {
    display: 'flex',
    alignItems: 'center',
    gap: 12,
    width: '100%',
    padding: '12px 13px',
    borderRadius: 18,
    background: 'var(--paper)',
    border: `2px solid ${EDGE}`,
    boxShadow: 'var(--lift)',
  };

  return onClick
    ? <button type="button" data-still={grouped || undefined} onClick={onClick} style={style}>{inner}</button>
    : <div style={style}>{inner}</div>;
}

export function SectionLabel({ children, color = 'var(--title)', as: H = 'h2' }: { children: ReactNode; color?: string; as?: 'h2' | 'h3' }) {
  return (
    <H style={{ fontFamily: FONT.display, fontWeight: 700, fontSize: 17, lineHeight: 1.25, color, margin: '2px 0 9px' }}>{children}</H>
  );
}
