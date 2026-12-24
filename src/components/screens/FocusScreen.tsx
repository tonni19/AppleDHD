'use client';

import { useEffect, useState } from 'react';
import { useLayout } from '@/hooks/useLayout';
import { EDGE, FONT } from '@/lib/constants';
import { howLong } from '@/lib/date';
import { stepDone } from '@/lib/logic';
import type { Task, Timer } from '@/lib/types';
import { Icon } from '../icons/Icon';
import { digits, useTimer } from '../now/NowCard';
import { Ring } from '../now/Ring';

interface Props {
  task: Task;
  timer: Timer;
  onDone: () => void;
  onStop: () => void;
  onExtend: () => void;
  onStep: (stepId: string) => void;
  onAddStep: (text: string) => void;
}

/** Keeps the screen on while it is being looked at, where the device can. */
function useAwake() {
  useEffect(() => {
    let lock: { release: () => Promise<void> } | null = null;
    let gone = false;
    const ask = () => {
      if (document.visibilityState !== 'visible' || !('wakeLock' in navigator)) return;
      navigator.wakeLock.request('screen').then(l => { if (gone) void l.release(); else lock = l; }, () => undefined);
    };
    ask();
    document.addEventListener('visibilitychange', ask);
    return () => { gone = true; document.removeEventListener('visibilitychange', ask); void lock?.release().catch(() => undefined); };
  }, []);
}

/** One task and nothing else: how much time is left, the steps, and a kind way out. */
export function FocusScreen({ task, timer, onDone, onStop, onExtend, onStep, onAddStep }: Props) {
  const { mode } = useLayout();
  const { up, part, shown, gone } = useTimer(timer);
  const [text, setText] = useState('');
  useAwake();
  const size = mode === 'landscape' ? 190 : 268;
  const wide = mode === 'landscape';
  const btn = (bg: string, ink: string, grow: number) => ({
    flex: grow, height: 58, borderRadius: 19, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, background: bg, border: `2px solid ${EDGE}`,
    boxShadow: 'var(--lift)', fontFamily: FONT.display, fontWeight: 700, fontSize: 17, color: ink, whiteSpace: 'nowrap',
  } as const);

  return (
    <div style={{ maxWidth: wide ? 760 : 460, minHeight: '100%', margin: '0 auto', display: 'flex', flexDirection: wide ? 'row' : 'column', alignItems: 'center', justifyContent: 'center', gap: wide ? 30 : 0 }}>
      <Ring left={up ? 0 : part} size={size}>
        <span style={{ fontFamily: FONT.display, fontWeight: 700, fontSize: wide ? 36 : 50, lineHeight: 1, fontVariantNumeric: 'tabular-nums', color: 'var(--text)' }}>{digits(shown)}</span>
        <span style={{ marginTop: 5, fontFamily: FONT.hand, fontSize: 17, lineHeight: 1.15, color: 'var(--muted)' }}>{up ? 'so far' : timer.minutes === null ? 'and counting' : 'left'}</span>
      </Ring>

      <div style={{ width: '100%', minWidth: 0 }}>
        <h2 style={{ margin: wide ? 0 : '20px 0 0', textAlign: wide ? 'left' : 'center', fontFamily: FONT.display, fontWeight: 700, fontSize: 27, lineHeight: 1.15, color: 'var(--text)', overflowWrap: 'anywhere' }}>{task.title}</h2>
        <p aria-live="polite" style={{ margin: '5px 0 18px', textAlign: wide ? 'left' : 'center', fontFamily: FONT.hand, fontSize: 18, lineHeight: 1.3, color: 'var(--muted)' }}>
          {up ? `that was ${howLong(timer.minutes ?? 0)}. carry on, or call it done?` : gone < 60 ? 'only this. everything else can wait.' : task.note?.split('\n')[0] ?? 'only this. everything else can wait.'}
        </p>

        <ul style={{ listStyle: 'none', margin: '0 0 10px', padding: 0, display: 'flex', flexDirection: 'column', gap: 7 }}>
          {task.steps?.map(s => {
            const done = stepDone(task, s);
            return (
              <li key={s.id}>
                <button type="button" role="checkbox" aria-checked={done} onClick={() => onStep(s.id)} style={{ display: 'flex', alignItems: 'center', gap: 11, width: '100%', minHeight: 48, padding: '7px 13px', borderRadius: 16, background: done ? 'var(--sunk)' : 'var(--paper)', border: `2px solid ${EDGE}`, textAlign: 'left' }}>
                  <span aria-hidden="true" style={{ width: 24, height: 24, flex: 'none', borderRadius: 8, border: `2px solid ${EDGE}`, background: done ? 'var(--mild)' : 'var(--paper)', color: 'var(--paper)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{done && <Icon name="check" size={13} strokeWidth={3.6} />}</span>
                  <span style={{ minWidth: 0, fontFamily: FONT.body, fontWeight: 800, fontSize: 15.5, lineHeight: 1.3, color: done ? 'var(--muted)' : 'var(--text)', textDecoration: done ? 'line-through' : 'none', overflowWrap: 'anywhere' }}>{s.text}</span>
                </button>
              </li>
            );
          })}
        </ul>
        <form onSubmit={e => { e.preventDefault(); if (text.trim()) onAddStep(text.trim()); setText(''); }} style={{ display: 'flex', gap: 8, marginBottom: 20 }}>
          <input value={text} onChange={e => setText(e.target.value)} placeholder={task.steps?.length ? 'another step' : 'what is the first tiny step?'} aria-label="add a step" style={{ flex: 1, minWidth: 0, height: 46, borderRadius: 15, border: '2.5px dashed color-mix(in srgb, var(--ink) 50%, transparent)', background: 'transparent', padding: '0 13px', fontFamily: FONT.body, fontWeight: 700, fontSize: 15, color: 'var(--text)' }} />
          {text.trim() && <button type="submit" aria-label="add this step" style={{ width: 46, height: 46, borderRadius: 15, border: `2px solid ${EDGE}`, background: 'var(--mild-soft)', color: 'var(--mild-ink)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon name="plus" size={17} strokeWidth={3} /></button>}
        </form>

        <div style={{ display: 'flex', gap: 10 }}>
          <button type="button" onClick={onDone} style={btn('var(--mild)', 'var(--mild-on)', 1.4)}><Icon name="check" size={18} strokeWidth={3} />done</button>
          <button type="button" onClick={onExtend} style={btn('var(--paper)', 'var(--title)', 1)}>5 more</button>
          <button type="button" onClick={onStop} style={btn('var(--paper)', 'var(--title)', 1)}>stop here</button>
        </div>
        <p style={{ margin: '12px 0 0', textAlign: 'center', fontFamily: FONT.hand, fontSize: 15.5, color: 'var(--muted)' }}>stopping keeps the time you put in</p>
      </div>
    </div>
  );
}
