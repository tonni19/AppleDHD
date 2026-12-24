'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { appendItem, hasChecklist, moveChecked, moveLine, parseLines, progressOf, realign, removeChecked, toggleChecked } from '@/lib/checklist';
import { EDGE, FONT, INK, STICKY_TINT } from '@/lib/constants';
import { chipStyle } from '@/lib/style';
import type { ListNote } from '@/lib/types';
import { Icon } from '../icons/Icon';
import { IconButton } from '../ui/primitives';

interface Props {
  note: ListNote;
  onSetText: (v: string) => void;
  onSetChecked: (checked: number[]) => void;
  onSetContent: (text: string, checked: number[]) => void;
  onSetColor: (color: number) => void;
  /** Drops the ticked lines. Undoable, unlike the edits around it. */
  onClearTicked: (text: string, checked: number[]) => void;
  onTick: () => void;
}

/**
 * A page: ruled paper you can write on, or tick through.
 *
 * The text is the only stored form. Check mode reads checklist lines back out of
 * it and writes changes straight back, so a note is never trapped in one shape —
 * delete a dash in write mode and that line stops being a checkbox.
 */
export function NoteScreen({ note, onSetText, onSetChecked, onSetContent, onSetColor, onClearTicked, onTick }: Props) {
  const [checkMode, setCheckMode] = useState(() => hasChecklist(note.text));
  const [newItem, setNewItem] = useState('');
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const ref = useRef<HTMLTextAreaElement | null>(null);
  const rows = useRef(new Map<number, HTMLDivElement>());

  const lines = parseLines(note.text, note.checked);
  const progress = progressOf(note.text, note.checked);
  const items = lines.filter(l => l.isItem);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = Math.max(420, el.scrollHeight) + 'px';
  }, [note.text, note.id, checkMode]);

  const addItem = () => {
    if (!newItem.trim()) return;
    onSetText(appendItem(note.text, newItem));
    setNewItem('');
  };

  /** Which item row the pointer is over, as a raw line index. */
  const rowAt = useCallback((y: number): number | null => {
    let hit: number | null = null;
    rows.current.forEach((el, index) => {
      const r = el.getBoundingClientRect();
      if (y >= r.top && y <= r.bottom) hit = index;
    });
    return hit;
  }, []);

  /** Moves an item past its neighbour, skipping the plain lines between them. */
  const nudge = (index: number, dir: 1 | -1) => {
    const at = items.findIndex(l => l.index === index);
    const to = items[at + dir];
    if (!to) return;
    onSetContent(moveLine(note.text, index, to.index), moveChecked(note.checked, index, to.index));
    // The rows are keyed by line, so focus has to follow the item to its new one.
    window.requestAnimationFrame(() => rows.current.get(to.index)?.querySelector<HTMLElement>('[data-arrows]')?.focus());
  };

  const startDrag = (e: React.PointerEvent, index: number) => {
    e.preventDefault();
    e.stopPropagation();
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    setDragIndex(index);
    onTick();
  };

  const moveDrag = (e: React.PointerEvent, index: number) => {
    if (dragIndex !== index) return;
    const over = rowAt(e.clientY);
    if (over !== null && over !== index) {
      onSetContent(moveLine(note.text, index, over), moveChecked(note.checked, index, over));
      setDragIndex(over);
    }
  };

  const endDrag = (e: React.PointerEvent) => {
    if (dragIndex === null) return;
    try { (e.target as HTMLElement).releasePointerCapture(e.pointerId); } catch { /* already gone */ }
    setDragIndex(null);
  };

  return (
    <>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
        <button type="button" onClick={() => setCheckMode(false)} aria-pressed={!checkMode} style={modeBtn(!checkMode)}>
          <Icon name="pencil" size={15} strokeWidth={2.6} />write
        </button>
        <button type="button" onClick={() => setCheckMode(true)} aria-pressed={checkMode} style={modeBtn(checkMode)}>
          <Icon name="checklist" size={15} strokeWidth={2.6} />check
        </button>
        <div style={{ flex: 1 }} />
        {progress.total > 0 && (
          <span style={chipStyle(progress.done === progress.total ? 'var(--mild-soft)' : 'var(--sunk)', progress.done === progress.total ? 'var(--mild-ink)' : 'var(--muted)')}>
            {progress.done}/{progress.total}
          </span>
        )}
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 14 }}>
        {STICKY_TINT.map((c, i) => (
          <button
            key={c}
            type="button"
            onClick={() => onSetColor(i)}
            aria-label={`colour ${i + 1}`}
            aria-pressed={i === note.color}
            className="ap-hit"
            style={{
              position: 'relative', width: 30, height: 30, flex: 'none', borderRadius: '50%', background: c,
              border: `3px solid ${i === note.color ? INK : 'color-mix(in srgb, var(--ink) 30%, transparent)'}`,
              boxShadow: i === note.color ? '2px 2px 0 var(--shade)' : 'none',
            }}
          />
        ))}
      </div>

      {checkMode ? (
        <>
          {items.length === 0 && (
            <div style={{ fontFamily: FONT.hand, fontWeight: 400, fontSize: 16.5, lineHeight: 1.4, color: 'var(--muted)', marginBottom: 14 }}>
              nothing to tick yet. add one below, or start a line with a dash in write mode.
            </div>
          )}

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 14 }}>
            {lines.map(line => (line.isItem ? (
              <div
                key={line.index}
                ref={el => { if (el) rows.current.set(line.index, el); else rows.current.delete(line.index); }}
                style={{
                  position: 'relative',
                  display: 'flex', alignItems: 'center', gap: 10,
                  padding: '11px 10px 11px 12px', borderRadius: 18,
                  background: line.checked ? 'var(--sunk)' : 'var(--paper)',
                  border: `2px solid ${EDGE}`,
                  boxShadow: dragIndex === line.index ? 'var(--lift-card)' : 'var(--lift)',
                  transform: dragIndex === line.index ? 'scale(1.02)' : 'none',
                  zIndex: dragIndex === line.index ? 3 : 1,
                }}
              >
                <button
                  type="button"
                  onClick={() => { onTick(); onSetChecked(toggleChecked(note.checked, line.index)); }}
                  role="checkbox"
                  aria-checked={line.checked}
                  aria-label={line.label || 'item'}
                  className="ap-hit"
                  style={{
                    position: 'relative', width: 28, height: 28, flex: 'none', borderRadius: 9,
                    border: `2px solid ${EDGE}`, background: line.checked ? 'var(--mild)' : 'var(--paper)',
                    color: 'var(--paper)', display: 'flex', alignItems: 'center', justifyContent: 'center',
                  }}
                >
                  {line.checked && <Icon name="check" size={14} strokeWidth={3.4} />}
                </button>

                <button
                  type="button"
                  data-still
                  tabIndex={-1}
                  onClick={() => { onTick(); onSetChecked(toggleChecked(note.checked, line.index)); }}
                  style={{ flex: 1, minWidth: 0, textAlign: 'left' }}
                >
                  <span data-selectable style={{
                    fontFamily: FONT.body, fontWeight: 700, fontSize: 15.5, lineHeight: 1.35,
                    color: line.checked ? 'var(--muted)' : 'var(--text)', overflowWrap: 'anywhere',
                  }}>
                    {line.label || '—'}
                  </span>
                </button>

                {/* The handle owns the gesture so a swipe on the row still
                    scrolls the page; touch-action none is safe on 30px. */}
                <div
                  role="button"
                  tabIndex={0}
                  aria-label={`move ${line.label || 'item'}, arrow keys work too`}
                  data-arrows
                  className="ap-hit"
                  onKeyDown={e => {
                    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
                    e.preventDefault();
                    nudge(line.index, e.key === 'ArrowUp' ? -1 : 1);
                  }}
                  onPointerDown={e => startDrag(e, line.index)}
                  onPointerMove={e => moveDrag(e, line.index)}
                  onPointerUp={endDrag}
                  onPointerCancel={endDrag}
                  style={{
                    position: 'relative', width: 30, height: 30, flex: 'none', borderRadius: 8,
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    color: 'var(--muted)', cursor: 'grab', touchAction: 'none',
                  }}
                >
                  <Icon name="drag" size={15} strokeWidth={3} />
                </div>

                {/* A struck item is crossed right through, the way you would on
                    paper — the old line-through only marked the words. */}
                {line.checked && (
                  <span
                    aria-hidden="true"
                    style={{
                      position: 'absolute', left: 48, right: 10, top: '50%',
                      height: 2.5, borderRadius: 2, background: 'color-mix(in srgb, var(--ink) 75%, transparent)',
                    }}
                  />
                )}
              </div>
            ) : line.raw.trim() ? (
              <div key={line.index} data-selectable style={{ fontFamily: FONT.hand, fontWeight: 400, fontSize: 17, lineHeight: 1.35, color: 'var(--muted)', padding: '2px 4px' }}>
                {line.raw}
              </div>
            ) : null))}
          </div>

          <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
            <input
              value={newItem}
              onChange={e => setNewItem(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') addItem(); }}
              placeholder="add an item"
              aria-label="add a checklist item"
              style={{
                flex: 1, minWidth: 0, height: 50, borderRadius: 18, border: `2px solid ${EDGE}`,
                background: 'var(--paper)', padding: '0 14px',
                fontFamily: FONT.body, fontWeight: 700, fontSize: 15, color: 'var(--text)',
              }}
            />
            <IconButton icon="plus" label="add item" onClick={addItem} size={50} iconSize={20} bg="var(--imp)" color="var(--title)" radius={18} />
          </div>

          {progress.done > 0 && (
            <button
              type="button"
              onClick={() => { const r = removeChecked(note.text, note.checked); onClearTicked(r.text, r.checked); }}
              style={{ ...chipStyle('var(--sunk)', 'var(--muted)'), height: 42, padding: '0 14px', fontSize: 13.5 }}
            >
              <Icon name="trash" size={13} strokeWidth={2.6} />{progress.done === 1 ? 'clear the ticked one' : `clear the ${progress.done} ticked`}
            </button>
          )}
        </>
      ) : (
        // A textarea cannot style one line differently from another, so the
        // struck-through text is a mirror layer underneath with identical
        // metrics. The textarea sits on top with transparent glyphs, keeping
        // real editing, selection and the caret — only the painting moves.
        <div
          style={{
            position: 'relative',
            minHeight: 420,
            background: 'repeating-linear-gradient(180deg, transparent 0 31px, color-mix(in srgb, var(--ink) 16%, transparent) 31px 33px)',
          }}
        >
          <div aria-hidden="true" style={{ ...writeType, position: 'absolute', inset: 0, pointerEvents: 'none' }}>
            {note.text === '' && (
              <div style={{ color: 'var(--muted)' }}>write anything here…</div>
            )}
            {note.text !== '' && lines.map(line => (
              <div
                key={line.index}
                style={{
                  textDecoration: line.isItem && line.checked ? 'line-through' : 'none',
                  textDecorationThickness: 2,
                  textDecorationColor: 'color-mix(in srgb, var(--ink) 80%, transparent)',
                  color: line.isItem && line.checked ? 'rgba(74,58,38,.72)' : 'var(--text)',
                }}
              >
                {/* An empty line still has to occupy its row. */}
                {line.raw === '' ? '​' : line.raw}
              </div>
            ))}
          </div>

          <textarea
            ref={ref}
            value={note.text}
            onChange={e => onSetContent(e.target.value, realign(note.text, e.target.value, note.checked))}
            placeholder={'write anything here…\n\nstart a line with - to make it tickable'}
            aria-label={`contents of ${note.title}`}
            style={{
              ...writeType,
              position: 'relative',
              display: 'block',
              minHeight: 420,
              border: 0,
              outline: 'none',
              resize: 'none',
              background: 'transparent',
              color: 'transparent',
              WebkitTextFillColor: 'transparent',
              caretColor: INK,
              overflow: 'hidden',
            }}
          />
        </div>
      )}
    </>
  );
}

/**
 * The typography both write-mode layers share.
 *
 * Wrapping has to be byte-identical between the mirror and the textarea, so
 * every property that can influence a line break lives here and nowhere else.
 */
const writeType: React.CSSProperties = {
  width: '100%',
  boxSizing: 'border-box',
  padding: 0,
  margin: 0,
  border: 0,
  fontFamily: FONT.body,
  fontWeight: 700,
  fontSize: 16,
  lineHeight: '33px',
  letterSpacing: 'normal',
  whiteSpace: 'pre-wrap',
  overflowWrap: 'break-word',
  wordBreak: 'normal',
  textAlign: 'left',
};

function modeBtn(on: boolean): React.CSSProperties {
  return {
    display: 'flex', alignItems: 'center', gap: 6,
    height: 42, padding: '0 14px', borderRadius: 14,
    background: on ? 'var(--imp-soft)' : 'var(--paper)',
    border: `2px solid ${EDGE}`,
    color: on ? 'var(--imp-ink)' : 'var(--muted)',
    boxShadow: on ? 'var(--lift)' : 'none',
    fontFamily: FONT.display, fontWeight: 700, fontSize: 14,
  };
}
