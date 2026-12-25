'use client';

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useLayout, type Layout as AppLayout } from '@/hooks/useLayout';
import { EDGE, FONT, RED } from '@/lib/constants';
import { SectionIcon } from './icons/SectionIcon';

/**
 * The first-run tour: one thing at a time instead of a wall of instructions.
 *
 * Each step dims the app, lifts one real part of the Home screen out of the dim,
 * and says a sentence or two about it. Places are marked in the UI with
 * `data-tour="…"`; a step whose place is not on screen (a hidden section, the
 * streak switched off) is simply left out. Skippable from every step.
 */

interface Step {
  /** The `data-tour` value to point at. Omitted for the opening and closing cards. */
  target?: string;
  title: string;
  text: string;
  /** Corner rounding of the lifted-out area, to match the thing inside it. */
  radius?: number;
}

/** The words fit the device: nobody taps an apple in a tab bar that is not there. */
const stepsFor = ({ side, labels, dayBeside }: AppLayout, shares: boolean): Step[] => [
  {
    title: 'hi, welcome to appledhd',
    text: "a planner that lives on your own device. let's take a quick look around, one thing at a time. it takes less than a minute.",
  },
  {
    target: 'now',
    title: 'start here',
    text: 'one thing to do now, so there is nothing to choose. start it with a timer, put it off, or ask for another.',
    radius: 34,
  },
  {
    target: 'calendar',
    title: 'your month',
    text: dayBeside
      ? "pick any day and it opens next to the month. switch to a week when you want more detail, and drag a task to move it to another day."
      : "tap any day to see what's on it. the dots are your tasks, and a day takes its colour from whatever sits at the top.",
    radius: 32,
  },
  {
    target: 'today',
    title: dayBeside ? 'the day' : 'the rest of today',
    text: dayBeside
      ? 'everything on the day you picked. add to it by typing the way you would say it, like “essay friday 5pm”.'
      : 'what is coming, by the clock, with the free time in between. tap a circle when something is done.',
    radius: 32,
  },
  {
    target: 'add',
    title: 'add anything',
    text: labels
      ? 'add a task, an exam or a reminder from any page. the N key does the same.'
      : 'tap the apple to add a task, an exam or a reminder. type it the way you would say it, like “essay due friday, takes 3 hours”.',
    radius: labels ? 28 : 999,
  },
  {
    target: 'tabs',
    title: 'your other pages',
    text: side
      ? "goals, cycle, budget and notes each have a page of their own. the one you're on stands out."
      : 'the calendar, two pages you pick yourself, and everything else under more, settings too.',
    radius: side ? 24 : 40,
  },
  {
    target: 'streak',
    title: 'your streak',
    text: 'do one thing in the app each day, like adding or ticking something off, and your flame keeps growing. a day off does not put it out.',
    radius: 999,
  },
  {
    target: 'settings',
    title: 'make it yours',
    text: `hide what you don't use and change how it looks. ${shares ? 'sign in there to have the same planner on your phone and computer.' : 'everything stays on this device, so back it up now and then from here.'}`,
    radius: side ? 24 : 999,
  },
  {
    title: "you're all set",
    text: 'a good first step: add one small thing for today.',
  },
];

interface Rect { x: number; y: number; w: number; h: number }
interface Layout {
  rect: Rect | null;
  rootW: number;
  rootH: number;
  cardH: number;
  /** Which steps have their place on screen — the rest are skipped. */
  present: boolean[];
}

const PAD = 7;
const CARD_GAP = 14;

function findTarget(name: string): HTMLElement | null {
  const el = document.querySelector<HTMLElement>(`[data-tour="${name}"]`);
  if (!el) return null;
  // Wrappers use display: contents, which has no box of its own.
  return getComputedStyle(el).display === 'contents' ? (el.firstElementChild as HTMLElement | null) : el;
}

interface Props {
  onClose: () => void;
  /** The closing card's main button: finish and open the add sheet. */
  onAddFirst: () => void;
  /** Somebody who already has a planner elsewhere. Null where devices cannot share one, or already do. */
  onHaveOne: (() => void) | null;
}

