'use client';

import type { ReactNode } from 'react';
import { useLayout } from '@/hooks/useLayout';
import { FONT, INK, RED } from '@/lib/constants';
import type { StreakInfo } from '@/lib/logic';
import { TAB_LABEL, type TabName } from '@/lib/routes';
import { Scene } from './Scene';
import { Icon } from './icons/Icon';
import { SectionIcon, type ArtSlot } from './icons/SectionIcon';
import { StreakBadge } from './streak/StreakBadge';
import { TAB_ART } from './TabBar';

interface Props {
  tabs: TabName[];
  active: TabName | 'settings' | 'search';
  /** How each page stands right now, in a word or two. */
  says: Partial<Record<TabName, string>>;
  streak: StreakInfo | null;
  artwork: boolean;
  /** The running goal timer, when there is one. */
  timer: ReactNode;
  onSelect: (tab: TabName) => void;
  onAdd: () => void;
  onSearch: () => void;
  onSettings: () => void;
  onHome: () => void;
  /** Folds the bar to its drawings and back. Only where there is room for words. */
  onFold: (() => void) | null;
  keys: boolean;
}

/**
 * Navigation for anything wider than a phone.
 *
 * A rail of labelled drawings on tablets, a sidebar with room for words on
 * desktops. On a desktop the café from the phone's backdrop sits at the foot of
 * it, whole, where no card ever covers it.
 */
export function SideNav({ tabs, active, says, streak, artwork, timer, onSelect, onAdd, onSearch, onSettings, onHome, onFold, keys }: Props) {
  const { labels, mode } = useLayout();
  const slim = mode === 'landscape';

  const item = (key: string, slot: ArtSlot, label: string, onClick: () => void, hint?: string, tour?: string, state?: string) => {
    const on = active === key;
    return (
      <button
        key={key}
        type="button"
        onClick={onClick}
        aria-current={on ? 'page' : undefined}
        aria-label={label}
        aria-keyshortcuts={hint}
        title={labels ? undefined : label}
        data-tour={tour}
        className="ap-side-item"
        data-on={on || undefined}
        style={labels ? {
          display: 'flex', alignItems: 'center', gap: 11, width: '100%', height: 'var(--row)', flex: 'none', padding: '0 12px', borderRadius: 17,
          fontFamily: FONT.display, fontWeight: 600, fontSize: 16, color: 'var(--title)', textAlign: 'left',
        } : {
          display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 2,
          width: slim ? 48 : 72, height: slim ? 44 : 'clamp(50px, calc((100vh - 276px) / 7), 64px)', flex: 'none', borderRadius: slim ? 15 : 20,
          fontFamily: FONT.display, fontWeight: 600, fontSize: 12.5, lineHeight: 1.1, color: 'var(--title)',
        }}
      >
        <SectionIcon slot={slot} size={slim ? 28 : 32} strokeWidth={2.6} />
        {!slim && <span style={labels ? { flex: 1 } : undefined}>{label}</span>}
        {labels && state && <span className="ap-side-says" style={{ flex: 'none', maxWidth: 96, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontFamily: FONT.hand, fontWeight: 400, fontSize: 15, color: 'var(--muted)' }}>{state}</span>}
        {labels && keys && hint && <Key>{hint}</Key>}
      </button>
    );
  };

  return (
    <nav
      aria-label="sections"
      className={labels ? 'ap-side-words' : undefined}
      // In front of the floor, because the café stands on it.
      style={{
        position: 'relative', zIndex: 3, flex: 'none', boxSizing: 'border-box', height: '100%', display: 'flex', flexDirection: 'column',
        width: labels ? 256 : slim ? 'calc(68px + var(--sa-left))' : 'calc(96px + var(--sa-left))',
        paddingBottom: 'var(--floor-h)',
        ...(timer ? { '--timer': '62px' } : {}),
      }}
    >
    <div
      className="ap-scroll"
      style={{
        flex: '0 1 auto',
        minHeight: 0,
        display: 'flex',
        flexDirection: 'column',
        alignItems: labels ? 'stretch' : 'center',
        gap: labels ? 5 : slim ? 3 : 6,
        overflowY: 'auto',
        overflowX: 'hidden',
        padding: labels
          ? 'calc(var(--sa-top) + 20px) 18px 6px 22px'
          : `calc(var(--sa-top) + ${slim ? 8 : 16}px) 8px calc(var(--sa-bottom) + ${slim ? 8 : 16}px) calc(var(--sa-left) + 10px)`,
      }}
    >
      {labels ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flex: 'none', marginBottom: 10, minHeight: 56 }}>
          <span style={{ flex: 1 }}>
            <button type="button" onClick={onHome} aria-label="AppleDHD, go to today" className="ap-quiet" style={{ margin: '0 -8px', padding: '0 8px', minHeight: 44, borderRadius: 14, fontFamily: FONT.display, fontWeight: 700, fontSize: 25, lineHeight: 1, color: 'var(--title)' }}>AppleDHD</button>
          </span>
          {streak && <span data-tour="streak" style={{ display: 'contents' }}><StreakBadge info={streak} /></span>}
          {onFold && <FoldButton slim={false} onClick={onFold} />}
        </div>
      ) : onFold && <FoldButton slim onClick={onFold} />}

      <AddButton onClick={onAdd} labels={labels} slim={slim} keys={keys} />

      <div data-tour="tabs" style={{ display: 'flex', flexDirection: 'column', gap: 'inherit', alignItems: 'inherit' }}>
        {tabs.map((t, i) => item(t, TAB_ART[t], TAB_LABEL[t], () => onSelect(t), String(i + 1), undefined, says[t]))}
      </div>

      <div aria-hidden="true" style={{ flex: 'none', alignSelf: 'stretch', margin: labels ? '6px 6px' : '4px 10px', borderTop: '3px dotted color-mix(in srgb, var(--ink) 45%, transparent)' }} />

      {/* In a low window these two share a line, and the café keeps its full size. */}
      <div className="ap-side-pair">
        {item('search', 'search', 'search', onSearch, '/')}
        {item('settings', 'settings', 'settings', onSettings, ',', 'settings')}
      </div>

      {timer && <div style={{ flex: 'none', marginTop: 8 }}>{timer}</div>}

    </div>
      {labels && artwork && (
        // As big as the room left under the menu, and never so small that it stops being a café.
        <Scene className="ap-side-scene" style={{ flex: '1 0 0px', height: 0, minHeight: timer ? 0 : 120, maxHeight: 172, margin: 'auto 0 0' }} />
      )}
    </nav>
  );
}

