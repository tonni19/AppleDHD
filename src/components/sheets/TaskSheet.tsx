'use client';

import { useState, type ReactNode } from 'react';
import { CAT_KEYS, catOf, FONT, INK, RED, REMIND_OPTIONS } from '@/lib/constants';
import { addDays, daysInMonth, DOW_LONG, howLong, parseISO, prettyFull, weekdayLabels } from '@/lib/date';
import { canScheduleReminders } from '@/lib/platform';
import { guessFactor, nextFree, overlapping } from '@/lib/plan';
import { readQuickAdd } from '@/lib/quickAdd';
import { dayWord, repeatWords, whenOf } from '@/lib/say';
import { lengthOf, settle, toClock, toMin } from '@/lib/shape';
import { cancelBtnStyle, chipStyle, fieldInput, fieldInputCompact, fieldLabel, primaryBtnStyle } from '@/lib/style';
import type { Draft, RepeatEvery, Settings, Task } from '@/lib/types';
import { uid } from '@/lib/uid';
import { Icon, type IconName } from '../icons/Icon';
import { SectionIcon } from '../icons/SectionIcon';
import { ReadChips } from '../QuickAdd';
import { Sheet } from '../Sheet';
import { DeleteButton, Switch } from '../ui/primitives';

interface Props {
  today: string;
  nowMs: number;
  initial: Draft;
  tasks: Task[];
  settings: Settings;
  /** The task being edited, when there is one. */
  task: Task | null;
  /** The day the turn being edited began, for a repeating task. */
  turn: string | null;
  onClose: () => void;
  /** `plan` asks for time to be found for it straight afterwards. */
  onSave: (draft: Draft, plan: boolean) => void;
  onDelete?: (only: string | null) => void;
}

type Kind = 'time' | 'any' | 'due' | 'someday';
const KINDS: [Kind, string, string][] = [
  ['time', 'at a time', 'it starts and ends'],
  ['any', 'any time', 'just that day'],
  ['due', 'due by', 'finished before then'],
  ['someday', 'some day', 'no date yet'],
];

const REPEATS: [RepeatEvery | null, string][] = [[null, 'never'], ['day', 'daily'], ['week', 'weekly'], ['month', 'monthly']];
const LENGTHS = [15, 30, 60, 120];
const EFFORTS = [5, 15, 30, 60, 120];
const WORK = [60, 120, 240];

type Part = 'steps' | 'repeat' | 'remind' | 'note';

const kindOf = (d: Draft): Kind => (d.someday ? 'someday' : d.due ? 'due' : d.time ? 'time' : 'any');

/** Which of the draft's fields the words may still fill in: only those nobody has set by hand. */
type Field = keyof Draft;

/**
 * Adding or changing a task.
 *
 * Three questions are on the page: what, when, how urgent. Everything else waits
 * behind a button that also says what it holds, so the form is short to look at
 * and still has it all. What the title says about the time fills the form in as
 * it is typed, and anything set by hand is never overruled.
 */
