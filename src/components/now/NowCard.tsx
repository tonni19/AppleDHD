'use client';

import { useState } from 'react';
import { useTick } from '@/hooks/useTick';
import { EDGE, FONT, RED } from '@/lib/constants';
import { hhmm, howLong } from '@/lib/date';
import { nextStep } from '@/lib/logic';
import { minuteOf, timerLength, type NowState } from '@/lib/plan';
import { whenOf } from '@/lib/say';
import { toClock } from '@/lib/shape';
import { cardShell, pressEdge } from '@/lib/style';
import type { Task, Timer } from '@/lib/types';
import { Icon } from '../icons/Icon';
import { SectionIcon } from '../icons/SectionIcon';
import { Ring } from './Ring';

export type Later = 'today' | 'tomorrow' | 'someday';

export interface NowActions {
  onStart: (t: Task) => void;
  onDone: (t: Task) => void;
  onStep: (t: Task, stepId: string) => void;
  /** Shows something else to do instead, and leaves this one where it is. */
  onAnother: (t: Task) => void;
  onLater: (t: Task, when: Later) => void;
  onOpen: (t: Task) => void;
  onFocus: () => void;
  onStop: () => void;
  onExtend: () => void;
  onAdd: () => void;
}

interface Props extends NowActions {
  state: NowState;
  timer: Timer | null;
  nowMs: number;
  today: string;
  alpha: number;
}

const big = (bg: string, ink: string) => ({
  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, height: 54, padding: '0 16px', borderRadius: 18, background: bg, border: pressEdge(bg),
  boxShadow: 'var(--lift)', fontFamily: FONT.display, fontWeight: 700, fontSize: 17, color: ink, whiteSpace: 'nowrap',
} as const);

const quiet = { display: 'inline-flex', alignItems: 'center', gap: 6, height: 42, padding: '0 10px', borderRadius: 14, fontFamily: FONT.display, fontWeight: 600, fontSize: 14.5, color: 'var(--muted)' } as const;

const label = { margin: 0, fontFamily: FONT.hand, fontWeight: 400, fontSize: 18, lineHeight: 1.2, color: 'var(--muted)' } as const;
const titleStyle = { display: 'block', fontFamily: FONT.display, fontWeight: 700, fontSize: 25, lineHeight: 1.15, color: 'var(--text)', overflowWrap: 'anywhere' } as const;

/**
 * The first thing on the page, and the only big one: what to do now.
 *
 * A list asks for a decision before anything can start. This makes the decision
 * and leaves the way out open: start it, put it off without fuss, or see another.
 */
export function NowCard(props: Props) {
  const { state, timer, alpha, today } = props;
  const { task } = state;
  // The one card with a colour of its own: wherever you look first, this is what to do.
  const tint = task && !task.fixed ? 'var(--now)' : 'var(--card)';
  return (
    <section data-tour="now" aria-label="right now" style={{ ...cardShell(alpha, tint), padding: '15px 16px 14px', marginBottom: 16 }}>
      {state.kind === 'timing' && task && timer ? <Timing {...props} task={task} timer={timer} />
        : task && state.kind !== 'soon' && !task.fixed ? <Offer key={`${task.id}|${today}`} {...props} task={task} />
        : <Quiet {...props} />}
    </section>
  );
}

// ---------------------------------------------------------------- something to do