function FoldButton({ slim, onClick }: { slim: boolean; onClick: () => void }) {
  const name = slim ? 'open the side bar' : 'fold the side bar';
  return (
    <button type="button" onClick={onClick} aria-label={name} title={name} aria-expanded={!slim} className="ap-quiet" style={{ flex: 'none', width: slim ? 72 : 36, height: 42, margin: slim ? '0 0 2px' : '0 -8px 0 -6px', borderRadius: 14, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--muted)' }}>
      <Icon name={slim ? 'chevronRight' : 'chevronLeft'} size={18} strokeWidth={2.8} />
    </button>
  );
}

function AddButton({ onClick, labels, slim, keys }: { onClick: () => void; labels: boolean; slim: boolean; keys: boolean }) {
  const apple = labels ? 46 : slim ? 46 : 68;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="add a task"
      title={labels ? undefined : 'add a task'}
      data-tour="add"
      style={{
        flex: 'none', display: 'flex', alignItems: 'center', gap: 10, marginBottom: labels ? 10 : slim ? 4 : 10,
        ...(labels ? {
          height: 'var(--add)', padding: '0 14px 0 9px', borderRadius: 22, background: RED, border: `2.5px solid ${INK}`, boxShadow: 'var(--lift-card)',
          fontFamily: FONT.display, fontWeight: 700, fontSize: 17, color: 'var(--on-accent)', textAlign: 'left',
        } : {}),
      }}
    >
      <span style={{ position: 'relative', flex: 'none', width: apple, height: apple }}>
        <SectionIcon slot="brand" size={apple} style={{ filter: `drop-shadow(${labels ? '2px 2px' : '3px 4px'} 0 var(--shade))` }} />
        {!labels && (
          <span aria-hidden="true" style={{ position: 'absolute', right: -4, bottom: -2, width: slim ? 20 : 26, height: slim ? 20 : 26, borderRadius: '50%', background: 'var(--accent)', border: `${slim ? 2.5 : 3}px solid ${INK}`, color: 'var(--on-accent)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="plus" size={slim ? 11 : 14} strokeWidth={3.4} />
          </span>
        )}
      </span>
      {labels && <><span style={{ flex: 1, whiteSpace: 'nowrap' }}>add a task</span>{keys && <Key onDark>N</Key>}</>}
    </button>
  );
}

/** A small key cap, for the shortcuts a keyboard can use. Hidden where there is no mouse, so likely no keyboard. */
export function Key({ children, onDark = false }: { children: ReactNode; onDark?: boolean }) {
  return (
    <kbd
      className="ap-key"
      style={{
        minWidth: 24, height: 24, padding: '0 6px', boxSizing: 'border-box', borderRadius: 8, alignItems: 'center', justifyContent: 'center',
        border: `2px solid ${onDark ? 'rgba(255,246,240,.75)' : 'color-mix(in srgb, var(--ink) 50%, transparent)'}`, color: onDark ? 'var(--on-accent)' : 'var(--title)',
        fontFamily: FONT.body, fontWeight: 800, fontSize: 12.5, lineHeight: 1,
      }}
    >
      {children}
    </kbd>
  );
}
