'use client';

import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type DragEvent, type KeyboardEvent, type PointerEvent as Press } from 'react';
import { catOf, DONE, FONT, INK } from '@/lib/constants';
import { addDays, DOW_SHORT, hhmm, howLong, parseISO, prettyFull, timeRange } from '@/lib/date';
import { DRAG_TYPE } from '@/lib/drag';
import { stepDone } from '@/lib/logic';
import { blocksOn, loose, minuteOf, type Block } from '@/lib/plan';
import { whenOf } from '@/lib/say';
import { toClock, toMin } from '@/lib/shape';
import { dayMark } from '@/lib/style';
import type { Settings, Task } from '@/lib/types';
import { Icon } from '../icons/Icon';

export interface GridActions {
  /** Puts a task on a day at a time. `from` is the day its turn began. */
  onPlace: (id: string, from: string, to: string, time: string) => void;
  onStretch: (id: string, start: string, minutes: number) => void;
  /** An empty stretch was picked. */
  onSlot: (date: string, time: string) => void;
  onOpen: (id: string, date: string) => void;
  onToggle: (id: string, date: string) => void;
}

interface Props extends GridActions {
  tasks: Task[];
  days: string[];
  today: string;
  nowMs: number;
  settings: Pick<Settings, 'dayStart' | 'dayEnd'>;
  /** Pixels an hour takes. */
  hour?: number;
  /** Instead: as tall as an hour can be with the whole day still in the window. */
  fit?: boolean;
  selected?: string;
  onSelectDate?: (date: string) => void;
  focusTaskId?: string | null;
}

const SNAP = 15;
/** How long a finger rests on a block before it can be carried, so scrolling still works. */
const HOLD_MS = 320;
const GUTTER = 46;

function onResize(changed: () => void): () => void {
  window.addEventListener('resize', changed);
  return () => window.removeEventListener('resize', changed);
}

interface Held { block: Block; from: string; day: string; start: number; end: number; how: 'move' | 'stretch'; moved: boolean }

/**
 * One day or several as hours, with everything drawn as long as it takes.
 *
 * Time you can see is time you can judge: an hour is always the same height, the
 * line shows where the day has got to, and the gaps are as visible as the plans.
 * Blocks can be carried to another time or day and pulled longer or shorter, with
 * a mouse, with a finger after a short hold, or with Shift and the arrow keys.
 */
