'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useLayout } from '@/hooks/useLayout';
import { FONT, INK } from '@/lib/constants';
import { hasFinePointer } from '@/lib/platform';
import { IconButton } from './ui/primitives';

interface Props {
  onClose: () => void;
  zIndex?: number;
  bg?: string;
  title?: string;
  /** Leading badge beside the title. */
  badge?: ReactNode;
  titleColor?: string;
  padding?: string;
  /** Dialog width where sheets are dialogs. */
  width?: number;
  /** Starts near the top instead of centred, for content that grows, like search results. */
  top?: boolean;
  /** Buttons that stay in reach at the bottom while a long sheet scrolls. */
  footer?: ReactNode;
  children: ReactNode;
}

/**
 * The shell shared by every modal: a sheet that rises from the bottom of a phone,
 * and a dialog in the middle of anything larger, where the bottom edge is a long
 * way from whatever was just clicked.
 *
 * Escape and the scrim dismiss it, focus moves in and is put back on exit, and
 * Tab stays inside.
 */
export function Sheet({ onClose, zIndex = 60, bg = 'var(--card)', title, badge, titleColor = 'var(--title)', padding = '16px 18px 20px', width = 520, top = false, footer, children }: Props) {
  const { side: dialog } = useLayout();
  const cardRef = useRef<HTMLDivElement | null>(null);
  // Read while first rendering: by the time an effect runs, an autofocused field has already taken over.
  const [restoreTo] = useState(() => (typeof document === 'undefined' ? null : document.activeElement as HTMLElement | null));

  useEffect(() => {
    const card = cardRef.current;
    // With a mouse there is a keyboard, so a field that asks for focus keeps it.
    // On touch the sheet itself takes it, so opening one does not throw up the
    // on-screen keyboard over what was just opened.
    if (!(hasFinePointer() && card?.contains(document.activeElement))) card?.focus({ preventScroll: true });
    return () => { restoreTo?.focus?.({ preventScroll: true }); };
  }, [restoreTo]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const card = cardRef.current;
      // Only the topmost sheet listens.
      const all = document.querySelectorAll('[data-sheet]');
      if (!card || all[all.length - 1] !== card) return;
      if (e.key === 'Escape') {
        if (e.defaultPrevented) return;
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key !== 'Tab') return;
      const focusable = Array.from(card.querySelectorAll<HTMLElement>(
        'button:not(:disabled), [href], input:not(:disabled), select, textarea, [tabindex]:not([tabindex="-1"])',
      )).filter(el => el.offsetParent !== null);
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const at = document.activeElement;
      if (e.shiftKey && (at === first || at === card)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && at === last) {
        e.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div style={{
      position: 'absolute', inset: 0, zIndex, display: 'flex',
      ...(dialog
        ? { alignItems: top ? 'flex-start' : 'center', justifyContent: 'center', padding: `calc(var(--sa-top) + ${top ? 'min(9vh, 90px)' : '16px'}) 20px calc(var(--sa-bottom) + 16px)` }
        : { flexDirection: 'column', justifyContent: 'flex-end' }),
    }}>
      <button
        type="button"
        onClick={onClose}
        aria-label="dismiss"
        tabIndex={-1}
        data-still
        style={{
          position: 'absolute', inset: 0, background: 'var(--veil)', cursor: 'default',
          backdropFilter: 'blur(3px)', WebkitBackdropFilter: 'blur(3px)', animation: 'apFade .18s ease',
        }}
      />
      <div
        ref={cardRef}
        data-sheet
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        style={{
          position: 'relative',
          boxSizing: 'border-box',
          overflowY: 'auto',
          background: bg,
          border: `2.5px solid ${INK}`,
          outline: 'none',
          ...(dialog ? {
            width: `min(${width}px, 100%)`,
            maxHeight: '100%',
            borderRadius: 30,
            padding: '20px 22px 22px',
            boxShadow: '0 18px 50px var(--shade)',
            animation: 'apSettle .22s cubic-bezier(.22,1,.36,1)',
          } : {
            margin: '0 8px',
            marginBottom: 'calc(var(--sa-bottom) + 8px)',
            maxHeight: 'calc(100% - var(--sa-top) - 24px)',
            borderRadius: 34,
            padding,
            boxShadow: '0 -10px 40px var(--shade)',
            animation: 'apRise .26s cubic-bezier(.2,.9,.3,1)',
          }),
        }}
        className="ap-scroll"
      >
        {!dialog && <div aria-hidden="true" style={{ width: 48, height: 6, borderRadius: 4, background: 'color-mix(in srgb, var(--ink) 35%, transparent)', margin: '0 auto 12px' }} />}

        {title && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
            {badge}
            <h2 style={{ flex: 1, minWidth: 0, margin: 0, fontFamily: FONT.display, fontWeight: 700, fontSize: 20, lineHeight: 1.15, color: titleColor, overflowWrap: 'anywhere' }}>
              {title}
            </h2>
            <IconButton icon="close" label="close" onClick={onClose} size={42} iconSize={16} bg="var(--sunk)" />
          </div>
        )}

        {children}
        {footer && (
          <div style={{ position: 'sticky', bottom: dialog ? -22 : -20, zIndex: 5, display: 'flex', gap: 10, margin: dialog ? '0 -22px -22px' : '0 -18px -20px', padding: dialog ? '12px 22px 22px' : '12px 18px 20px', background: bg, borderTop: '2px dotted color-mix(in srgb, var(--ink) 30%, transparent)' }}>{footer}</div>
        )}
      </div>
    </div>
  );
}
