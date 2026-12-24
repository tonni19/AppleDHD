'use client';

import { useState, type ReactNode } from 'react';
import { CARD, catOf, EDGE, FONT } from '@/lib/constants';
import { hhmm, howLong } from '@/lib/date';
import { nextStep, somedayTasks, tasksForDate } from '@/lib/logic';
import { agendaOn, loose, minuteOf, type Block } from '@/lib/plan';
import { whenOf } from '@/lib/say';
import { toClock } from '@/lib/shape';
import { cardShell, chipStyle, rowShell, shadowRow } from '@/lib/style';
import type { Task } from '@/lib/types';
import { Icon } from '../icons/Icon';
import { SectionIcon } from '../icons/SectionIcon';
import { TaskRow } from '../TaskRow';
import { DeleteButton } from '../ui/primitives';
import type { HomeProps } from './cards';

const heading = { margin: 0, fontFamily: FONT.display, fontWeight: 700, fontSize: 18, lineHeight: 1.2, color: 'var(--text)' } as const;

// ---------------------------------------------------------------- today, in order

/**
 * What is left of today, as the day will go: what has a time in its place, the
 * free time between, then what can be done whenever. Whatever the card above is
 * already about is left out, so nothing is on the page twice.
 */
export function TodayFlow(props: HomeProps) {
  const { data, today, nowMs } = props;
  const alpha = data.settings.cardOpacity;
  const now = minuteOf(nowMs);
  const entries = agendaOn(data.tasks, today, data.settings, now).filter(e => !(e.kind === 'block' && e.block.task.id === props.nowId) && !(e.kind === 'due' && e.task.id === props.nowId));
  // A due time has its place in the day above, so the list below does not repeat it.
  const any = loose(data.tasks, today).filter(t => !t.done && t.id !== props.nowId && !(t.due && t.time));
  // Its time went by and it was not ticked: still today's, and nothing to be sorry about.
  const listed = new Set(entries.map(e => (e.kind === 'block' ? e.block.task.id : e.kind === 'due' ? e.task.id : '')));
  const earlier = tasksForDate(data.tasks, today).filter(t => !t.done && !t.fixed && t.time && !t.due && t.id !== props.nowId && !listed.has(t.id) && !any.includes(t));
  const done = tasksForDate(data.tasks, today).filter(t => t.done);
  const real = entries.some(e => e.kind !== 'free');
  if (!data.settings.sections.today || (!real && !any.length && !earlier.length && !done.length)) return <div data-tour="today" />;
  const row = (t: Task) => <TaskRow key={t.id} task={t} on={today} alpha={alpha} onToggle={props.onToggleTask} onEdit={id => props.onEditTask(id, today)} />;

  return (
    <section data-tour="today" aria-label="today" style={{ ...cardShell(alpha, CARD), padding: '6px 13px 8px 11px', marginBottom: 16 }}>
      {real && (
        <Part title="the rest of today" action={<OpenDay onClick={() => props.onOpenDay(today)} />}>
          <ol style={{ listStyle: 'none', margin: 0, padding: 0 }}>
            {entries.map((e, i) => (
              <Line key={e.key} at={e.kind === 'block' && e.block.start <= now ? 'now' : hhmm(toClock(e.at))} last={i === entries.length - 1} quiet={e.kind === 'free'}>
                {e.kind === 'free' ? (
                  <button type="button" onClick={() => props.grid.onSlot(today, toClock(Math.ceil(e.at / 15) * 15))} aria-label={`free for ${howLong(e.end - e.at)}, add something`} style={{ display: 'flex', alignItems: 'center', gap: 7, width: '100%', minHeight: 42, padding: '0 12px', borderRadius: 15, border: '2.5px dashed color-mix(in srgb, var(--ink) 40%, transparent)', background: 'transparent', fontFamily: FONT.hand, fontSize: 16.5, color: 'var(--title)', textAlign: 'left' }}>
                    free for {howLong(e.end - e.at)}
                    <span aria-hidden="true" style={{ marginLeft: 'auto', opacity: 0.7 }}><Icon name="plus" size={14} strokeWidth={3} /></span>
                  </button>
                ) : e.kind === 'due' ? <Entry task={e.task} says={`due ${hhmm(toClock(e.at))}`} alpha={alpha} {...props} />
                  : <Entry task={e.block.task} says={saysOf(e.block)} alpha={alpha} {...props} />}
              </Line>
            ))}
          </ol>
        </Part>
      )}

      {any.length + earlier.length > 0 && (
        <Part title={earlier.length ? 'still open today' : props.nowId || real ? 'any time today' : 'today'} action={real ? undefined : <OpenDay onClick={() => props.onOpenDay(today)} />}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>{[...earlier, ...any].map(row)}</div>
        </Part>
      )}

      {done.length > 0 && <Fold title={`${done.length} done today`} icon="check">{done.map(row)}</Fold>}
    </section>
  );
}