export function Tour({ onClose, onAddFirst, onHaveOne }: Props) {
  const appLayout = useLayout();
  const STEPS = useMemo(() => stepsFor(appLayout, onHaveOne !== null), [appLayout, onHaveOne]);
  const rootRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const [layout, setLayout] = useState<Layout>({ rect: null, rootW: 0, rootH: 0, cardH: 0, present: STEPS.map(s => !s.target) });

  const step = STEPS[index];
  const last = index === STEPS.length - 1;
  const first = index === 0;

  const measure = useCallback(() => {
    const root = rootRef.current;
    if (!root) return;
    const el = step?.target ? findTarget(step.target) : null;
    let rect: Rect | null = null;
    if (el) {
      const o = root.getBoundingClientRect();
      const r = el.getBoundingClientRect();
      rect = { x: r.left - o.left - PAD, y: r.top - o.top - PAD, w: r.width + PAD * 2, h: r.height + PAD * 2 };
    }
    setLayout({
      rect,
      rootW: root.clientWidth,
      rootH: root.clientHeight,
      cardH: cardRef.current?.offsetHeight ?? 0,
      present: STEPS.map(s => !s.target || !!findTarget(s.target)),
    });
  }, [step, STEPS]);

  // Bring the target into view, then measure where it landed on the next frame.
  useLayoutEffect(() => {
    if (step?.target) findTarget(step.target)?.scrollIntoView({ block: 'nearest' });
    // The keyboard follows along: Enter moves on, Escape leaves.
    cardRef.current?.querySelector<HTMLElement>('[data-next]')?.focus({ preventScroll: true });
    const frame = requestAnimationFrame(measure);
    return () => cancelAnimationFrame(frame);
  }, [step, measure]);

  // Follow the target if anything moves it: rotation, scrolling, or the page
  // settling (fonts and the calendar can still be laying out when the tour opens).
  useEffect(() => {
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    const el = step?.target ? findTarget(step.target) : null;
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    if (el) observer?.observe(el);
    if (rootRef.current) observer?.observe(rootRef.current);
    return () => {
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
      observer?.disconnect();
    };
  }, [measure, step]);

  // Under the lifted-out area when it fits, over it when that fits, and otherwise
  // (a tall calendar, a sidebar) next to it, on whichever side has the room.
  const { rect, rootW, rootH, cardH } = layout;
  const cardW = Math.min(420, rootW - 28);
  let place: React.CSSProperties = { left: 14, right: 14, margin: '0 auto', top: '50%', transform: 'translateY(-50%)' };
  if (rect) {
    const below = rect.y + rect.h + CARD_GAP;
    const above = rect.y - CARD_GAP - cardH;
    const rightOf = rect.x + rect.w + CARD_GAP;
    const leftOf = rect.x - CARD_GAP - cardW;
    const across = Math.max(14, Math.min(rootW - cardW - 14, rect.x + rect.w / 2 - cardW / 2));
    const down = Math.max(12, Math.min(rootH - cardH - 12, rect.y + rect.h / 2 - cardH / 2));
    const narrow = rect.w < rootW * 0.3;
    if (narrow && rightOf + cardW < rootW - 12) place = { left: rightOf, top: down };
    else if (below + cardH < rootH - 12) place = { left: across, top: below };
    else if (above > 12) place = { left: across, top: above };
    else if (rightOf + cardW < rootW - 12) place = { left: rightOf, top: down };
    else if (leftOf > 12) place = { left: leftOf, top: down };
    else place = { left: across, bottom: 14 };
  }

  // Moving on skips any step whose place is not on screen (a hidden section, the streak switched off).
  const go = (dir: 1 | -1) => {
    let i = index + dir;
    while (i > 0 && i < STEPS.length - 1 && STEPS[i].target && !findTarget(STEPS[i].target as string)) i += dir;
    setIndex(Math.max(0, Math.min(STEPS.length - 1, i)));
  };
  const next = () => go(1);
  const back = () => go(-1);

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') onClose();
    else if (e.key === 'ArrowRight' && !last) next();
    else if (e.key === 'ArrowLeft' && !first) back();
    else if (e.key === 'Tab') {
      const stops = Array.from(cardRef.current?.querySelectorAll('button') ?? []);
      const at = stops.indexOf(document.activeElement as HTMLButtonElement);
      stops[(at + (e.shiftKey ? -1 : 1) + stops.length) % stops.length]?.focus();
    } else return;
    e.preventDefault();
    e.stopPropagation();
  };

  // Progress counts only the steps that will actually be shown.
  const shown = STEPS.map((_, i) => i).filter(i => layout.present[i]);
  const position = shown.indexOf(index);

  return (
    <div
      ref={rootRef}
      role="dialog"
      aria-modal="true"
      aria-label="app tour"
      onKeyDown={onKey}
      style={{ position: 'absolute', inset: 0, zIndex: 100 }}
    >
      {/* The dim. With a target, it is the huge shadow of the lifted-out area, so the hole needs no masking. */}
      {rect ? (
        <div
          aria-hidden="true"
          style={{
            position: 'absolute',
            left: rect.x, top: rect.y, width: rect.w, height: rect.h,
            borderRadius: Math.min(step.radius ?? 24, rect.h / 2 + PAD),
            boxShadow: '0 0 0 3px var(--glow), 0 0 0 9999px rgba(42,16,10,.62)',
            transition: 'left .3s ease, top .3s ease, width .3s ease, height .3s ease, border-radius .3s ease',
            pointerEvents: 'none',
          }}
        />
      ) : (
        <div aria-hidden="true" style={{ position: 'absolute', inset: 0, background: 'rgba(42,16,10,.62)' }} />
      )}

      {/* Catches taps on the rest of the app, so nothing changes underneath mid-tour. */}
      <div style={{ position: 'absolute', inset: 0 }} />

      <div
        ref={cardRef}
        aria-live="polite"
        style={{
          position: 'absolute',
          boxSizing: 'border-box',
          width: cardW > 0 ? cardW : undefined,
          ...place,
          padding: '16px 16px 14px',
          borderRadius: 26,
          background: 'var(--card)',
          border: `2px solid ${EDGE}`,
          boxShadow: 'var(--lift-card)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
          {(first || last) && <SectionIcon slot="brand" size={42} />}
          <div style={{ flex: 1, minWidth: 0, fontFamily: FONT.display, fontWeight: 700, fontSize: 20, lineHeight: 1.15, color: 'var(--title)' }}>
            {step.title}
          </div>
          {!last && (
            <button
              type="button"
              onClick={onClose}
              style={{ flex: 'none', height: 42, padding: '0 12px', borderRadius: 12, background: 'transparent', border: 'none', fontFamily: FONT.body, fontWeight: 800, fontSize: 14, color: 'var(--muted)' }}
            >
              skip
            </button>
          )}
        </div>

        <p style={{ margin: '0 0 14px', fontFamily: FONT.body, fontWeight: 700, fontSize: 15, lineHeight: 1.45, color: 'var(--title)' }}>
          {step.text}
        </p>

        {first && onHaveOne && (
          <button type="button" onClick={onHaveOne} style={{ display: 'block', height: 42, margin: '-8px 0 6px -10px', padding: '0 10px', borderRadius: 12, background: 'transparent', border: 'none', fontFamily: FONT.body, fontWeight: 800, fontSize: 14.5, color: 'var(--muted)' }}>
            i have it on another device
          </button>
        )}

        <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
          {/* Progress: which step of how many, without numbers to parse. */}
          <div aria-label={`step ${position + 1} of ${shown.length}`} style={{ display: 'flex', gap: 5, flex: 1, minWidth: 0 }}>
            {!first && !last && shown.map((stepIndex, i) => (
              <span
                key={stepIndex}
                style={{
                  width: stepIndex === index ? 18 : 8, height: 8, borderRadius: 4,
                  background: i <= position ? 'var(--accent)' : 'var(--sunk)',
                  transition: 'width .25s ease',
                }}
              />
            ))}
          </div>

          {!first && !last && (
            <button type="button" onClick={back} style={secondaryBtn}>back</button>
          )}
          {last ? (
            <>
              <button type="button" onClick={onClose} style={secondaryBtn}>look around</button>
              <button type="button" data-next onClick={onAddFirst} style={primaryBtn}>add something</button>
            </>
          ) : (
            <button type="button" data-next onClick={next} style={primaryBtn}>{first ? 'show me' : 'next'}</button>
          )}
        </div>
      </div>
    </div>
  );
}

const secondaryBtn: React.CSSProperties = {
  flex: 'none', height: 44, padding: '0 14px', borderRadius: 15,
  background: 'var(--paper)', border: `2px solid ${EDGE}`,
  fontFamily: FONT.display, fontWeight: 700, fontSize: 14.5, color: 'var(--muted)',
};

const primaryBtn: React.CSSProperties = {
  flex: 'none', height: 44, padding: '0 18px', borderRadius: 15,
  background: RED, border: `2px solid ${EDGE}`,
  boxShadow: 'var(--lift)',
  fontFamily: FONT.display, fontWeight: 700, fontSize: 15, color: 'var(--on-accent)',
};