export function TaskSheet({ today, nowMs, initial, tasks, settings, task, turn, onClose, onSave, onDelete }: Props) {
  const editing = !!initial.id;
  const [base, setBase] = useState(initial);
  const [byHand, setByHand] = useState<ReadonlySet<Field>>(() => new Set());
  const [words, setWords] = useState(!editing);
  const [open, setOpen] = useState<ReadonlySet<Part>>(() => new Set<Part>(editing ? [...(initial.steps.length ? ['steps' as const] : []), ...(initial.note ? ['note' as const] : [])] : []));
  const [stepText, setStepText] = useState('');

  const read = editing ? null : readQuickAdd(base.title, today);
  const using = words && read?.found ? read : null;
  const draft: Draft = { ...base };
  if (using) {
    const fill = (patch: Partial<Draft>) => (Object.keys(patch) as Field[]).forEach(k => { if (!byHand.has(k)) (draft as unknown as Record<string, unknown>)[k] = patch[k]; });
    if (using.someday) fill({ someday: true, time: null, endTime: null, endDate: null });
    if (using.date) fill({ date: using.date, endDate: using.endDate, time: using.time, endTime: using.endTime });
    else if (using.time) fill({ time: using.time, endTime: using.endTime });
    if (using.due) fill({ due: true, endDate: null, endTime: null });
    if (using.effort) fill({ effort: using.effort, ...(using.due || using.date || using.time ? {} : { time: null, endTime: null }) });
    if (using.repeat) fill({ repeat: using.repeat });
    if (using.cat) fill({ cat: using.cat });
  }
  // Something with a time gets the usual reminder unless it was given another.
  if (!editing && !byHand.has('remind')) draft.remind = draft.time && !draft.someday && canScheduleReminders() ? settings.remindBy : null;

  const set = (patch: Partial<Draft>) => {
    // Once a field is set by hand the rest stay as they were shown, so nothing else jumps.
    setBase({ ...draft, title: base.title, ...(byHand.has('remind') ? {} : { remind: base.remind }), ...patch });
    setByHand(prev => new Set([...prev, ...(Object.keys(patch) as Field[]).filter(k => k !== 'title')]));
  };

  const title = using ? using.title : draft.title;
  const ready = title.trim().length > 0;
  const kind = kindOf(draft);
  const show = (p: Part) => setOpen(prev => { const next = new Set(prev); if (next.has(p)) next.delete(p); else next.add(p); return next; });

  const pickKind = (k: Kind) => {
    if (k === kind) return;
    const time = draft.time ?? '09:00';
    if (k === 'someday') set({ someday: true, due: false, time: null, endTime: null, endDate: null, repeat: null });
    else if (k === 'any') set({ someday: false, due: false, time: null, endTime: null });
    else if (k === 'due') set({ someday: false, due: true, time: null, endTime: null, endDate: null, repeat: null, fixed: false });
    else set({ someday: false, due: false, time, endDate: null, endTime: draft.effort ? toClock(toMin(time) + draft.effort) : null });
  };

  /** The draft as it would really be saved, which is what the hints are about. */
  const probe = settle({
    id: initial.id ?? 'new', title: 'x', cat: draft.cat, date: draft.date || today, time: draft.time, endDate: draft.endDate ?? undefined, endTime: draft.endTime ?? undefined, due: draft.due || undefined,
    repeat: draft.only ? null : draft.repeat, remind: null, done: false, doneDates: [], skipDates: [], order: 0, createdAt: 0,
  });
  const length = lengthOf(probe);
  const clash = kind === 'time' && ready ? overlapping(tasks, probe) : [];
  const free = clash.length ? nextFree(tasks.filter(t => t.id !== initial.id), length ?? 30, settings, nowMs, probe.date) : null;
  const factor = guessFactor(tasks);
  const longer = factor !== null && factor >= 1.2 && draft.effort ? Math.round((draft.effort * factor) / 5) * 5 : null;

  const setStart = (time: string | null) => set({ time: time ?? '09:00', ...(length !== null && time ? endAfter(draft.date, time, length) : {}) });
  const setDate = (date: string) => {
    if (!date) return;
    const span = draft.endDate && draft.date ? Math.max(0, Math.round((parseISO(draft.endDate).getTime() - parseISO(draft.date).getTime()) / 86400000)) : 0;
    set({ date, endDate: span ? addDays(date, span) : null });
  };

  const save = (plan = false) => {
    if (!ready) return;
    const steps = stepText.trim() ? [...draft.steps, { id: uid(), text: stepText.trim(), doneOn: null }] : draft.steps;
    onSave({ ...draft, title, steps }, plan);
  };
  const addStep = () => { if (stepText.trim()) set({ steps: [...draft.steps, { id: uid(), text: stepText.trim(), doneOn: null }] }); setStepText(''); };

  const repeats = !!task?.repeat && !!turn;
  const alone = draft.only !== null;
  const canRepeat = (kind === 'time' || kind === 'any') && !alone;
  const canRemind = canScheduleReminders() && kind !== 'someday';
  const shortMonths = draft.repeat?.every === 'month' && draft.date && parseISO(draft.date).getDate() > 28 && daysInMonth(draft.date) >= parseISO(draft.date).getDate();
  const canPlan = kind === 'due' && !!draft.effort;

  return (
    <Sheet
      onClose={onClose}
      title={editing ? 'change this' : 'what is it?'}
      badge={<SectionIcon slot="today" size={32} strokeWidth={2.6} style={{ filter: 'drop-shadow(1px 2px 0 rgba(80,26,18,.3))' }} />}
      footer={(
        <>
          {onDelete && <DeleteButton label={alone ? 'delete only this one' : draft.repeat ? 'delete every one of these' : 'delete this task'} onClick={() => onDelete(draft.only)} />}
          {canPlan ? (
            <button type="button" onClick={() => save(false)} disabled={!ready} style={{ ...cancelBtnStyle, opacity: ready ? 1 : 0.5 }}>{editing ? 'save' : 'just add it'}</button>
          ) : (
            <button type="button" onClick={onClose} style={cancelBtnStyle}>cancel</button>
          )}
          <button type="button" onClick={() => save(canPlan)} disabled={!ready} style={{ ...primaryBtnStyle(RED, '#fff6f0'), opacity: ready ? 1 : 0.5 }}>
            {canPlan ? 'find time for it' : editing ? 'save' : 'add it'}
          </button>
        </>
      )}
    >
      {repeats && (
        <div style={{ marginBottom: 14 }}>
          <div style={fieldLabel}>which ones?</div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 7 }}>
            <Choice on={!alone} onClick={() => setBase({ ...draft, only: null, date: task.date, endDate: task.endDate ?? null, repeat: task.repeat })}>every time</Choice>
            <Choice on={alone} onClick={() => setBase({ ...draft, only: turn, date: turn, endDate: null, repeat: null })}>only {dayWord(turn, today)}</Choice>
          </div>
        </div>
      )}

      <input
        value={base.title}
        onChange={e => setBase(b => ({ ...b, title: e.target.value }))}
        placeholder="e.g. gym friday 5-6pm"
        onKeyDown={e => { if (e.key === 'Enter' && ready && !e.nativeEvent.isComposing) save(); }}
        aria-label="what is it"
        autoFocus={!editing}
        style={{ ...fieldInput, marginBottom: read?.found ? 8 : 15 }}
      />
      {read?.found && (
        <div aria-live="polite" style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 6, minHeight: 34, marginBottom: 13 }}>
          {using ? <ReadChips read={using} today={today} /> : <span style={hint}>kept as the name</span>}
          <button type="button" className="ap-quiet" onClick={() => setWords(w => !w)} style={{ marginLeft: 'auto', height: 34, padding: '0 9px', borderRadius: 11, fontFamily: FONT.hand, fontSize: 16, color: '#7a3a2e', textDecoration: 'underline' }}>
            {using ? 'keep my words' : 'use the time in it'}
          </button>
        </div>
      )}

      <div style={fieldLabel}>when?</div>
      <div role="group" aria-label="when" style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6, marginBottom: 6 }}>
        {KINDS.map(([k, name]) => <Choice key={k} on={kind === k} onClick={() => pickKind(k)}>{name}</Choice>)}
      </div>
      <div style={{ ...hint, marginBottom: 12 }}>{KINDS.find(k => k[0] === kind)?.[2]}</div>

      {kind === 'time' && (
        <>
          <Row label="starts">
            <DateField label="start date" value={draft.date} onChange={setDate} />
            <TimeField label="start time" value={draft.time} onChange={setStart} />
          </Row>
          <Row label="ends">
            <DateField label="end date" value={probe.endDate ?? draft.date} min={draft.date} onChange={d => set({ endDate: d && d > draft.date ? d : null, endTime: draft.endTime ?? '17:00' })} />
            <TimeField label="end time" value={draft.endTime} onChange={t => set({ endTime: t, endDate: t ? (draft.endDate && draft.endDate > addDays(draft.date, 1) ? draft.endDate : null) : null })} />
          </Row>
          <Chips label="lasts">
            {LENGTHS.map(m => <Pill key={m} on={length === m} onClick={() => set(endAfter(draft.date, draft.time ?? '09:00', m))}>{howLong(m)}</Pill>)}
            <Pill on={!draft.endTime} onClick={() => set({ endTime: null, endDate: null })}>no end</Pill>
          </Chips>
          {length !== null && !LENGTHS.includes(length) && <div style={{ ...hint, marginTop: -6, marginBottom: 12 }}>{length >= 1440 ? whenOf(probe) : `that is ${howLong(length)}`}</div>}
          {clash.length > 0 && (
            <div role="note" style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '6px 10px', marginBottom: 14, padding: '9px 12px', borderRadius: 15, background: '#ffe6b3', border: `2.5px solid ${INK}` }}>
              <span style={{ flex: '1 1 170px', fontFamily: FONT.body, fontWeight: 700, fontSize: 14, lineHeight: 1.35, color: '#5a3a0a' }}>at the same time as {clash[0].title} ({whenOf(clash[0])}){clash.length > 1 ? ` and ${clash.length - 1} more` : ''}</span>
              {free && <button type="button" onClick={() => set({ date: free.date, ...(length ? { time: free.time, ...endAfter(free.date, free.time, length) } : { time: free.time }) })} style={{ ...chipStyle('#fffdfa', '#5a3a0a'), height: 40, padding: '0 12px', fontSize: 13.5 }}>free {dayWord(free.date, today)} at {whenOf({ ...probe, endTime: undefined, endDate: undefined, time: free.time, date: free.date })}</button>}
            </div>
          )}
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 15 }}>
            <div style={{ flex: 1 }}>
              <div style={{ fontFamily: FONT.body, fontWeight: 800, fontSize: 14.5, color: '#4a251f' }}>it happens by itself</div>
              <div style={hint}>a class or a meeting. nothing to tick off</div>
            </div>
            <Switch on={draft.fixed} onChange={v => set({ fixed: v })} label="it happens by itself" />
          </div>
        </>
      )}

      {kind === 'any' && (
        <>
          <Row label="day">
            <DateField label="day" value={draft.date} onChange={setDate} />
            <DateField label="last day, if it takes more than one" value={draft.endDate} min={draft.date} placeholder="until (optional)" onChange={d => set({ endDate: d && d > draft.date ? d : null })} />
          </Row>
          <Effort label="how long might it take?" options={EFFORTS} value={draft.effort} onChange={effort => set({ effort })} longer={longer} factor={factor} />
        </>
      )}

      {kind === 'due' && (
        <>
          <Row label="finished by">
            <DateField label="due date" value={draft.date} onChange={setDate} />
            <TimeField label="due time" value={draft.time} onChange={time => set({ time })} />
          </Row>
          <Effort label="how long will it take, all together?" options={WORK} value={draft.effort} onChange={effort => set({ effort })} longer={longer} factor={factor} own />
          <div style={{ ...hint, marginTop: -6, marginBottom: 14 }}>{draft.effort ? 'it can look for free time before then. you see the plan first.' : 'a rough guess is enough. with one, it can find time for it.'}</div>
        </>
      )}

      <div style={fieldLabel}>how urgent is it?</div>
      {/* One line at any width: the columns are shared out by the length of the words. */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.3fr 1.75fr', gap: 7, marginBottom: 15 }}>
        {CAT_KEYS.map(k => {
          const c = catOf(k);
          const on = draft.cat === k;
          return (
            <button
              key={k}
              type="button"
              onClick={() => set({ cat: k })}
              aria-pressed={on}
              style={{
                height: 46, borderRadius: 16, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, whiteSpace: 'nowrap',
                fontFamily: FONT.body, fontWeight: 800, fontSize: 13,
                background: on ? c.solid : c.soft, color: on ? c.onSolid : c.ink,
                border: `3px solid ${INK}`, boxShadow: on ? '3px 4px 0 rgba(80,26,18,.45)' : 'none',
              }}
            >
              <span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: '50%', background: on ? '#fff6f0' : c.color, boxShadow: `0 0 0 2px ${INK}` }} />
              {c.full}
            </button>
          );
        })}
      </div>

      <div className="ap-group" style={{ marginBottom: 16, borderRadius: 18, background: '#fffdfa', border: `3px solid ${INK}`, overflow: 'hidden' }}>
        <Fold icon="checklist" name="small steps" says={draft.steps.length ? `${draft.steps.length} ${draft.steps.length === 1 ? 'step' : 'steps'}` : 'makes starting easier'} open={open.has('steps')} onClick={() => show('steps')}>
          {draft.steps.map((s, i) => (
            <div key={s.id} style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
              <span aria-hidden="true" style={{ width: 24, flex: 'none', textAlign: 'center', fontFamily: FONT.display, fontWeight: 700, fontSize: 15, color: '#7d4a41' }}>{i + 1}</span>
              <input value={s.text} onChange={e => set({ steps: draft.steps.map(x => (x.id === s.id ? { ...x, text: e.target.value } : x)) })} aria-label={`step ${i + 1}`} style={{ ...small, flex: 1 }} />
              <DeleteButton label={`remove step ${i + 1}`} onClick={() => set({ steps: draft.steps.filter(x => x.id !== s.id) })} />
            </div>
          ))}
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span aria-hidden="true" style={{ width: 24, flex: 'none', textAlign: 'center', fontFamily: FONT.display, fontWeight: 700, fontSize: 15, color: '#7d4a41' }}>{draft.steps.length + 1}</span>
            <input
              value={stepText} onChange={e => setStepText(e.target.value)} aria-label="a new step" placeholder={draft.steps.length ? 'and then?' : 'the first tiny thing, e.g. open the book'}
              onKeyDown={e => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); addStep(); } }} style={{ ...small, flex: 1 }}
            />
            <button type="button" onClick={addStep} disabled={!stepText.trim()} aria-label="add this step" style={{ width: 42, height: 42, flex: 'none', borderRadius: 13, border: `2.5px solid ${INK}`, background: '#dcecc9', color: '#3a5a29', display: 'flex', alignItems: 'center', justifyContent: 'center', opacity: stepText.trim() ? 1 : 0.45 }}><Icon name="plus" size={16} strokeWidth={3} /></button>
          </div>
        </Fold>

        {canRepeat && (
          <Fold icon="refresh" name="repeat" says={draft.repeat ? repeatWords(draft.repeat, draft.date || today) : 'only once'} open={open.has('repeat')} onClick={() => show('repeat')}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 6, marginBottom: draft.repeat ? 11 : 0 }}>
              {REPEATS.map(([every, name]) => (
                <Choice key={name} on={(draft.repeat?.every ?? null) === every} onClick={() => set({ repeat: every ? { every, until: draft.repeat?.until ?? null } : null })}>{name}</Choice>
              ))}
            </div>
            {draft.repeat?.every === 'week' && <Weekdays draft={draft} weekStart={settings.weekStart} onChange={days => set({ repeat: { ...draft.repeat!, days } })} />}
            {draft.repeat && (
              <Row label="until">
                <DateField label="repeat until" value={draft.repeat.until} min={draft.date} placeholder="keeps going" onChange={d => set({ repeat: { ...draft.repeat!, until: d || null } })} />
              </Row>
            )}
            {shortMonths && <div style={hint}>months without a {parseISO(draft.date).getDate()}th are skipped</div>}
          </Fold>
        )}

        {canRemind && (
          <Fold icon="bell" name="reminder" says={REMIND_OPTIONS.find(o => o.value === draft.remind)?.label ?? 'set'} open={open.has('remind')} onClick={() => show('remind')}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7 }}>
              {REMIND_OPTIONS.map(o => <Pill key={String(o.value)} on={draft.remind === o.value} onClick={() => set({ remind: o.value })}>{o.label}</Pill>)}
            </div>
          </Fold>
        )}

        <Fold icon="note" name="note" says={draft.note.trim().split('\n')[0] || 'anything to remember?'} open={open.has('note')} onClick={() => show('note')}>
          <textarea
            value={draft.note} onChange={e => set({ note: e.target.value })} placeholder="room 302 · bring the calculator" aria-label="notes for this task" rows={3}
            style={{ display: 'block', width: '100%', borderRadius: 15, border: `2.5px solid ${INK}`, background: '#fffdfa', padding: '10px 12px', resize: 'none', fontFamily: FONT.body, fontWeight: 700, fontSize: 15, lineHeight: 1.4, color: '#4a251f' }}
          />
        </Fold>
      </div>

      {editing && !!task?.sessions?.length && (
        <div style={{ ...hint, marginBottom: 14 }}>
          {task.sessions.filter(s => !s.done).length} planned {task.sessions.filter(s => !s.done).length === 1 ? 'session' : 'sessions'}{task.worked ? ` · ${howLong(task.worked)} worked` : ''}
        </div>
      )}
      {editing && repeats && !alone && <div style={{ ...hint, marginBottom: 14 }}>this changes every one of them, since {prettyFull(task.date)}</div>}
    </Sheet>
  );
}

