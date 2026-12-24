'use client';

import { EDGE, FONT, RED } from '@/lib/constants';
import { addDays, howLong } from '@/lib/date';
import { isOpen, tasksForDate } from '@/lib/logic';
import { blocksOn } from '@/lib/plan';
import { whenOf } from '@/lib/say';
import { chipStyle, primaryBtnStyle } from '@/lib/style';
import type { Task } from '@/lib/types';
import type { Later } from '../now/NowCard';
import { Icon } from '../icons/Icon';
import { SectionIcon } from '../icons/SectionIcon';
import { Sheet } from '../Sheet';

interface Props {
  tasks: Task[];
  today: string;
  onDone: (t: Task) => void;
  onLater: (t: Task, when: Later) => void;
  onAllTomorrow: (ids: Task[]) => void;
  onClose: () => void;
  onFinish: () => void;
}

/**
 * Closing the day. It begins with what did happen, because that is what a list of
 * leftovers hides, and then gives each leftover somewhere to go, so tomorrow does
 * not start with a pile.
 */
export function WrapSheet({ tasks, today, onDone, onLater, onAllTomorrow, onClose, onFinish }: Props) {
  const list = tasksForDate(tasks, today);
  const done = list.filter(t => t.done);
  const left = list.filter(isOpen);
  const single = left.filter(t => !t.repeat);
  const first = blocksOn(tasks, addDays(today, 1)).find(b => !b.tail && !b.task.done);
  const spent = done.reduce((n, t) => n + (t.worked ?? 0), 0);

  return (
    <Sheet
      onClose={onClose}
      title="how did today go?"
      badge={<SectionIcon slot="today" size={32} style={{ filter: 'drop-shadow(1px 2px 0 var(--shade))' }} />}
      footer={<button type="button" onClick={onFinish} style={primaryBtnStyle(RED, 'var(--on-accent)')}>{left.length ? 'that will do for today' : 'good night'}</button>}
    >
      <div style={{ marginBottom: 16, padding: '12px 14px', borderRadius: 18, background: 'var(--mild-soft)', border: `2px solid ${EDGE}` }}>
        <div style={{ fontFamily: FONT.display, fontWeight: 700, fontSize: 18, lineHeight: 1.25, color: 'var(--mild-ink)' }}>
          {done.length ? `you did ${done.length} ${done.length === 1 ? 'thing' : 'things'}${spent >= 5 ? `, with ${howLong(spent)} on the timer` : ''}` : 'some days are for getting through'}
        </div>
        <div style={{ fontFamily: FONT.hand, fontSize: 16, lineHeight: 1.35, color: 'var(--mild-ink)' }}>{done.length ? done.map(t => t.title).slice(0, 6).join(' · ') : 'tomorrow is a new page.'}</div>
      </div>

      {left.length > 0 && (
        <>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minHeight: 42, marginBottom: 7 }}>
            <h3 style={{ flex: 1, margin: 0, fontFamily: FONT.display, fontWeight: 700, fontSize: 17, color: 'var(--title)' }}>still open</h3>
            {single.length > 1 && <button type="button" onClick={() => onAllTomorrow(single)} style={{ ...chipStyle('var(--soft)', 'var(--muted)'), height: 42, padding: '0 13px', fontSize: 13.5 }}>all to tomorrow</button>}
          </div>
          <ul style={{ listStyle: 'none', margin: '0 0 16px', padding: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
            {left.map(t => (
              <li key={t.id} style={{ padding: '9px 11px 10px', borderRadius: 17, background: 'var(--paper)', border: `2px solid ${EDGE}` }}>
                <div style={{ fontFamily: FONT.body, fontWeight: 800, fontSize: 15, lineHeight: 1.3, color: 'var(--text)', overflowWrap: 'anywhere' }}>{t.title}</div>
                <div style={{ fontFamily: FONT.body, fontWeight: 700, fontSize: 12.5, color: 'var(--muted)', marginBottom: 8 }}>{whenOf(t, today)}</div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  <button type="button" onClick={() => onDone(t)} style={small('var(--paper)', 'var(--mild-ink)')}><Icon name="check" size={13} strokeWidth={3.2} />i did it</button>
                  {t.repeat
                    ? <button type="button" onClick={() => onLater(t, 'someday')} style={small('var(--paper)', 'var(--title)')}>skip today</button>
                    : (
                      <>
                        <button type="button" onClick={() => onLater(t, 'tomorrow')} style={small('var(--paper)', 'var(--title)')}>tomorrow</button>
                        {!t.session && <button type="button" onClick={() => onLater(t, 'someday')} style={small('var(--paper)', 'var(--title)')}>some day</button>}
                      </>
                    )}
                </div>
              </li>
            ))}
          </ul>
        </>
      )}

      {first && <p style={{ margin: '0 0 14px', fontFamily: FONT.hand, fontSize: 16.5, lineHeight: 1.35, color: 'var(--muted)' }}>tomorrow starts with {first.task.title}, {whenOf(first.task)}.</p>}
    </Sheet>
  );
}

const small = (bg: string, ink: string) => ({ ...chipStyle(bg, ink), height: 42, padding: '0 13px', fontSize: 13.5 });
