'use client';

import { useLayout } from '@/hooks/useLayout';
import { EDGE, FONT } from '@/lib/constants';
import { addDays, daysBetween, prettyFull, relativeDay } from '@/lib/date';
import { cycleInfo } from '@/lib/logic';
import { chipStyle, dashedFooterStyle, panel } from '@/lib/style';
import type { PeriodEntry } from '@/lib/types';
import { Icon } from '../icons/Icon';
import { SectionIcon } from '../icons/SectionIcon';
import { DeleteButton, EmptyState, IconButton, SectionLabel } from '../ui/primitives';

interface Props {
  periods: PeriodEntry[];
  cycleLength: number | null;
  today: string;
  onAdd: () => void;
  onEdit: (id: string) => void;
  onDelete: (id: string) => void;
  onEndOngoing: () => void;
  onSetLength: (n: number | null) => void;
}

export function CycleScreen({ periods, cycleLength, today, onAdd, onEdit, onDelete, onEndOngoing, onSetLength }: Props) {
  const { side } = useLayout();
  const info = cycleInfo(periods, cycleLength, today);
  const late = info.daysUntilNext !== null && info.daysUntilNext < 0 ? -info.daysUntilNext : 0;
  const until = info.daysUntilNext;
  const sorted = periods.slice().sort((a, b) => b.start.localeCompare(a.start));

  const coming = info.nextStart
    ? [1, 2, 3].map(i => addDays(info.nextStart as string, info.length * i)).filter(d => d > today)
    : [];

  const overview = (
    <>
      <div style={{ ...panel('var(--cycle-soft)'), marginBottom: 14 }}>
        {info.lastStart ? (
          <>
            <div style={{ fontFamily: FONT.hand, fontWeight: 400, fontSize: 17, lineHeight: 1.2, color: 'var(--cycle-ink)' }}>
              {info.ongoing ? 'period ongoing' : late ? `was expected ${relativeDay(info.nextStart ?? today, today)}` : `next expected${until === null || until <= 1 ? '' : ` in ${until} days`}`}
            </div>
            <div style={{ fontFamily: FONT.display, fontWeight: 700, fontSize: 30, lineHeight: 1.2, color: 'var(--cycle-ink)', marginBottom: 8 }}>
              {info.ongoing
                ? `day ${Math.max(1, daysBetween(info.ongoing.start, today) + 1)}`
                : late ? `${late} ${late === 1 ? 'day' : 'days'} late` : info.nextStart ? relativeDay(info.nextStart, today) : '—'}
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              <span style={chipStyle('var(--cycle-soft)', 'var(--cycle-ink)')}>
                {info.length} day cycle
              </span>
              <span style={chipStyle('var(--cycle-soft)', 'var(--cycle-ink)')}>~{info.duration} day period</span>
            </div>
            {info.ongoing && (
              <button
                type="button"
                onClick={onEndOngoing}
                style={{ ...chipStyle('var(--cycle)', 'var(--cycle-on)'), height: 44, padding: '0 15px', fontSize: 14, marginTop: 11 }}
              >
                <Icon name="check" size={14} strokeWidth={3} />mark it ended today
              </button>
            )}
          </>
        ) : (
          <div style={{ fontFamily: FONT.hand, fontWeight: 400, fontSize: 17, lineHeight: 1.35, color: 'var(--cycle-ink)' }}>
            log your first period and appledhd will predict the next one. after two or more it averages your own cycle instead of guessing.
          </div>
        )}
      </div>

      <button type="button" onClick={onAdd} style={{ ...dashedFooterStyle('var(--cycle-ink)'), marginBottom: 16 }}>
        <Icon name="plus" size={17} strokeWidth={3} />log a period
      </button>

      {coming.length > 0 && (
        <>
          <SectionLabel color="var(--cycle-ink)">and after that, roughly</SectionLabel>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7, marginBottom: 16 }}>
            {coming.map(d => <span key={d} style={{ ...chipStyle('var(--cycle-soft)', 'var(--cycle-ink)'), fontSize: 13, padding: '7px 12px' }}>{prettyFull(d)}</span>)}
          </div>
        </>
      )}

      <SectionLabel color="var(--cycle-ink)">cycle length</SectionLabel>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '11px 12px', borderRadius: 18, background: 'var(--paper)', border: `2px solid ${EDGE}` }}>
        <IconButton icon="minus" label="shorter cycle" onClick={() => onSetLength(Math.max(15, info.length - 1))} size={42} iconSize={17} bg="var(--cycle-soft)" color="var(--cycle-ink)" />
        <div style={{ flex: 1, textAlign: 'center' }}>
          <div style={{ fontFamily: FONT.display, fontWeight: 700, fontSize: 19, color: 'var(--cycle-ink)' }}>{info.length} days</div>
          <div style={{ fontFamily: FONT.hand, fontWeight: 400, fontSize: 14, color: 'var(--muted)' }}>
            {cycleLength === null ? (info.estimated ? 'averaged from your history' : 'default estimate') : 'set by you'}
          </div>
        </div>
        <IconButton icon="plus" label="longer cycle" onClick={() => onSetLength(Math.min(60, info.length + 1))} size={42} iconSize={17} bg="var(--cycle-soft)" color="var(--cycle-ink)" />
      </div>
      {cycleLength !== null && (
        <button type="button" onClick={() => onSetLength(null)} style={{ ...chipStyle('var(--sunk)', 'var(--muted)'), height: 42, padding: '0 13px', fontSize: 13, marginTop: 9 }}>
          <Icon name="refresh" size={13} strokeWidth={2.8} />go back to averaging my history
        </button>
      )}
      <p style={{ margin: '14px 0 16px', fontFamily: FONT.hand, fontSize: 15, lineHeight: 1.35, color: 'var(--muted)' }}>
        these dates are an average of what you logged, not medical advice or birth control.
      </p>
    </>
  );

  const history = (
    <>
      <SectionLabel color="var(--cycle-ink)">history</SectionLabel>

      {sorted.length === 0 ? (
        <EmptyState icon={<SectionIcon slot="cycle" size={40} />} title="nothing logged yet" />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
          {sorted.map((p, i) => {
            const next = sorted[i + 1];
            const gap = next ? daysBetween(next.start, p.start) : null;
            const len = p.end ? daysBetween(p.start, p.end) + 1 : null;
            return (
              <div key={p.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '11px 12px', borderRadius: 18, background: 'var(--paper)', border: `2px solid ${EDGE}`, boxShadow: 'var(--lift)' }}>
                <SectionIcon slot="cycle" size={30} strokeWidth={2.6} style={{ flex: 'none', filter: 'drop-shadow(1px 1px 0 var(--shade))' }} />
                <button type="button" onClick={() => onEdit(p.id)} style={{ flex: 1, minWidth: 0, minHeight: 42, textAlign: 'left' }} aria-label={`edit period starting ${p.start}`}>
                  <div style={{ fontFamily: FONT.body, fontWeight: 800, fontSize: 14.5, lineHeight: 1.3, color: 'var(--text)' }}>
                    {prettyFull(p.start)}{p.end ? ` → ${prettyFull(p.end)}` : ' → ongoing'}
                  </div>
                  <div style={{ fontFamily: FONT.hand, fontWeight: 400, fontSize: 14.5, lineHeight: 1.25, color: 'var(--muted)' }}>
                    {len ? `${len} ${len === 1 ? 'day' : 'days'}` : 'not ended yet'}{gap ? ` · ${gap} days after the last` : ''}
                  </div>
                </button>
                <DeleteButton label={`delete period from ${p.start}`} onClick={() => onDelete(p.id)} />
              </div>
            );
          })}
        </div>
      )}
    </>
  );

  return side ? (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) minmax(0,1.1fr)', gap: 26, alignItems: 'start', maxWidth: 1080, margin: '0 auto' }}>
      <div>{overview}</div>
      <div>{history}</div>
    </div>
  ) : <>{overview}{history}</>;
}