function Offer({ state, task, nowMs, onStart, onDone, onStep, onAnother, onLater, onOpen }: Props & { task: Task }) {
  const [putOff, setPutOff] = useState(false);
  const now = minuteOf(nowMs);
  const step = nextStep(task);
  const room = state.until === null ? null : state.until - now;
  const says = state.kind === 'now' ? 'right now' : state.next ? 'a good one for now' : 'when you are ready';

  return (
    <>
      <p style={label}>{says}</p>
      <button type="button" data-still onClick={() => onOpen(task)} aria-label={`edit ${task.title}`} style={{ width: '100%', minHeight: 42, textAlign: 'left' }}>
        <span style={titleStyle}>{task.title}</span>
        <span style={{ display: 'block', marginTop: 3, fontFamily: FONT.body, fontWeight: 700, fontSize: 14, lineHeight: 1.35, color: 'var(--muted)' }}>
          {whenOf(task)}
          {state.kind === 'now' && room !== null && ` · ${howLong(room)} left`}
          {state.kind === 'pick' && state.next && room !== null && ` · ${howLong(room)} until ${state.next.task.title}`}
        </span>
      </button>

      {step && (
        <button
          type="button" onClick={() => onStep(task, step.id)} aria-label={`tick off the step ${step.text}`}
          style={{ display: 'flex', alignItems: 'center', gap: 10, width: '100%', minHeight: 46, marginTop: 11, padding: '8px 12px', borderRadius: 16, background: 'var(--paper)', border: `2px solid ${EDGE}`, textAlign: 'left' }}
        >
          <span aria-hidden="true" style={{ width: 22, height: 22, flex: 'none', borderRadius: 7, border: `2px solid ${EDGE}` }} />
          <span style={{ minWidth: 0 }}>
            <span style={{ display: 'block', fontFamily: FONT.hand, fontSize: 14.5, lineHeight: 1.1, color: 'var(--muted)' }}>{task.steps?.[0].id === step.id ? 'just the first step' : 'the next step'}</span>
            <span style={{ display: 'block', fontFamily: FONT.body, fontWeight: 800, fontSize: 15.5, lineHeight: 1.25, color: 'var(--text)', overflowWrap: 'anywhere' }}>{step.text}</span>
          </span>
        </button>
      )}

      <div style={{ display: 'flex', gap: 10, marginTop: 13 }}>
        <button type="button" onClick={() => onStart(task)} style={{ ...big(RED, 'var(--on-accent)'), flex: 1.5 }}>
          <Icon name="play" size={16} strokeWidth={2.6} />start · {howLong(timerLength(task))}
        </button>
        <button type="button" onClick={() => onDone(task)} style={{ ...big('var(--paper)', 'var(--mild-ink)'), flex: 1 }}>
          <Icon name="check" size={17} strokeWidth={3} />done
        </button>
      </div>

      {putOff ? (
        <div role="group" aria-label={`put ${task.title} off`} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 7, marginTop: 11 }}>
          {([['today', 'later today'], ['tomorrow', 'tomorrow'], ['someday', 'some day']] as const).map(([when, words]) => (
            <button key={when} type="button" onClick={() => onLater(task, when)} style={{ height: 42, padding: '0 11px', borderRadius: 14, background: 'var(--paper)', border: `2px solid ${EDGE}`, fontFamily: FONT.body, fontWeight: 800, fontSize: 14, color: 'var(--title)' }}>{words}</button>
          ))}
          <button type="button" className="ap-quiet" onClick={() => setPutOff(false)} aria-label="never mind" title="never mind" style={{ ...quiet, width: 42, padding: 0, justifyContent: 'center' }}><Icon name="close" size={15} strokeWidth={3} /></button>
        </div>
      ) : (
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', margin: '7px -6px -6px' }}>
          <button type="button" className="ap-quiet" onClick={() => setPutOff(true)} style={quiet}><Icon name="clock" size={15} strokeWidth={2.6} />not now</button>
          {state.others > 0 && (
            <button type="button" className="ap-quiet" onClick={() => onAnother(task)} style={quiet}><Icon name="refresh" size={15} strokeWidth={2.6} />show me another</button>
          )}
        </div>
      )}
    </>
  );
}

// ---------------------------------------------------------------- the timer is running

/** Minutes and seconds, or hours too once there are any. */
export const digits = (seconds: number) => {
  const s = Math.max(0, Math.floor(seconds));
  const two = (n: number) => String(n).padStart(2, '0');
  return `${s >= 3600 ? `${Math.floor(s / 3600)}:` : ''}${two(Math.floor(s / 60) % 60)}:${two(s % 60)}`;
};

