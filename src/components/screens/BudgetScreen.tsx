'use client';

import { useEffect, useRef, useState } from 'react';
import { useLayout } from '@/hooks/useLayout';
import { EDGE, FONT, INK } from '@/lib/constants';
import { relativeDay } from '@/lib/date';
import { calcTotal, elapsedInRange, money, perDayBudget, scopeRange, spentIn } from '@/lib/logic';
import { calcKeyStyle, chipStyle, dashedFooterStyle, panel, scopeBtnStyle, shadowInner } from '@/lib/style';
import type { PersistedData, Scope } from '@/lib/types';
import { Icon } from '../icons/Icon';
import { SectionIcon } from '../icons/SectionIcon';
import { DeleteButton, EmptyState, IconButton, SectionLabel } from '../ui/primitives';

interface Props {
  data: PersistedData;
  today: string;
  viewScope: Scope;
  calc: string;
  spendLabel: string;
  noteDraft: string;
  onSetViewScope: (s: Scope) => void;
  onPressCalc: (ch: string) => void;
  onClearCalc: () => void;
  onBackspaceCalc: () => void;
  onSetSpendLabel: (v: string) => void;
  onLogSpend: () => void;
  onClearDoneNotes: () => void;
  onDeleteSpend: (id: string) => void;
  onSetNoteDraft: (v: string) => void;
  onAddNote: () => void;
  onToggleNote: (id: string) => void;
  onDeleteNote: (id: string) => void;
  onOpenSettings: () => void;
  onReset: () => void;
}

const SCOPES: [Scope, string][] = [['day', 'today'], ['week', 'this week'], ['month', 'this month']];
const KEYS = ['7', '8', '9', 'C', '4', '5', '6', '+', '1', '2', '3', '−', '0', '.', '00', '⌫'];

const RECENT = 6;