const saysOf = (b: Block) => (b.guessed ? whenOf(b.task) : `${whenOf(b.task)} · ${howLong(b.end - b.start)}`);

function OpenDay({ onClick }: { onClick: () => void }) {
  return <button type="button" className="ap-quiet" onClick={onClick} style={{ display: 'inline-flex', alignItems: 'center', gap: 4, height: 42, padding: '0 9px', borderRadius: 13, fontFamily: FONT.display, fontWeight: 600, fontSize: 14.5, color: 'var(--title)' }}>whole day<Icon name="chevronRight" size={14} strokeWidth={3} /></button>;
}

function Part({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <div style={{ marginBottom: 8 }}>
      <div style={{ display: 'flex', alignItems: 'center', minHeight: 44, padding: '0 0 0 4px' }}>
        <h2 style={{ ...heading, flex: 1 }}>{title}</h2>
        {action}
      </div>
      {children}
    </div>
  );
}

/** One moment of the day: the hour on the left, a line running down to the next one. */
function Line({ at, last, quiet, children }: { at: string; last: boolean; quiet: boolean; children: ReactNode }) {
  return (
    <li style={{ display: 'grid', gridTemplateColumns: '50px 16px minmax(0,1fr)', columnGap: 5 }}>
      <span style={{ paddingTop: quiet ? 12 : 14, textAlign: 'right', fontFamily: FONT.body, fontWeight: 800, fontSize: 12.5, lineHeight: 1.3, fontVariantNumeric: 'tabular-nums', color: at === 'now' ? 'var(--accent-ink)' : 'var(--title)', opacity: quiet ? 0.75 : 1 }}>{at}</span>
      <span aria-hidden="true" style={{ position: 'relative' }}>
        {!last && <span style={{ position: 'absolute', left: 6.75, top: 22, bottom: -20, width: 2.5, background: 'color-mix(in srgb, var(--ink) 35%, transparent)' }} />}
        <span style={{ position: 'absolute', left: quiet ? 4 : 2, top: quiet ? 17 : 17, width: quiet ? 8 : 12, height: quiet ? 8 : 12, boxSizing: 'border-box', borderRadius: '50%', background: at === 'now' ? 'var(--accent)' : quiet ? 'var(--faint)' : 'var(--paper)', border: quiet ? 'none' : `2px solid ${EDGE}` }} />
      </span>
      <div style={{ paddingBottom: 9 }}>{children}</div>
    </li>
  );
}

/** A task in its place in the day. Smaller than a full row, because the hour is already beside it. */
function Entry({ task: t, says, alpha, onToggleTask, onEditTask }: HomeProps & { task: Task; says: string; alpha: number }) {
  const c = catOf(t.cat);
  const step = nextStep(t);
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6, borderRadius: 17, ...rowShell(alpha, t.fixed ? 'var(--sunk)' : 'var(--paper)'), border: `2px solid ${t.fixed ? 'transparent' : EDGE}`, boxShadow: shadowRow }}>
      <button type="button" data-still onClick={() => onEditTask(t.id, t.date)} aria-label={`edit ${t.title}`} style={{ flex: 1, minWidth: 0, minHeight: 46, padding: '6px 4px 7px 12px', textAlign: 'left' }}>
        <span style={{ display: 'block', fontFamily: FONT.body, fontWeight: 800, fontSize: 15.5, lineHeight: 1.25, color: 'var(--text)', overflowWrap: 'anywhere' }}>{t.title}</span>
        <span style={{ display: 'block', fontFamily: FONT.body, fontWeight: 700, fontSize: 12.5, lineHeight: 1.35, color: 'var(--muted)' }}>{says}{t.session ? ' · planned time' : ''}</span>
        {step && <span style={{ display: 'block', fontFamily: FONT.hand, fontSize: 15, lineHeight: 1.2, color: 'var(--muted)' }}>next: {step.text}</span>}
      </button>
      {!t.fixed && (
        <button type="button" role="checkbox" aria-checked={false} aria-label={`mark ${t.title} as done`} onClick={() => onToggleTask(t.id, t.date)} style={{ flex: 'none', width: 46, height: 46, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <span aria-hidden="true" style={{ width: 28, height: 28, borderRadius: '50%', boxSizing: 'border-box', border: `3px solid ${c.color}`, background: c.soft }} />
        </button>
      )}
    </div>
  );
}