/** Where something ends that lasts this long, past midnight if need be. */
function endAfter(date: string, time: string, minutes: number): Pick<Draft, 'endTime' | 'endDate'> {
  const end = toMin(time) + minutes;
  return { endTime: toClock(end), endDate: end >= 1440 ? addDays(date, Math.floor(end / 1440)) : null };
}

// ---------------------------------------------------------------- pieces

const hint = { fontFamily: FONT.hand, fontWeight: 400, fontSize: 15.5, lineHeight: 1.3, color: '#7d5347' } as const;
const small = { minWidth: 0, height: 42, borderRadius: 13, border: `2.5px solid ${INK}`, background: '#fffdfa', padding: '0 11px', fontFamily: FONT.body, fontWeight: 700, fontSize: 15, color: '#4a251f' } as const;

function Choice({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={on} style={{ ...chipStyle(on ? '#ffc9bf' : '#fffdfa', on ? '#6d2318' : '#6b4a3f'), justifyContent: 'center', height: 44, padding: 0, fontSize: 13.5, boxShadow: on ? '2px 3px 0 rgba(80,26,18,.4)' : 'none' }}>{children}</button>
  );
}

function Pill({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return <button type="button" onClick={onClick} aria-pressed={on} style={{ ...chipStyle(on ? '#dcecc9' : '#fffdfa', on ? '#2f4a22' : '#6b4a3f'), height: 42, padding: '0 10px', fontSize: 13.5 }}>{children}</button>;
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div style={{ marginBottom: 11 }}>
      <div style={{ ...fieldLabel, marginBottom: 4 }}>{label}</div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(0, 1fr))', gridAutoFlow: 'column', gridAutoColumns: 'minmax(0, 1fr)', gap: 8 }}>{children}</div>
    </div>
  );
}

