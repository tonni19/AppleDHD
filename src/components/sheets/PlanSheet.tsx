'use client';

import { useMemo, useState } from 'react';
import { EDGE, FONT, INK, RED } from '@/lib/constants';
import { addDays, DOW_SHORT, howLong, parseISO, timeRange } from '@/lib/date';
import { plannedOn, planWork, workLeft, type Slot } from '@/lib/plan';
import { dayWord, whenOf } from '@/lib/say';
import { toClock, toMin } from '@/lib/shape';
import { cancelBtnStyle, chipStyle, fieldLabel, primaryBtnStyle } from '@/lib/style';
import type { BestTime, Settings, Task } from '@/lib/types';
import { Icon } from '../icons/Icon';
import { SectionIcon } from '../icons/SectionIcon';
import { Sheet } from '../Sheet';

interface Props {
  task: Task;
  tasks: Task[];
  settings: Settings;
  today: string;
  nowMs: number;
  onClose: () => void;
  onUse: (slots: Slot[]) => void;
  /** Moves the deadline, when that is the way to make it fit. */
  onMoreDays: () => void;
}

const TIMES: [BestTime | null, string][] = [[null, 'whenever'], ['morning', 'mornings'], ['afternoon', 'afternoons'], ['evening', 'evenings']];

/**
 * A suggestion for when to do the work before a deadline. Nothing is on the
 * calendar until it is accepted, any piece can be taken out, and when it does not
 * all fit the sheet says so and offers ways to make it.
 */