export function BudgetScreen(props: Props) {
  const { side, mode } = useLayout();
  const [all, setAll] = useState(false);
  const { data, today, viewScope, calc, spendLabel, noteDraft } = props;
  const { settings, budget, spends, budgetNotes } = data;
  const currency = settings.currency;

  const perDay = perDayBudget(budget, today);
  const range = scopeRange(viewScope, today, settings.weekStart);
  const scopeBudget = perDay * range.days;
  const scopeSpent = spentIn(spends, range);
  const left = scopeBudget - scopeSpent;
  const over = left < 0;
  const spentPct = scopeBudget > 0 ? Math.min(100, Math.round((scopeSpent / scopeBudget) * 100)) : 0;
  const calcVal = calcTotal(calc);

  // With a keyboard, an amount can simply be typed: here digits belong to the sum,
  // not to the keys that change page. Fields, buttons and open sheets keep theirs.
  const typed = useRef<(key: string) => boolean>(() => false);
  useEffect(() => {
    typed.current = key => {
      if (/^[0-9.+-]$/.test(key)) props.onPressCalc(key);
      else if (key === 'Backspace' && calc) props.onBackspaceCalc();
      else if (key === 'Delete' && calc) props.onClearCalc();
      else if (key === 'Enter' && calcVal > 0) props.onLogSpend();
      else return false;
      return true;
    };
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
      const el = e.target instanceof Element ? e.target : null;
      if (el?.closest('input, textarea, select, [role=listbox]') || document.querySelector('[role=dialog]')) return;
      if (e.key === 'Enter' && el?.closest('button, a')) return;
      if (!typed.current(e.key)) return;
      e.preventDefault();
      e.stopPropagation();
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, []);

  // Pace is measured against the scope on screen, not always the month.
  const elapsed = elapsedInRange(range, today);
  const paceTarget = perDay * elapsed;
  const underPace = paceTarget - scopeSpent;

  // Newest first; the list is stored in the order things were logged.
  const sorted = spends.slice().reverse().sort((a, b) => b.date.localeCompare(a.date));
  const recent = all ? sorted : sorted.slice(0, RECENT);
  const notes = budgetNotes.slice().sort((a, b) => b.date.localeCompare(a.date));

  const setUp = scopeBudget <= 0;

  const overview = setUp ? (
    // Spending and notes work without a budget, so this asks instead of blocking the page.
    <div style={{ marginBottom: 16 }}>
      <EmptyState
        icon={<SectionIcon slot="budget" size={44} />}
        title="no budget set"
        hint="say how much you plan to spend and appledhd tracks the rest. you can log spending without one too."
        action={
          <button type="button" onClick={props.onOpenSettings} style={{ ...chipStyle('var(--budget)', 'var(--budget-on)'), height: 44, padding: '0 16px', fontSize: 15 }}>
            <Icon name="plus" size={15} strokeWidth={3} />set a budget
          </button>
        }
      />
    </div>
  ) : (
    <>
      <div style={{ display: 'flex', gap: 7, marginBottom: 13 }}>
        {SCOPES.map(([k, label]) => (
          <button key={k} type="button" onClick={() => props.onSetViewScope(k)} style={scopeBtnStyle(viewScope === k)} aria-pressed={viewScope === k}>
            {label}
          </button>
        ))}
      </div>

      <div style={{ ...panel('var(--paper)'), marginBottom: 12 }}>
        <div style={{ fontFamily: FONT.hand, fontWeight: 400, fontSize: 16, lineHeight: 1.2, color: 'var(--budget-ink)' }}>
          {over ? 'over budget' : 'left'} {viewScope === 'day' ? 'today' : viewScope === 'week' ? 'this week' : 'this month'}
        </div>
        <div style={{ fontFamily: FONT.display, fontWeight: 700, fontSize: 30, lineHeight: 1.15, color: over ? 'var(--accent-ink)' : 'var(--budget-ink)', marginBottom: 9 }}>
          {money(Math.abs(left), currency)}
        </div>
        <div style={{ height: 14, borderRadius: 9, background: 'var(--budget-soft)', border: `2px solid ${EDGE}`, overflow: 'hidden', marginBottom: 8 }}>
          <div style={{ width: spentPct + '%', height: '100%', background: over ? 'var(--accent)' : spentPct > 80 ? 'var(--imp)' : 'var(--mild)', borderRight: spentPct > 0 && spentPct < 100 ? `2px solid ${EDGE}` : 'none', transition: 'width .35s ease' }} />
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
          <span style={{ fontFamily: FONT.body, fontWeight: 800, fontSize: 12.5, color: 'var(--budget-ink)' }}>spent {money(scopeSpent, currency)}</span>
          <span style={{ fontFamily: FONT.hand, fontWeight: 400, fontSize: 15, color: 'var(--budget-ink)' }}>of {money(scopeBudget, currency)}</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '11px -4px -4px', padding: '8px 10px', borderRadius: 14, background: underPace >= 0 ? 'var(--mild-soft)' : 'var(--imp-soft)', color: underPace >= 0 ? 'var(--mild-ink)' : 'var(--imp-ink)' }}>
          <Icon name={underPace >= 0 ? 'leaf' : 'info'} size={16} strokeWidth={2.6} />
          <span style={{ flex: 1, minWidth: 0, fontFamily: FONT.body, fontWeight: 800, fontSize: 13.5, lineHeight: 1.3 }}>
            {money(Math.abs(underPace), currency)} {underPace >= 0 ? 'under' : 'ahead of'} your pace
          </span>
          {range.days > 1 && <span style={{ fontFamily: FONT.hand, fontSize: 15 }}>day {elapsed} of {range.days}</span>}
        </div>
        {budget.saving > 0 && <div style={{ margin: '11px 0 -3px', fontFamily: FONT.hand, fontSize: 15, color: 'var(--budget-ink)' }}>saving goal {money(budget.saving, currency)}</div>}
      </div>

    </>
  );

  const keypad = (
    <div role="group" aria-label="log spending">
      <SectionLabel color="var(--budget-ink)">what did you spend?</SectionLabel>
      <div style={{ padding: '12px 13px', borderRadius: 20, background: 'var(--paper)', border: `2px solid ${EDGE}`, marginBottom: 10 }}>
        <div style={{ fontFamily: FONT.hand, fontWeight: 400, fontSize: 15, lineHeight: 1.3, color: 'var(--budget-ink)', minHeight: 20, wordBreak: 'break-all' }}>
          {calc ? calc.replace(/-/g, ' − ').replace(/\+/g, ' + ') : 'tap the numbers, like 40+25+15'}
        </div>
        <div style={{ fontFamily: FONT.display, fontWeight: 700, fontSize: 26, lineHeight: 1.2, color: 'var(--budget-ink)' }}>{money(calcVal, currency)}</div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 7, marginBottom: 10 }}>
        {KEYS.map(k => {
          const kind = k === 'C' ? 'clear' : k === '+' || k === '−' ? 'op' : 'num';
          const label = k === '⌫' ? 'backspace' : k === 'C' ? 'clear' : k === '−' ? 'minus' : k === '+' ? 'plus' : k;
          const onClick = k === 'C' ? props.onClearCalc
            : k === '⌫' ? props.onBackspaceCalc
            : k === '−' ? () => props.onPressCalc('-')
            : () => props.onPressCalc(k);
          return (
            <button key={k} type="button" onClick={onClick} aria-label={label} style={calcKeyStyle(kind)}>
              {k === '⌫' ? <Icon name="backspace" size={19} strokeWidth={2.6} /> : k}
            </button>
          );
        })}
      </div>

      <input
        value={spendLabel}
        onChange={e => props.onSetSpendLabel(e.target.value)}
        onKeyDown={e => { if (e.key === 'Enter' && calcVal > 0) props.onLogSpend(); }}
        placeholder="what was it for? (optional)"
        aria-label="what the spending was for"
        style={{
          width: '100%', height: 48, borderRadius: 18, border: `2px solid ${EDGE}`,
          background: 'var(--paper)', padding: '0 14px', marginBottom: 10,
          fontFamily: FONT.body, fontWeight: 700, fontSize: 15, color: 'var(--text)',
        }}
      />

      <button
        type="button"
        onClick={props.onLogSpend}
        disabled={calcVal <= 0}
        style={{
          width: '100%', height: 52, borderRadius: 18, background: calcVal > 0 ? 'var(--budget)' : 'var(--budget-soft)',
          border: `2px solid ${EDGE}`, boxShadow: 'var(--lift)',
          fontFamily: FONT.display, fontWeight: 700, fontSize: 16, color: calcVal > 0 ? 'var(--budget-on)' : 'var(--budget-ink)', marginBottom: 16,
        }}
      >
        {calcVal > 0 ? `log ${money(calcVal, currency)} for today` : 'log spending'}
      </button>

    </div>
  );

  const recentList = (
    <>
      <SectionLabel color="var(--budget-ink)">recent spending</SectionLabel>
      {recent.length === 0 ? (
        <EmptyState title="nothing logged yet" />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {recent.map(sp => {
            const ratio = perDay > 0 ? sp.amount / perDay : 0;
            const col = ratio <= 0.7 ? 'var(--mild)' : ratio <= 1 ? 'var(--imp)' : 'var(--accent)';
            return (
              <div key={sp.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px', borderRadius: 18, background: 'var(--paper)', border: `2px solid ${EDGE}`, boxShadow: shadowInner }}>
                <span aria-hidden="true" style={{ width: 12, height: 12, flex: 'none', borderRadius: '50%', background: col, boxShadow: `0 0 0 2.5px ${INK}` }} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontFamily: FONT.body, fontWeight: 800, fontSize: 14.5, color: 'var(--text)' }}>{money(sp.amount, currency)}</div>
                  <div style={{ fontFamily: FONT.hand, fontWeight: 400, fontSize: 14, color: 'var(--muted)' }}>
                    {relativeDay(sp.date, today)}{sp.label ? ` · ${sp.label}` : ''}
                  </div>
                </div>
                <DeleteButton label={`delete spend of ${money(sp.amount, currency)}`} onClick={() => props.onDeleteSpend(sp.id)} />
              </div>
            );
          })}
        </div>
      )}
      {sorted.length > RECENT && (
        <button type="button" onClick={() => setAll(v => !v)} style={{ ...chipStyle('var(--budget-soft)', 'var(--budget-ink)'), height: 42, padding: '0 14px', fontSize: 13.5, marginTop: 10 }}>
          {all ? 'show fewer' : `show all ${sorted.length}`}
        </button>
      )}
      <div style={{ height: 14 }} />

    </>
  );

  const noteList = (
    <>
      <SectionLabel color="var(--budget-ink)">notes · to buy, bought, remember</SectionLabel>
      <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
        <input
          value={noteDraft}
          onChange={e => props.onSetNoteDraft(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') props.onAddNote(); }}
          placeholder="e.g. bought bazar"
          aria-label="new budget note"
          style={{ flex: 1, minWidth: 0, height: 50, borderRadius: 18, border: `2px solid ${EDGE}`, background: 'var(--paper)', padding: '0 14px', fontFamily: FONT.body, fontWeight: 700, fontSize: 15, color: 'var(--text)' }}
        />
        <IconButton icon="plus" label="add note" onClick={props.onAddNote} size={50} iconSize={20} bg="var(--budget)" color="var(--budget-on)" radius={18} />
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 14 }}>
        {notes.map(n => (
          <div key={n.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px', borderRadius: 18, background: n.done ? 'var(--budget-soft)' : 'var(--paper)', border: `2px solid ${EDGE}`, boxShadow: shadowInner }}>
            <button
              type="button"
              onClick={() => props.onToggleNote(n.id)}
              role="checkbox"
              aria-checked={n.done}
              aria-label={`mark ${n.text} as ${n.done ? 'not done' : 'done'}`}
              className="ap-hit"
              style={{ position: 'relative', width: 30, height: 30, flex: 'none', borderRadius: 10, border: `2px solid ${EDGE}`, background: n.done ? 'var(--budget)' : 'var(--paper)', color: 'var(--budget-on)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
            >
              {n.done && <Icon name="check" size={14} strokeWidth={3.2} />}
            </button>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div data-selectable style={{ fontFamily: FONT.body, fontWeight: 800, fontSize: 14.5, lineHeight: 1.3, color: 'var(--text)', overflowWrap: 'anywhere', textDecoration: n.done ? 'line-through' : 'none' }}>{n.text}</div>
              <div style={{ fontFamily: FONT.hand, fontWeight: 400, fontSize: 14, color: 'var(--muted)' }}>{n.date ? relativeDay(n.date, today) : ''}</div>
            </div>
            <DeleteButton label={`delete note ${n.text}`} onClick={() => props.onDeleteNote(n.id)} />
          </div>
        ))}
        {notes.length === 0 && <EmptyState title="nothing noted yet" />}
      </div>

      {notes.some(n => n.done) && (
        <button
          type="button"
          onClick={props.onClearDoneNotes}
          style={{ ...chipStyle('var(--sunk)', 'var(--muted)'), height: 42, padding: '0 14px', fontSize: 13.5, marginBottom: 14 }}
        >
          <Icon name="trash" size={13} strokeWidth={2.6} />{notes.filter(n => n.done).length === 1 ? 'clear the finished one' : `clear the ${notes.filter(n => n.done).length} finished`}
        </button>
      )}

    </>
  );

  const footer = (
    <>
      <button type="button" onClick={props.onOpenSettings} style={dashedFooterStyle('var(--budget-ink)')}>
        <Icon name="pencil" size={16} strokeWidth={2.8} />budget &amp; saving goal
      </button>
      {scopeSpent > 0 && <button type="button" onClick={props.onReset} style={{ ...dashedFooterStyle('var(--accent-ink)', 10), borderColor: 'rgba(143,44,32,.45)' }}>
        <Icon name="refresh" size={16} strokeWidth={2.8} />
        clear {viewScope === 'day' ? "today's" : viewScope === 'week' ? "this week's" : "this month's"} spending
      </button>}
    </>
  );

  if (!side) return <>{overview}{keypad}{recentList}{noteList}{footer}</>;
  if (mode === 'tablet' || mode === 'landscape' || mode === 'tabletWide') {
    return (
      <div style={{ ...cols, gridTemplateColumns: 'minmax(0,1fr) minmax(0,1fr)' }}>
        <div>{overview}{keypad}</div>
        <div>{recentList}{noteList}{footer}</div>
      </div>
    );
  }
  return (
    <div style={{ ...cols, gridTemplateColumns: 'minmax(0,1fr) minmax(0,1fr) minmax(0,1fr)' }}>
      <div>{overview}{footer}</div>
      <div>{keypad}</div>
      <div>{recentList}{noteList}</div>
    </div>
  );
}

const cols = { display: 'grid', gap: 26, alignItems: 'start', maxWidth: 1320, margin: '0 auto' } as const;