/** Kept out of the way until it is asked for, with how much there is in its name. */
function Fold({ title, icon, children }: { title: string; icon: 'check' | 'clock'; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <button type="button" data-still onClick={() => setOpen(v => !v)} aria-expanded={open} style={{ display: 'flex', alignItems: 'center', gap: 8, width: '100%', minHeight: 44, padding: '0 6px', textAlign: 'left', fontFamily: FONT.display, fontWeight: 600, fontSize: 15.5, color: 'var(--title)' }}>
        <Icon name={icon} size={16} strokeWidth={3} />{title}
        <span aria-hidden="true" style={{ marginLeft: 'auto' }}><Icon name={open ? 'chevronUp' : 'chevronDown'} size={16} strokeWidth={2.8} /></span>
      </button>
      {open && <div style={{ display: 'flex', flexDirection: 'column', gap: 9, marginTop: 4 }}>{children}</div>}
    </div>
  );
}

// ---------------------------------------------------------------- some day

/** Things without a date. They ask for nothing; each can be brought to today in one tap. */
export function SomedayCard(props: HomeProps & { fixed?: boolean }) {
  const { data, fixed } = props;
  const list = somedayTasks(data.tasks);
  const [open, setOpen] = useState(false);
  if (!list.length) return null;
  const shown = fixed || open;
  const label = (
    <>
      <SectionIcon slot="someday" size={30} color="var(--text)" strokeWidth={2.6} style={{ flex: 'none', filter: 'drop-shadow(1px 2px 0 var(--shade))' }} />
      <span style={{ flex: 1 }}>
        <span style={{ ...heading, display: 'block', color: 'var(--title)' }}>some day</span>
        <span style={{ display: 'block', fontFamily: FONT.hand, fontSize: 15, lineHeight: 1.25, color: 'var(--muted)' }}>{list.length === 1 ? 'one thing' : `${list.length} things`}, no hurry</span>
      </span>
    </>
  );
  const bar = { display: 'flex', alignItems: 'center', gap: 10, width: '100%', minHeight: 42, margin: 0, textAlign: 'left' } as const;
  return (
    <section style={{ ...cardShell(data.settings.cardOpacity, CARD), padding: shown ? '14px 14px 15px' : '12px 14px', marginBottom: 14 }}>
      {fixed ? <h2 style={bar}>{label}</h2> : (
        <button type="button" data-still onClick={() => setOpen(v => !v)} aria-expanded={open} style={bar}>{label}<Icon name={open ? 'chevronUp' : 'chevronDown'} size={17} strokeWidth={2.8} color="var(--muted)" /></button>
      )}
      {shown && (
        <ul style={{ listStyle: 'none', margin: '12px 0 0', padding: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
          {list.slice(0, fixed ? 6 : 30).map(t => (
            <li key={t.id} style={{ display: 'flex', alignItems: 'center', gap: 7, padding: '3px 6px 3px 12px', borderRadius: 16, ...rowShell(data.settings.cardOpacity), border: `2px solid ${EDGE}` }}>
              <button type="button" data-still onClick={() => props.onEditTask(t.id, t.date)} aria-label={`edit ${t.title}`} style={{ flex: 1, minWidth: 0, minHeight: 42, textAlign: 'left', fontFamily: FONT.body, fontWeight: 800, fontSize: 14.5, lineHeight: 1.3, color: 'var(--text)', overflowWrap: 'anywhere' }}>{t.title}</button>
              <button type="button" onClick={() => props.onBringToToday([t.id])} aria-label={`do ${t.title} today`} style={{ ...chipStyle('var(--soft)', 'var(--muted)'), flex: 'none', height: 40, padding: '0 12px', fontSize: 13.5 }}>today</button>
            </li>
          ))}
          {fixed && list.length > 6 && <li style={{ textAlign: 'center', fontFamily: FONT.hand, fontSize: 15, color: 'var(--muted)' }}>and {list.length - 6} more</li>}
        </ul>
      )}
    </section>
  );
}

// ---------------------------------------------------------------- gentle offers

function OfferLine({ title, says, action, onAction, alpha }: { title: string; says: string; action: string; onAction: () => void; alpha: number }) {
  return (
    <section style={{ ...cardShell(alpha, CARD), display: 'flex', alignItems: 'center', gap: 11, padding: '10px 11px 10px 15px', marginBottom: 14 }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <h2 style={{ ...heading, fontSize: 16, color: 'var(--title)', overflowWrap: 'anywhere' }}>{title}</h2>
        <div style={{ fontFamily: FONT.hand, fontSize: 15.5, lineHeight: 1.25, color: 'var(--muted)' }}>{says}</div>
      </div>
      <button type="button" onClick={onAction} style={{ ...chipStyle('var(--soft)', 'var(--muted)'), flex: 'none', height: 44, padding: '0 14px', fontSize: 14 }}>{action}</button>
    </section>
  );
}

/** Planned work that went by unused gets a new time in one tap instead of a red mark. */
export function MissedCard(props: HomeProps) {
  const t = props.missed[0];
  if (!t) return null;
  return <OfferLine alpha={props.data.settings.cardOpacity} title={`time for ${t.title} went by`} says="plans move. want a new time for it?" action="find one" onAction={() => props.onFindTime(t.id)} />;
}

/** In the evening, once, an offer to close the day. */
export function WrapCard(props: HomeProps) {
  if (!props.wrapDue) return null;
  return <OfferLine alpha={props.data.settings.cardOpacity} title="close the day?" says="see what you did, and give the rest a place" action="have a look" onAction={props.onWrapUp} />;
}

// ---------------------------------------------------------------- slipped past, for a short screen

/** The same offer as the wide card, folded to one line: old things must never push today off the page. */
export function SlippedLine({ tasks, alpha, ...props }: HomeProps & { tasks: Task[]; alpha: number; ago: (t: Task) => string }) {
  const [open, setOpen] = useState(false);
  return (
    <section aria-label="slipped past" style={{ ...cardShell(alpha, CARD), padding: '8px 10px 8px 15px', marginBottom: 14 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
        <button type="button" data-still onClick={() => setOpen(v => !v)} aria-expanded={open} style={{ flex: 1, minWidth: 0, minHeight: 46, display: 'flex', alignItems: 'center', gap: 8, textAlign: 'left' }}>
          <span style={{ minWidth: 0 }}>
            <span style={{ ...heading, display: 'block', fontSize: 16, color: 'var(--title)' }}>{tasks.length === 1 ? 'one thing slipped past' : `${tasks.length} things slipped past`}</span>
            <span style={{ display: 'block', fontFamily: FONT.hand, fontSize: 15.5, lineHeight: 1.2, color: 'var(--muted)' }}>it happens. still want {tasks.length === 1 ? 'it' : 'them'}?</span>
          </span>
          <Icon name={open ? 'chevronUp' : 'chevronDown'} size={15} strokeWidth={2.8} color="var(--muted)" />
        </button>
        <button type="button" onClick={() => props.onBringToToday(tasks.map(t => t.id))} style={{ ...chipStyle('var(--soft)', 'var(--muted)'), flex: 'none', height: 44, padding: '0 13px', fontSize: 14 }}>{tasks.length === 1 ? 'today' : 'all today'}</button>
      </div>
      {open && (
        <ul style={{ listStyle: 'none', margin: '8px 5px 7px 0', padding: 0, display: 'flex', flexDirection: 'column', gap: 7 }}>
          {tasks.slice(0, 12).map(t => (
            <li key={t.id} style={{ display: 'flex', alignItems: 'center', gap: 7, padding: '4px 6px 4px 12px', borderRadius: 16, ...rowShell(alpha), border: `2px solid ${EDGE}` }}>
              <button type="button" data-still onClick={() => props.onEditTask(t.id, t.date)} aria-label={`edit ${t.title}`} style={{ flex: 1, minWidth: 0, minHeight: 42, textAlign: 'left' }}>
                <span style={{ display: 'block', fontFamily: FONT.body, fontWeight: 800, fontSize: 14.5, lineHeight: 1.25, color: 'var(--text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.title}</span>
                <span style={{ display: 'block', fontFamily: FONT.hand, fontSize: 14.5, lineHeight: 1.2, color: 'var(--muted)' }}>{props.ago(t)}</span>
              </button>
              <button type="button" onClick={() => props.onToggleTask(t.id, t.date)} style={{ ...chipStyle('var(--mild-soft)', 'var(--mild-ink)'), flex: 'none', height: 40, padding: '0 11px', fontSize: 13 }}>did it</button>
              <button type="button" onClick={() => props.onBringToToday([t.id])} style={{ ...chipStyle('var(--soft)', 'var(--muted)'), flex: 'none', height: 40, padding: '0 11px', fontSize: 13 }}>today</button>
              <DeleteButton label={`let ${t.title} go`} onClick={() => props.onDeleteTask(t.id, t.date)} />
            </li>
          ))}
          {tasks.length > 12 && <li style={{ textAlign: 'center', fontFamily: FONT.hand, fontSize: 15, color: 'var(--muted)' }}>and {tasks.length - 12} more</li>}
        </ul>
      )}
    </section>
  );
}