function Chips({ label, children }: { label: string; children: ReactNode }) {
  return <div role="group" aria-label={label} style={{ display: 'flex', flexWrap: 'wrap', gap: 7, marginBottom: 14 }}>{children}</div>;
}

function DateField({ label, value, min, placeholder, onChange }: { label: string; value: string | null; min?: string; placeholder?: string; onChange: (d: string) => void }) {
  return <Field label={label} empty={!value} placeholder={placeholder}><input type="date" value={value ?? ''} min={min} onChange={e => onChange(e.target.value)} aria-label={label} style={{ ...fieldInputCompact, height: 50, padding: '0 11px', fontSize: 15 }} /></Field>;
}

function TimeField({ label, value, onChange }: { label: string; value: string | null; onChange: (t: string | null) => void }) {
  return <Field label={label} empty={!value} placeholder={label === 'end time' ? 'no end' : 'no time'}><input type="time" value={value ?? ''} onChange={e => onChange(e.target.value || null)} aria-label={label} style={{ ...fieldInputCompact, height: 50, padding: '0 11px', fontSize: 15 }} /></Field>;
}

/** An empty date shows as dd/mm/yyyy, which reads as a mistake to fix. This says what empty means instead. */
function Field({ empty, placeholder, children }: { label: string; empty: boolean; placeholder?: string; children: ReactNode }) {
  return (
    <div className="ap-field" data-empty={empty && placeholder ? '' : undefined} style={{ position: 'relative', minWidth: 0 }}>
      {children}
      {empty && placeholder && <span aria-hidden="true" style={{ position: 'absolute', left: 14, top: 0, lineHeight: '50px', pointerEvents: 'none', fontFamily: FONT.body, fontWeight: 700, fontSize: 14.5, color: '#8c6a5f' }}>{placeholder}</span>}
    </div>
  );
}