export function PlanSheet({ task, tasks, settings, today, nowMs, onClose, onUse, onMoreDays }: Props) {
  const [best, setBest] = useState<BestTime | null>(settings.bestTime);
  const [limit, setLimit] = useState(settings.dailyLimit);
  const [rest, setRest] = useState(settings.restDays);
  const [out, setOut] = useState<ReadonlySet<string>>(() => new Set());
  // The minute the sheet opened: a plan that shifts while it is being read cannot be agreed to.
  const [at] = useState(nowMs);

  const planning = useMemo(() => ({ ...settings, bestTime: best, dailyLimit: limit, restDays: rest }), [settings, best, limit, rest]);
  const plan = useMemo(() => planWork(tasks, task, planning, at), [tasks, task, planning, at]);
  const keyOf = (s: Slot) => `${s.date} ${s.time}`;
  const slots = plan.slots.filter(s => !out.has(keyOf(s)));
  const again = (run: () => void) => { setOut(new Set()); run(); };

  const others = tasks.filter(t => t.id !== task.id);
  const days = Array.from({ length: 60 }, (_, i) => addDays(today, i)).filter(d => d <= task.date).slice(0, 14);
  const top = Math.max(limit, ...days.map(d => plannedOn(others, d) + slots.reduce((n, s) => n + (s.date === d ? s.minutes : 0), 0)));

  // Each way out is only offered when it would really help.
  const helps = (change: Partial<Settings>) => plan.short > 0 && planWork(tasks, task, { ...planning, ...change }, at).short < plan.short;
  const ways: [string, () => void][] = [
    ...(helps({ dailyLimit: limit + 60 }) ? [[`up to ${howLong(limit + 60)} a day`, () => setLimit(limit + 60)] as [string, () => void]] : []),
    ...(rest.length && helps({ restDays: [] }) ? [['use rest days too', () => setRest([])] as [string, () => void]] : []),
    ['give it two more days', onMoreDays],
  ];

  return (
    <Sheet
      onClose={onClose}
      title={`time for ${task.title}`}
      badge={<SectionIcon slot="calendar" size={32} style={{ filter: 'drop-shadow(1px 2px 0 var(--shade))' }} />}
      footer={(
        <>
          <button type="button" onClick={onClose} style={cancelBtnStyle}>not now</button>
          <button type="button" onClick={() => onUse(slots)} disabled={!slots.length} style={{ ...primaryBtnStyle(RED, 'var(--on-accent)'), opacity: slots.length ? 1 : 0.5 }}>use this plan</button>
        </>
      )}
    >
      <p style={{ ...hand, margin: '-4px 0 14px' }}>
        {howLong(workLeft(task))} of work, {whenOf(task) === 'due this day' ? 'due' : whenOf(task)} {dayWord(task.date, today)}. {slots.length ? 'here is one way to do it. nothing is on your calendar yet.' : ''}
      </p>

      <div style={fieldLabel}>best time for you?</div>
      <div role="group" aria-label="best time" style={{ display: 'flex', gap: 6, marginBottom: 15 }}>
        {TIMES.map(([k, name]) => (
          <button key={name} type="button" aria-pressed={best === k} onClick={() => again(() => setBest(k))} style={{ ...chipStyle(best === k ? 'var(--mild-soft)' : 'var(--paper)', best === k ? 'var(--mild-ink)' : 'var(--muted)'), flex: '1 1 auto', justifyContent: 'center', height: 42, padding: '0 4px', fontSize: 13 }}>{name}</button>
        ))}
      </div>

      {slots.length > 0 ? (
        <ul style={{ listStyle: 'none', margin: '0 0 14px', padding: 0, display: 'flex', flexDirection: 'column', gap: 7 }}>
          {slots.map(s => (
            <li key={keyOf(s)} style={{ display: 'flex', alignItems: 'center', gap: 10, minHeight: 52, padding: '4px 5px 4px 13px', borderRadius: 16, background: 'var(--paper)', border: `2px dashed ${EDGE}` }}>
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ display: 'block', fontFamily: FONT.body, fontWeight: 800, fontSize: 15, lineHeight: 1.25, color: 'var(--text)' }}>{dayWord(s.date, today)}</span>
                <span style={{ display: 'block', fontFamily: FONT.body, fontWeight: 700, fontSize: 13.5, lineHeight: 1.3, color: 'var(--muted)' }}>{timeRange(s.time, toClock(toMin(s.time) + s.minutes))} · {howLong(s.minutes)}</span>
              </span>
              <button type="button" className="ap-quiet" onClick={() => setOut(prev => new Set([...prev, keyOf(s)]))} aria-label={`leave out ${dayWord(s.date, today)}`} title="leave this one out" style={{ width: 42, height: 42, borderRadius: 14, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--muted)' }}><Icon name="close" size={15} strokeWidth={3} /></button>
            </li>
          ))}
        </ul>
      ) : <p style={{ ...hand, margin: '0 0 14px' }}>there is no free time left before then.</p>}

      {plan.short > 0 && (
        <div role="note" style={{ marginBottom: 14, padding: '11px 13px', borderRadius: 16, background: 'var(--imp-soft)', border: `2px solid ${EDGE}` }}>
          <div style={{ fontFamily: FONT.body, fontWeight: 800, fontSize: 14.5, lineHeight: 1.35, color: 'var(--imp-ink)', marginBottom: 9 }}>{howLong(plan.short)} does not fit yet. some ways to make it fit:</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7 }}>
            {ways.map(([name, run]) => <button key={name} type="button" onClick={() => again(run)} style={{ ...chipStyle('var(--paper)', 'var(--imp-ink)'), height: 42, padding: '0 13px', fontSize: 13.5 }}>{name}</button>)}
          </div>
        </div>
      )}

      {slots.length > 0 && days.length > 1 && (
        <figure style={{ margin: 0 }}>
          <div role="img" aria-label={`planned work a day: ${days.map(d => `${dayWord(d, today)} ${howLong(plannedOn(others, d) + slots.reduce((n, s) => n + (s.date === d ? s.minutes : 0), 0))}`).join(', ')}`} style={{ position: 'relative', display: 'flex', alignItems: 'flex-end', gap: 4, height: 62 }}>
            {days.map(d => {
              const before = plannedOn(others, d);
              const added = slots.reduce((n, s) => n + (s.date === d ? s.minutes : 0), 0);
              return (
                <div key={d} style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', height: '100%' }}>
                  {added > 0 && <span style={{ height: `${(added / top) * 100}%`, background: 'var(--accent)', border: `2px solid ${INK}`, borderRadius: before ? '6px 6px 0 0' : 6 }} />}
                  {before > 0 && <span style={{ height: `${(before / top) * 100}%`, background: 'var(--sunk)', border: `2px solid ${INK}`, borderTop: added ? 'none' : `2px solid ${INK}`, borderRadius: added ? '0 0 6px 6px' : 6 }} />}
                  {!before && !added && <span style={{ height: 4, borderRadius: 2, background: 'color-mix(in srgb, var(--ink) 18%, transparent)' }} />}
                </div>
              );
            })}
            <span aria-hidden="true" style={{ position: 'absolute', left: 0, right: 0, bottom: `${(limit / top) * 100}%`, borderTop: '2px dashed color-mix(in srgb, var(--ink) 50%, transparent)' }} />
          </div>
          <div aria-hidden="true" style={{ display: 'flex', gap: 4, marginTop: 3 }}>
            {days.map(d => <span key={d} style={{ flex: 1, textAlign: 'center', fontFamily: FONT.hand, fontSize: 13.5, lineHeight: 1.1, color: rest.includes(parseISO(d).getDay()) ? 'var(--faint)' : 'var(--muted)' }}>{DOW_SHORT[parseISO(d).getDay()].slice(0, days.length > 9 ? 2 : 3)}</span>)}
          </div>
          <figcaption style={{ ...hand, marginTop: 7 }}>why these? they are free, and no day goes past {howLong(limit)} of planned work{rest.length ? '. rest days are left alone' : ''}.</figcaption>
        </figure>
      )}
    </Sheet>
  );
}

const hand = { fontFamily: FONT.hand, fontSize: 16, lineHeight: 1.35, color: 'var(--muted)' } as const;
