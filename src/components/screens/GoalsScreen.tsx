'use client';

import { EDGE, FONT } from '@/lib/constants';
import { addDays, parseISO, pretty } from '@/lib/date';
import { goalStats, hrs } from '@/lib/logic';
import { chipStyle, dashedFooterStyle, heading, pressEdge } from '@/lib/style';
import type { Goal, Timer } from '@/lib/types';
import { Elapsed } from '../GoalTimer';
import { Icon } from '../icons/Icon';
import { SectionIcon } from '../icons/SectionIcon';
import { DeleteButton, EmptyState, IconButton } from '../ui/primitives';

interface Props {
  goals: Goal[];
  today: string;
  timer: Timer | null;
  onAdd: () => void;
  onEdit: (id: string) => void;
  onDelete: (id: string) => void;
  onNudge: (id: string, delta: number) => void;
  onSetHours: (id: string) => void;
  onArchive: (id: string, archived: boolean) => void;
  onStartTimer: (id: string) => void;
  onStopTimer: () => void;
}

export function GoalsScreen(props: Props) {
  const { goals, onAdd, onDelete, onArchive } = props;
  const active = goals.filter(g => !g.archived);
  const archived = goals.filter(g => g.archived);

  return (
    <>
      {active.length === 0 && archived.length === 0 && (
        <EmptyState
          icon={<SectionIcon slot="goals" size={44} />}
          title="no goals yet"
          hint="set something you want to chip away at — so many hours a day, over so many days."
        />
      )}

      <div style={grid(330)}>
        {active.map(g => (
          <GoalCard
            {...props}
            key={g.id}
            goal={g}
          />
        ))}
      </div>

      <button type="button" onClick={onAdd} style={dashedFooterStyle('var(--mild-ink)', active.length ? 14 : 18)}>
        <Icon name="plus" size={17} strokeWidth={3} />new goal
      </button>

      {archived.length > 0 && (
        <>
          <div style={{ ...heading, fontSize: 17, margin: '22px 0 10px', color: 'var(--muted)' }}>finished</div>
          <div style={grid(330)}>
            {archived.map(g => (
              <div key={g.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '11px 12px', borderRadius: 18, background: 'var(--sunk)', border: `2px solid ${EDGE}` }}>
                <div style={{ flex: 1, minWidth: 0, fontFamily: FONT.body, fontWeight: 800, fontSize: 14.5, color: 'var(--muted)', textDecoration: 'line-through' }}>{g.name}</div>
                <IconButton icon="refresh" label={`restore ${g.name}`} onClick={() => onArchive(g.id, false)} size={42} iconSize={17} bg="var(--mild-soft)" color="var(--mild-ink)" />
                <DeleteButton label={`delete ${g.name}`} onClick={() => onDelete(g.id)} />
              </div>
            ))}
          </div>
        </>
      )}
    </>
  );
}

/** One column on a phone, as many as fit elsewhere. */
const grid = (min: number) => ({ display: 'grid', gridTemplateColumns: `repeat(auto-fill, minmax(min(100%, ${min}px), 1fr))`, gap: 14, alignItems: 'start' });

interface CardProps {
  goal: Goal;
  today: string;
  timer: Timer | null;
  onEdit: (id: string) => void;
  onDelete: (id: string) => void;
  onNudge: (id: string, delta: number) => void;
  onSetHours: (id: string) => void;
  onArchive: (id: string, archived: boolean) => void;
  onStartTimer: (id: string) => void;
  onStopTimer: () => void;
}