function Effort({ label, options, value, onChange, longer, factor, own }: { label: string; options: number[]; value: number | null; onChange: (m: number | null) => void; longer: number | null; factor: number | null; own?: boolean }) {
  return (
    <>
      <div style={fieldLabel}>{label}</div>
      <Chips label={label}>
        {(value && !own && !options.includes(value) ? [...options.slice(0, -1), value].sort((a, b) => a - b) : options).map(m => <Pill key={m} on={value === m} onClick={() => onChange(value === m ? null : m)}>{howLong(m)}</Pill>)}
        {own && (
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <input
              type="number" min={0.25} max={200} step={0.5} inputMode="decimal" aria-label="hours it will take" placeholder="or" value={value && !options.includes(value) ? value / 60 : ''}
              onChange={e => onChange(Number(e.target.value) > 0 ? Math.round(Number(e.target.value) * 60) : null)} style={{ ...small, width: 66 }}
            />
            <span style={hint}>hours</span>
          </span>
        )}
      </Chips>
      {longer && value && longer > value && (
        <button type="button" onClick={() => onChange(longer)} style={{ display: 'block', width: '100%', marginTop: -4, marginBottom: 14, padding: '9px 12px', borderRadius: 15, border: '2.5px dashed rgba(107,50,38,.5)', textAlign: 'left', ...hint, color: '#5a2f28' }}>
          things usually take you {factor} times your guess. make it {howLong(longer)}?
        </button>
      )}
    </>
  );
}