/** Where a running timer stands: how much is left, and whether its time is up. */
export function useTimer(timer: Timer) {
  const now = useTick();
  const gone = Math.max(0, (now - timer.startedAt) / 1000);
  const total = timer.minutes === null ? null : timer.minutes * 60;
  const up = total !== null && gone >= total;
  return { gone, up, part: total === null ? 1 : Math.max(0, 1 - gone / total), shown: total === null || up ? gone : total - gone };
}

function Timing({ task, timer, onDone, onStop, onExtend, onFocus }: Props & { task: Task; timer: Timer }) {
  const { up, part, shown } = useTimer(timer);
  return (
    <>
      <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
        <button type="button" onClick={onFocus} aria-label="open the timer full screen">
          <Ring left={up ? 0 : part} size={104}>
            <span style={{ fontFamily: FONT.display, fontWeight: 700, fontSize: 20, fontVariantNumeric: 'tabular-nums', color: 'var(--text)' }}>{digits(shown)}</span>
          </Ring>
        </button>
        <button type="button" data-still onClick={onFocus} style={{ flex: 1, minWidth: 0, textAlign: 'left' }}>
          <span style={{ ...label, display: 'block' }}>{up ? 'time is up. how is it going?' : 'you are on it'}</span>
          <span style={{ ...titleStyle, fontSize: 21 }}>{task.title}</span>
          {nextStep(task) && <span style={{ display: 'block', marginTop: 3, fontFamily: FONT.body, fontWeight: 700, fontSize: 14, lineHeight: 1.3, color: 'var(--muted)' }}>{nextStep(task)?.text}</span>}
        </button>
      </div>
      <div style={{ display: 'flex', gap: 9, marginTop: 13 }}>
        <button type="button" onClick={() => onDone(task)} style={{ ...big('var(--mild)', 'var(--mild-on)'), flex: 1.2, padding: '0 8px' }}><Icon name="check" size={17} strokeWidth={3} />done</button>
        <button type="button" onClick={onExtend} style={{ ...big('var(--paper)', 'var(--title)'), flex: 1, padding: '0 8px', fontSize: 15.5 }}>5 more</button>
        <button type="button" onClick={onStop} style={{ ...big('var(--paper)', 'var(--title)'), flex: 1, padding: '0 8px', fontSize: 15.5 }}>stop here</button>
      </div>
    </>
  );
}

// ---------------------------------------------------------------- nothing to start

/** A class, a wait, or an empty day: nothing is asked, so nothing shouts. */
function Quiet({ state, nowMs, onOpen, onAdd }: Props) {
  const now = minuteOf(nowMs);
  const { kind, task, until, next } = state;
  const line = kind === 'now' && until !== null ? `until ${hhmm(toClock(until))} · ${howLong(until - now)} left`
    : kind === 'soon' && until !== null ? `starts at ${hhmm(toClock(until))}`
    : kind === 'clear' ? 'nothing is waiting for you today. rest counts too.'
    : 'nothing planned today. add something small, or leave it free.';
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 13 }}>
      <SectionIcon slot={kind === 'clear' ? 'brand' : 'today'} size={54} style={{ filter: 'drop-shadow(2px 2px 0 var(--shade))' }} />
      <button type="button" data-still onClick={task ? () => onOpen(task) : onAdd} style={{ flex: 1, minWidth: 0, minHeight: 54, textAlign: 'left' }}>
        <span style={{ ...label, display: 'block' }}>
          {kind === 'now' ? 'right now' : kind === 'soon' && until !== null ? (until - now <= 10 ? `in ${howLong(until - now)}. time to get ready` : `free for ${howLong(until - now)}, then`) : kind === 'clear' ? 'all done' : 'a clear day'}
        </span>
        {task && <span style={{ ...titleStyle, fontSize: 22 }}>{task.title}</span>}
        <span style={{ display: 'block', marginTop: 2, fontFamily: FONT.body, fontWeight: 700, fontSize: 14, lineHeight: 1.35, color: 'var(--muted)' }}>
          {line}{kind === 'now' && next ? `, then ${next.task.title}` : ''}
        </span>
      </button>
    </div>
  );
}
