'use client';

import { useState } from 'react';
import { catOf, FONT, INK, RED } from '@/lib/constants';
import { hhmm, howLong, pretty, relativeDay, timeRange } from '@/lib/date';
import { repeatWords } from '@/lib/say';
import { readQuickAdd, type QuickAdd as Read } from '@/lib/quickAdd';
import { chipStyle } from '@/lib/style';
import { Icon } from './icons/Icon';
import { IconButton } from './ui/primitives';

/** What was understood from the words, as chips, so nothing is filed somewhere surprising. */
export function ReadChips({ read, today }: { read: Read; today: string }) {
  const chips: [string, string, string][] = [];
  const day = read.date ? relativeDay(read.date, today) + (read.endDate ? ` to ${pretty(read.endDate)}` : '') : '';
  if (read.due) chips.push([`due ${day}${read.time ? ` ${hhmm(read.time)}` : ''}`.trim(), '#ffd2cb', '#8f2c20']);
  else {
    if (day) chips.push([day, '#ffe0c2', '#8a3f31']);
    if (read.time) chips.push([read.endTime ? timeRange(read.time, read.endTime) : hhmm(read.time), '#ffe0c2', '#8a3f31']);
  }
  if (read.effort) chips.push([`about ${howLong(read.effort)}`, '#fffdfa', '#6b3a2e']);
  if (read.repeat) chips.push([repeatWords(read.repeat, read.date ?? today), '#dcecc9', '#3a5a29']);
  if (read.someday) chips.push(['some day', '#e2dcf2', '#463668']);
  if (read.cat) { const c = catOf(read.cat); chips.push([c.full, c.soft, c.ink]); }
  return <>{chips.map(([text, bg, ink]) => <span key={text} style={{ ...chipStyle(bg, ink), fontSize: 12.5 }}>{text}</span>)}</>;
}

/** One line to add a task by typing it the way you would say it. With nothing typed, the button opens the full form. */
export function QuickAdd({ today, onAdd, onOpenForm }: { today: string; onAdd: (read: Read) => void; onOpenForm: () => void }) {
  const [text, setText] = useState('');
  const read = readQuickAdd(text, today);

  const add = () => {
    if (!text.trim()) { onOpenForm(); return; }
    if (!read.title) return;
    onAdd(read);
    setText('');
  };

  return (
    <form onSubmit={e => { e.preventDefault(); add(); }} style={{ marginBottom: 14 }}>
      <div style={{ display: 'flex', gap: 8 }}>
        <input
          value={text}
          onChange={e => setText(e.target.value)}
          onKeyDown={e => { if (e.key === 'Escape') { setText(''); e.currentTarget.blur(); } }}
          placeholder="try “gym friday 5-6pm”"
          aria-label="add a task in your own words"
          style={{ flex: 1, minWidth: 0, height: 46, borderRadius: 16, border: `3px solid ${INK}`, background: '#fffdfa', padding: '0 13px', fontFamily: FONT.body, fontWeight: 700, fontSize: 15, color: '#4a251f' }}
        />
        <IconButton icon="plus" label={text.trim() ? 'add it' : 'add with all the options'} onClick={add} size={46} iconSize={19} bg={RED} color="#fff6f0" radius={16} />
      </div>
      {read.found && (
        <div aria-live="polite" style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
          <Icon name="calendar" size={15} strokeWidth={2.4} color="#74483d" />
          <ReadChips read={read} today={today} />
        </div>
      )}
    </form>
  );
}