function Weekdays({ draft, weekStart, onChange }: { draft: Draft; weekStart: Settings['weekStart']; onChange: (days: number[]) => void }) {
  const own = parseISO(draft.date).getDay();
  const days = draft.repeat?.days?.length ? draft.repeat.days : [own];
  return (
    <div role="group" aria-label="on which days" style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 5, marginBottom: 12 }}>
      {weekdayLabels(weekStart).map((name, i) => {
        const d = (i + weekStart) % 7;
        const on = days.includes(d);
        return (
          <button
            key={name} type="button" aria-pressed={on} aria-label={DOW_LONG[d]}
            // The last one cannot be taken off: a repeat on no day is not a repeat.
            onClick={() => { const next = on ? days.filter(x => x !== d) : [...days, d].sort(); if (next.length) onChange(next); }}
            style={{ height: 42, borderRadius: 13, border: `2.5px solid ${INK}`, background: on ? '#8bbf7c' : '#fffdfa', fontFamily: FONT.display, fontWeight: 700, fontSize: 14, color: on ? '#1f3514' : '#6b4a3f' }}
          >
            {name.slice(0, 2)}
          </button>
        );
      })}
    </div>
  );
}

/** A row that says what it holds, and opens to change it. */
function Fold({ icon, name, says, open, onClick, children }: { icon: IconName; name: string; says: string; open: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <div>
      <button type="button" data-still onClick={onClick} aria-expanded={open} style={{ display: 'flex', alignItems: 'center', gap: 10, width: '100%', minHeight: 50, padding: '0 13px', textAlign: 'left' }}>
        <Icon name={icon} size={17} strokeWidth={2.6} color="#8a3f31" />
        <span style={{ flex: 'none', fontFamily: FONT.body, fontWeight: 800, fontSize: 15, color: '#4a251f' }}>{name}</span>
        <span style={{ ...hint, flex: 1, minWidth: 0, textAlign: 'right', overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis' }}>{says}</span>
        <Icon name={open ? 'chevronUp' : 'chevronDown'} size={14} strokeWidth={3} color="#7d4a41" />
      </button>
      {open && <div style={{ padding: '2px 13px 13px' }}>{children}</div>}
    </div>
  );
}