export function TimeGrid(props: Props) {
  const { tasks, days, today, nowMs, settings, selected } = props;
  const windowHeight = useSyncExternalStore(onResize, () => window.innerHeight, () => 800);
  const now = minuteOf(nowMs);
  const [early, setEarly] = useState(false);
  const [above, setAbove] = useState(300);
  const byDay = days.map(d => ({ date: d, blocks: blocksOn(tasks, d), loose: loose(tasks, d) }));
  const all = byDay.flatMap(d => d.blocks);
  const holdsNow = days.includes(today);
  // Your own day, and as much more as holds the plans outside it. Being up at three
  // in the morning is no reason to draw five empty hours.
  const whole = Math.floor(Math.min(toMin(settings.dayStart), ...all.map(b => b.start)) / 60);
  // Today on its own opens at the hour it is. What went before is one tap up, not a page to scroll past.
  const lately = Math.max(0, Math.floor(now / 60) - 1) * 60;
  const from = Math.floor(Math.min(lately, ...all.filter(b => b.end > lately).map(b => b.start)) / 60);
  const last = Math.ceil(Math.max(toMin(settings.dayEnd), ...all.map(b => b.end)) / 60);
  const canTrim = days.length === 1 && holdsNow && from - whole >= 2 && last - from >= 3;
  const first = canTrim && !early ? from : whole;
  const hours = Array.from({ length: last - first + 1 }, (_, i) => first + i);
  const hour = props.fit ? Math.max(28, Math.min(52, Math.floor((windowHeight - above - 40) / (last - first)))) : props.hour ?? 62;
  const nowInView = holdsNow && now >= first * 60 && now <= last * 60;
  const y = (min: number) => ((min - first * 60) / 60) * hour;
  const many = days.length > 1;

  const area = useRef<HTMLDivElement>(null);
  // How far down the page the hours begin decides how tall they may be. Looked at after
  // every picture, because what stands above them comes and goes.
  // eslint-disable-next-line react-hooks/exhaustive-deps -- it only sets a number that changed, so it settles at once
  useLayoutEffect(() => {
    if (!props.fit || !area.current) return;
    const page = area.current.closest('.ap-scroll');
    const top = Math.round(area.current.getBoundingClientRect().top + (page?.scrollTop ?? 0));
    if (Math.abs(top - above) > 3) setAbove(top);
  });
  const [held, setHeld] = useState<Held | null>(null);
  /** The same thing, for listeners that must not wait for the next picture. */
  const live = useRef<Held | null>(null);
  const press = useRef<{ x: number; y: number; grab: number; timer: number; pointer: number } | null>(null);
  const justDropped = useRef(false);
  const hold = (h: Held | null) => { live.current = h; setHeld(h); };

  // While something is being carried by finger the page must not scroll under it.
  useEffect(() => {
    if (!held) return;
    const stay = (e: TouchEvent) => e.preventDefault();
    const drop = (e: globalThis.KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); press.current = null; hold(null); } };
    document.addEventListener('touchmove', stay, { passive: false });
    document.addEventListener('keydown', drop, true);
    return () => { document.removeEventListener('touchmove', stay); document.removeEventListener('keydown', drop, true); };
  }, [held]);

  const spot = (clientX: number, clientY: number) => {
    const box = (area.current as HTMLDivElement).getBoundingClientRect();
    const col = Math.max(0, Math.min(days.length - 1, Math.floor(((clientX - box.left) / box.width) * days.length)));
    return { day: days[col], min: first * 60 + ((clientY - box.top) / hour) * 60 };
  };

  const take = (e: Press, block: Block, day: string, how: Held['how']) => {
    if (e.button !== 0 || block.tail) return;
    if (how === 'stretch') e.stopPropagation();
    const target = e.currentTarget as HTMLElement;
    const at = spot(e.clientX, e.clientY).min;
    const begin = () => { hold({ block, from: block.task.date, day, start: block.start, end: block.end, how, moved: false }); };
    press.current = { x: e.clientX, y: e.clientY, grab: at - block.start, pointer: e.pointerId, timer: 0 };
    if (e.pointerType === 'mouse') return;
    const pointer = e.pointerId;
    press.current.timer = window.setTimeout(() => {
      if (!press.current) return;
      try { target.setPointerCapture(pointer); } catch { return; }
      if (navigator.vibrate) navigator.vibrate(12);
      begin();
    }, HOLD_MS);
  };

  const carry = (e: Press, block: Block, day: string, how: Held['how']) => {
    const p = press.current;
    if (!p) return;
    const far = Math.abs(e.clientX - p.x) + Math.abs(e.clientY - p.y);
    if (!live.current) {
      if (e.pointerType !== 'mouse') { if (far > 9) { window.clearTimeout(p.timer); press.current = null; } return; }
      if (far < 5) return;
      (e.currentTarget as HTMLElement).setPointerCapture(p.pointer);
      live.current = { block, from: block.task.date, day, start: block.start, end: block.end, how, moved: false };
    }
    const h = live.current;
    const at = spot(e.clientX, e.clientY);
    if (h.how === 'stretch') {
      const end = Math.max(h.block.start + SNAP, Math.min(1440, Math.round(at.min / SNAP) * SNAP));
      hold({ ...h, end, moved: h.moved || end !== h.block.end });
    } else {
      const length = h.block.end - h.block.start;
      const start = Math.max(first * 60, Math.min(last * 60 - SNAP, Math.round((at.min - p.grab) / SNAP) * SNAP));
      hold({ ...h, day: at.day, start, end: start + length, moved: h.moved || start !== h.block.start || at.day !== day });
    }
    // Near an edge the page follows, so a block can go further than what is on screen.
    const box = area.current?.closest('.ap-scroll');
    if (box) {
      const r = box.getBoundingClientRect();
      if (e.clientY > r.bottom - 90) box.scrollBy(0, 12);
      else if (e.clientY < r.top + 70) box.scrollBy(0, -12);
    }
  };

  const letGo = () => {
    window.clearTimeout(press.current?.timer);
    press.current = null;
    const h = live.current;
    if (!h) return;
    // The click that ends a drag is not a tap on the block.
    justDropped.current = true;
    window.setTimeout(() => { justDropped.current = false; }, 60);
    hold(null);
    if (!h.moved) return;
    if (h.how === 'stretch') props.onStretch(h.block.task.id, h.from, h.end - h.block.start);
    else props.onPlace(h.block.task.id, h.from, h.day, toClock(h.start));
  };

  const byKeys = (e: KeyboardEvent, b: Block, day: string) => {
    if (!e.shiftKey || !e.key.startsWith('Arrow') || b.tail) return;
    e.preventDefault();
    e.stopPropagation();
    const step = e.key === 'ArrowUp' ? -SNAP : e.key === 'ArrowDown' ? SNAP : 0;
    const to = addDays(day, e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0);
    const start = Math.max(0, Math.min(1440 - SNAP, b.start + step));
    props.onPlace(b.task.id, b.task.date, to, toClock(start));
  };

  const dropTask = (e: DragEvent, date: string) => {
    const [id, from] = e.dataTransfer.getData(DRAG_TYPE).split('|');
    if (!id || !from) return;
    e.preventDefault();
    props.onPlace(id, from, date, toClock(Math.max(0, Math.min(1425, Math.floor(spot(e.clientX, e.clientY).min / SNAP) * SNAP))));
  };

  const anyLoose = byDay.some(d => d.loose.length);
  const columns = `${GUTTER}px repeat(${days.length}, minmax(0, 1fr))`;

  return (
    <div>
      {many && (
        <div style={{ display: 'grid', gridTemplateColumns: columns, marginBottom: 6 }}>
          <span />
          {days.map(d => {
            const isToday = d === today;
            const isSel = d === selected;
            return (
              <button
                key={d} type="button" data-still onClick={() => props.onSelectDate?.(d)} aria-pressed={isSel} aria-current={isToday ? 'date' : undefined} aria-label={prettyFull(d)}
                style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3, margin: '0 3px', padding: '5px 0 6px', borderRadius: 16, background: isSel ? 'var(--paper)' : 'transparent', border: `2.5px solid ${isSel ? INK : 'transparent'}`, boxShadow: isSel ? 'var(--lift)' : 'none', color: 'var(--title)' }}
              >
                <span style={{ fontFamily: FONT.hand, fontSize: 15.5, lineHeight: 1, color: isSel ? 'var(--title)' : 'var(--muted)' }}>{DOW_SHORT[parseISO(d).getDay()]}</span>
                <span style={{ fontFamily: FONT.display, fontWeight: 700, fontSize: 17, ...dayMark(isSel, isToday, 32) }}>{parseISO(d).getDate()}</span>
              </button>
            );
          })}
        </div>
      )}

      {anyLoose && (
        <div style={{ display: 'grid', gridTemplateColumns: columns, alignItems: 'start', marginBottom: 8, paddingBottom: 8, borderBottom: '2px dotted color-mix(in srgb, var(--ink) 30%, transparent)' }}>
          <span style={{ paddingTop: 6, fontFamily: FONT.hand, fontSize: 14, lineHeight: 1.05, color: 'var(--muted)' }}>any time</span>
          {byDay.map(d => (
            <div key={d.date} style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0, padding: many ? '0 3px' : 0 }}>
              {d.loose.map(t => <LooseRow key={t.id} task={t} date={d.date} narrow={many} onOpen={props.onOpen} onToggle={props.onToggle} />)}
            </div>
          ))}
        </div>
      )}

      {canTrim && (
        <button type="button" className="ap-quiet" onClick={() => setEarly(v => !v)} aria-expanded={early} style={{ display: 'flex', alignItems: 'center', gap: 7, height: 42, marginLeft: GUTTER - 6, padding: '0 9px', borderRadius: 13, fontFamily: FONT.hand, fontSize: 16, color: 'var(--muted)' }}>
          <Icon name={early ? 'chevronDown' : 'chevronUp'} size={14} strokeWidth={3} />{early ? 'hide what went by' : 'earlier today'}
        </button>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: `${GUTTER}px minmax(0, 1fr)`, paddingTop: 9 }}>
        <div aria-hidden="true" style={{ position: 'relative', height: y(last * 60) }}>
          {hours.map(h => (
            <span key={h} style={{ position: 'absolute', top: y(h * 60) - 8, right: 8, fontFamily: FONT.body, fontWeight: 700, fontSize: 11.5, lineHeight: '16px', color: 'var(--muted)', whiteSpace: 'nowrap', opacity: nowInView && Math.abs(y(h * 60) - y(now)) < 15 ? 0 : 1 }}>
              {hhmm(toClock(h * 60)).replace(':00', '')}
            </span>
          ))}
          {nowInView && <span style={{ position: 'absolute', top: y(now) - 9, right: 5, padding: '0 3px', borderRadius: 6, background: 'var(--accent)', color: 'var(--on-accent)', fontFamily: FONT.body, fontWeight: 800, fontSize: 11, lineHeight: '18px', whiteSpace: 'nowrap' }}>{hhmm(toClock(now)).slice(0, -3)}</span>}
        </div>

        <div ref={area} style={{ position: 'relative', height: y(last * 60), display: 'grid', gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` }}>
          {hours.map(h => <span key={h} aria-hidden="true" style={{ position: 'absolute', left: 0, right: 0, top: y(h * 60), borderTop: '2px solid var(--line)' }} />)}

          {byDay.map(({ date, blocks }, col) => (
            <div
              key={date}
              onDragOver={e => { if (e.dataTransfer.types.includes(DRAG_TYPE)) e.preventDefault(); }}
              onDrop={e => dropTask(e, date)}
              style={{ position: 'relative', gridColumn: col + 1, borderLeft: col ? '2px solid var(--line)' : undefined, background: many && date === selected ? 'color-mix(in srgb, var(--paper) 75%, transparent)' : undefined }}
            >
              <button
                type="button" data-still tabIndex={many ? -1 : 0} aria-label={`add something on ${prettyFull(date)}`}
                onClick={e => {
                  if (justDropped.current) return;
                  const min = e.detail === 0 ? Math.max(now, first * 60) : spot(e.clientX, e.clientY).min;
                  props.onSlot(date, toClock(Math.min(1410, Math.floor(min / 30) * 30)));
                }}
                style={{ position: 'absolute', inset: 0, cursor: 'copy' }}
              />
              {blocks.filter(b => b.end > first * 60).map(b => {
                const carried = held?.block.key === b.key && held.moved;
                // Carried to another day it is drawn there. This one stays, unseen, because the pointer belongs to it.
                const away = carried && held.day !== date;
                return (
                  <BlockView
                    key={b.key} away={away} block={carried ? { ...b, start: held.start, end: held.end } : b} carried={carried} narrow={many} top={y(carried ? held.start : b.start)} height={y(carried ? held.end : b.end) - y(carried ? held.start : b.start)}
                    focused={props.focusTaskId === b.task.id} past={date < today || (date === today && b.end <= now)}
                    onOpen={() => { if (!justDropped.current) props.onOpen(b.task.id, b.task.date); }} onToggle={() => props.onToggle(b.task.id, b.task.date)}
                    grab={{
                      onPointerDown: e => take(e, b, date, 'move'), onPointerMove: e => carry(e, b, date, live.current?.how ?? 'move'), onPointerUp: letGo, onPointerCancel: letGo, onKeyDown: e => byKeys(e, b, date),
                    }}
                    pull={{ onPointerDown: e => take(e, b, date, 'stretch'), onPointerMove: e => { e.stopPropagation(); carry(e, b, date, 'stretch'); }, onPointerUp: letGo, onPointerCancel: letGo }}
                  />
                );
              })}
              {held?.moved && held.day === date && !blocks.some(b => b.key === held.block.key) && (
                <BlockView block={{ ...held.block, start: held.start, end: held.end, lane: 0, lanes: 1 }} carried narrow={many} top={y(held.start)} height={y(held.end) - y(held.start)} past={false} />
              )}
            </div>
          ))}

          {nowInView && (
            <span aria-hidden="true" style={{ position: 'absolute', pointerEvents: 'none', zIndex: 6, top: y(now) - 1.5, left: `${(days.indexOf(today) / days.length) * 100}%`, width: `${100 / days.length}%`, height: 3, borderRadius: 2, background: 'var(--accent)' }} />
          )}
        </div>
      </div>
    </div>
  );
}

type Handlers = { onPointerDown: (e: Press) => void; onPointerMove: (e: Press) => void; onPointerUp: () => void; onPointerCancel: () => void; onKeyDown?: (e: KeyboardEvent) => void };

interface BlockProps { block: Block; top: number; height: number; narrow: boolean; past: boolean; carried?: boolean; away?: boolean; focused?: boolean; onOpen?: () => void; onToggle?: () => void; grab?: Handlers; pull?: Handlers }

function BlockView({ block, top, height, narrow, past, carried, away, focused, onOpen, onToggle, grab, pull }: BlockProps) {
  const { task: t, lane, lanes, tail } = block;
  const c = catOf(t.cat);
  const h = Math.max(22, height - 3);
  const short = h < 42;
  const start = hhmm(toClock(block.start));
  const times = tail ? `until ${hhmm(t.endTime as string)}` : block.guessed && !carried ? hhmm(toClock(block.start)) : timeRange(toClock(block.start), toClock(block.end));
  // A narrow column has room for a tick only under the title, beside the time.
  const tick = !t.fixed && !tail && (narrow ? h >= 40 && lanes === 1 : h >= 26);
  const steps = t.steps?.length ? `${t.steps.filter(s => stepDone(t, s)).length} of ${t.steps.length} steps` : '';
  return (
    <div
      {...grab}
      style={{
        position: 'absolute', zIndex: carried ? 8 : 2, top: top + 1, height: h, left: `calc(${(lane / lanes) * 100}% + ${narrow ? 2 : 4}px)`, width: `calc(${100 / lanes}% - ${narrow ? 4 : 7}px)`, boxSizing: 'border-box',
        display: 'flex', alignItems: 'stretch', overflow: 'hidden', borderRadius: h < 34 ? 9 : 14, cursor: tail ? 'pointer' : carried ? 'grabbing' : 'grab',
        // What happens by itself is drawn as paper, what needs doing as a sticker.
        background: t.done ? DONE.bg : t.fixed ? 'var(--sunk)' : c.soft, border: `2px ${t.session ? 'dashed' : 'solid'} ${t.done || t.fixed ? 'var(--line)' : t.session ? c.color : `color-mix(in srgb, ${c.color} 45%, ${c.soft})`}`,
        boxShadow: focused ? '0 0 0 4px var(--glow)' : carried ? '5px 7px 0 var(--shade)' : 'none', opacity: away ? 0 : past && !t.done && t.fixed ? 0.92 : 1,
        touchAction: carried ? 'none' : 'pan-y',
      }}
    >
      <span aria-hidden="true" style={{ flex: 'none', width: narrow ? 4 : 6, background: t.done ? 'var(--faint)' : t.fixed ? 'var(--faint)' : c.color }} />
      <button type="button" data-still onClick={onOpen} aria-label={`edit ${t.title}, ${times}`} style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: short ? 'row' : 'column', alignItems: short ? 'center' : 'stretch', gap: short ? 7 : 0, padding: short ? '0 6px' : narrow ? '3px 5px' : '5px 9px', textAlign: 'left', overflow: 'hidden', cursor: 'inherit' }}>
        <span style={{
          minWidth: 0, fontFamily: FONT.body, fontWeight: 800, fontSize: narrow ? 12.5 : 14.5, lineHeight: 1.2, color: t.done ? DONE.ink : 'var(--text)', textDecoration: t.done ? 'line-through' : 'none', overflow: 'hidden',
          ...(short ? { whiteSpace: 'nowrap', textOverflow: 'ellipsis' } : { display: '-webkit-box', WebkitBoxOrient: 'vertical', WebkitLineClamp: Math.max(1, Math.floor((h - 24) / 17)), overflowWrap: 'break-word', hyphens: 'auto' }),
        }}>{t.title}</span>
        {(!short || !narrow) && <span style={{ flex: 'none', fontFamily: FONT.body, fontWeight: 700, fontSize: narrow ? 11 : 12.5, lineHeight: 1.25, color: t.done ? DONE.ink : 'var(--title)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
          {narrow ? tail ? times : start : times}{!narrow && !short && !block.guessed && !tail ? ` · ${howLong(block.end - block.start)}` : ''}{!narrow && !short && t.session ? ' · planned time' : ''}
        </span>}
        {!narrow && steps && h > 74 && <span style={{ fontFamily: FONT.hand, fontSize: 14.5, lineHeight: 1.25, color: 'var(--muted)' }}>{steps}</span>}
      </button>
      {tick && (
        <button
          type="button" role="checkbox" aria-checked={t.done} aria-label={`mark ${t.title} as ${t.done ? 'not done' : 'done'}`} className="ap-hit" onClick={onToggle} onPointerDown={e => e.stopPropagation()}
          style={{ ...(narrow ? { position: 'absolute', right: 4, bottom: 4, zIndex: 1 } : { position: 'relative' }), alignSelf: short ? 'center' : 'flex-start', flex: 'none', width: narrow ? 17 : short ? 20 : 27, height: narrow ? 17 : short ? 20 : 27, margin: narrow ? 0 : short ? '0 6px 0 0' : '7px 8px 0 0', borderRadius: '50%', border: `${narrow ? 2 : 2.5}px solid ${c.color}`, background: t.done ? c.color : 'var(--paper)', color: 'var(--on-accent)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
        >
          {t.done && <Icon name="check" size={narrow ? 9 : 12} strokeWidth={3.6} />}
        </button>
      )}
      {pull && !tail && <span {...pull} aria-hidden="true" title="pull to make it longer or shorter" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: h < 30 ? 6 : 10, cursor: 'ns-resize', touchAction: 'none', display: 'flex', justifyContent: 'center', alignItems: 'center' }}>{h >= 42 && <span style={{ width: 22, height: 3, borderRadius: 2, background: 'color-mix(in srgb, var(--ink) 35%, transparent)' }} />}</span>}
    </div>
  );
}

/** What has no place in the hours: whenever, all day, several days, or due. */
function LooseRow({ task: t, date, narrow, onOpen, onToggle }: { task: Task; date: string; narrow: boolean } & Pick<GridActions, 'onOpen' | 'onToggle'>) {
  const c = catOf(t.cat);
  // The row already stands under "any time", so only what that does not say is said here.
  const says = whenOf(t, date).replace(/^any time( · about )?/, '');
  return (
    <div
      draggable={!t.fixed}
      onDragStart={e => { e.dataTransfer.setData(DRAG_TYPE, `${t.id}|${t.date}|${date}`); e.dataTransfer.effectAllowed = 'move'; }}
      style={{ display: 'flex', alignItems: 'center', gap: narrow ? 4 : 8, minWidth: 0, minHeight: narrow ? 28 : 44, padding: narrow ? '1px 4px' : '0 9px', borderRadius: narrow ? 9 : 13, background: t.done ? DONE.bg : t.fixed ? 'var(--sunk)' : c.soft, border: `2px solid ${t.done || t.fixed ? 'var(--line)' : `color-mix(in srgb, ${c.color} 45%, ${c.soft})`}` }}
    >
      {!t.fixed && !narrow && (
        <button
          type="button" role="checkbox" aria-checked={t.done} aria-label={`mark ${t.title} as ${t.done ? 'not done' : 'done'}`} className="ap-hit" onClick={() => onToggle(t.id, t.date)}
          style={{ position: 'relative', width: 22, height: 22, flex: 'none', borderRadius: '50%', border: `2.5px solid ${c.color}`, background: t.done ? c.color : 'var(--paper)', color: 'var(--on-accent)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
        >
          {t.done && <Icon name="check" size={11} strokeWidth={3.6} />}
        </button>
      )}
      {t.due && narrow && <Icon name="flag" size={11} strokeWidth={3} color={c.ink} />}
      <button type="button" data-still onClick={() => onOpen(t.id, t.date)} title={`${t.title} · ${whenOf(t, date)}`} style={{ flex: 1, minWidth: 0, minHeight: narrow ? 24 : 42, display: 'flex', alignItems: 'center', gap: 8, textAlign: 'left' }}>
        <span style={{ flex: '0 1 auto', minWidth: 0, fontFamily: FONT.body, fontWeight: 800, fontSize: narrow ? 12 : 14, lineHeight: 1.2, color: t.done ? DONE.ink : 'var(--text)', textDecoration: t.done ? 'line-through' : 'none', overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis' }}>{t.title}</span>
        {!narrow && says && <span style={{ flex: 'none', maxWidth: '55%', marginLeft: 'auto', fontFamily: FONT.body, fontWeight: 700, fontSize: 12.5, color: 'var(--muted)', overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis' }}>{says}</span>}
      </button>
    </div>
  );
}