function GoalCard({ goal, today, timer, onEdit, onDelete, onNudge, onSetHours, onArchive, onStartTimer, onStopTimer }: CardProps) {
  const timing = timer?.goalId === goal.id ? timer : null;
  const s = goalStats(goal, today);
  const behind = s.hoursDone < s.expectedByNow - 0.01;

  // Behind is only a number that hurts. What it takes from here is one that helps.
  const status = s.complete ? 'target reached' : !behind ? 'on track' : s.paceFromHere === null ? 'keep going' : `${hrs(s.paceFromHere)} a day from here`;

  return (
    <article style={{ padding: 14, borderRadius: 24, background: 'var(--paper)', border: `2px solid ${EDGE}`, boxShadow: 'var(--lift)' }}>
      {/* What it is and how it stands. */}
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, marginBottom: 9 }}>
        <SectionIcon slot="goals" size={34} strokeWidth={2.6} style={{ flex: 'none', filter: 'drop-shadow(1px 2px 0 var(--shade))' }} />
        <button type="button" onClick={() => onEdit(goal.id)} style={{ flex: 1, minWidth: 0, minHeight: 42, textAlign: 'left' }} aria-label={`edit ${goal.name}`}>
          <h2 style={{ margin: 0, fontFamily: FONT.display, fontWeight: 700, fontSize: 18, lineHeight: 1.2, color: 'var(--text)', overflowWrap: 'anywhere' }}>{goal.name}</h2>
          <div style={{ fontFamily: FONT.hand, fontWeight: 400, fontSize: 15, lineHeight: 1.3, color: 'var(--muted)' }}>
            {hrs(goal.perDay)} a day for {goal.targetD} {goal.targetD === 1 ? 'day' : 'days'}
          </div>
        </button>
      </div>

      <div role="img" aria-label={`${s.pct} percent done`} style={{ height: 16, borderRadius: 9, background: 'var(--on-accent)', border: `2px solid ${EDGE}`, overflow: 'hidden' }}>
        <div style={{ width: s.pct + '%', height: '100%', background: s.complete ? 'var(--mild)' : behind ? 'var(--imp)' : 'var(--mild)', borderRight: s.pct > 0 && s.pct < 100 ? `2px solid ${EDGE}` : 'none', transition: 'width .35s ease' }} />
      </div>
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8, marginTop: 6, marginBottom: 10 }}>
        <div style={{ fontFamily: FONT.body, fontWeight: 800, fontSize: 13.5, color: 'var(--mild-ink)' }}>{s.hoursDone} of {hrs(s.targetHours)}</div>
        <div style={{ fontFamily: FONT.hand, fontWeight: 400, fontSize: 15, color: 'var(--muted)' }}>finish by {pretty(s.finishBy)}</div>
      </div>
      {/* On a line of its own: beside the name it left the name no room. */}
      <span style={{ ...chipStyle(behind && !s.complete ? 'var(--imp-soft)' : 'var(--mild-soft)', behind && !s.complete ? 'var(--imp-ink)' : 'var(--mild-ink)'), marginBottom: 13 }}>
        {s.complete && <Icon name="check" size={12} strokeWidth={3.2} />}{status}
      </span>

      {/* What to do about it: work now, or write down what was done. */}
      <button
        type="button"
        onClick={timing ? onStopTimer : () => onStartTimer(goal.id)}
        style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, width: '100%', height: 48, marginBottom: 9, borderRadius: 17, border: pressEdge(timing ? 'var(--imp)' : 'var(--mild)'), background: timing ? 'var(--glow)' : 'var(--mild)', boxShadow: 'var(--lift)', fontFamily: FONT.display, fontWeight: 700, fontSize: 16, color: timing ? 'var(--imp-on)' : 'var(--mild-on)' }}
      >
        <Icon name="clock" size={17} strokeWidth={2.8} />
        {timing ? <><Elapsed timer={timing} /><span style={{ fontWeight: 600 }}>· stop and log it</span></> : 'start working on it'}
      </button>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: 3, borderRadius: 17, background: s.todayHours > 0 ? 'var(--mild-soft)' : 'var(--sunk)' }}>
        <button type="button" className="ap-quiet" disabled={s.todayHours <= 0} onClick={() => onNudge(goal.id, -0.5)} aria-label={`log half an hour less on ${goal.name}`} title="half an hour less" style={{ ...stepBtn, opacity: s.todayHours > 0 ? 1 : 0.35 }}><Icon name="minus" size={18} strokeWidth={3} /></button>
        <button type="button" onClick={() => onSetHours(goal.id)} style={{ flex: 1, minWidth: 0, height: 44, textAlign: 'center', fontFamily: FONT.body, fontWeight: 800, fontSize: 15, color: s.todayHours > 0 ? 'var(--mild-ink)' : 'var(--muted)' }} aria-label={`set exact hours for ${goal.name} today`}>
          <span style={{ borderBottom: '2px dotted color-mix(in srgb, var(--ink) 45%, transparent)' }}>{s.todayHours > 0 ? `${hrs(s.todayHours)} today` : 'nothing yet today'}</span>
        </button>
        <button type="button" className="ap-quiet" onClick={() => onNudge(goal.id, 0.5)} aria-label={`log half an hour more on ${goal.name}`} title="half an hour more" style={stepBtn}><Icon name="plus" size={18} strokeWidth={3} /></button>
      </div>

      <WeekStrip goal={goal} today={today} />

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', margin: '8px 0 -6px' }}>
        <button type="button" className="ap-quiet" onClick={() => onArchive(goal.id, true)} style={{ display: 'flex', alignItems: 'center', gap: 7, height: 42, padding: '0 10px', marginLeft: -8, borderRadius: 14, fontFamily: FONT.display, fontWeight: 600, fontSize: 14.5, color: 'var(--muted)' }}>
          <Icon name="check" size={15} strokeWidth={3} />mark finished
        </button>
        <DeleteButton label={`delete ${goal.name}`} onClick={() => onDelete(goal.id)} />
      </div>
    </article>
  );
}

const stepBtn = { width: 48, height: 44, flex: 'none', borderRadius: 14, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--mild-ink)' } as const;

/** Last 7 days at a glance, so progress reads as a habit rather than a number. */
function WeekStrip({ goal, today }: { goal: Goal; today: string }) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));
  return (
    <div style={{ display: 'flex', gap: 5, marginTop: 12 }}>
      {days.map(d => {
        const done = goal.log[d] ?? 0;
        const ratio = goal.perDay > 0 ? Math.min(1, done / goal.perDay) : 0;
        return (
          <div key={d} style={{ flex: 1, textAlign: 'center' }}>
            <div
              title={`${pretty(d)}: ${hrs(done)}`}
              style={{
                height: 26, borderRadius: 8,
                background: done > 0 ? `rgba(143,174,116,${0.35 + ratio * 0.65})` : 'var(--sunk)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontFamily: FONT.body, fontWeight: 800, fontSize: 11, color: 'var(--mild-on)',
              }}
            >
              {done > 0 ? done : ''}
            </div>
            <div style={{ fontFamily: FONT.hand, fontWeight: 400, fontSize: 13.5, color: d === today ? 'var(--accent-ink)' : 'var(--muted)', marginTop: 2 }}>
              {d === today ? 'today' : parseISO(d).getDate()}
            </div>
          </div>
        );
      })}
    </div>
  );
}
