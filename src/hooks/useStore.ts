'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { emptyData } from '@/lib/defaults';
import { initNative } from '@/lib/native';
import { KEY, loadData, parseSaved, saveData } from '@/lib/persist';
import { onSavedElsewhere, readNow } from '@/lib/storage';
import type { Held } from '@/lib/cloud';
import type { PersistedData } from '@/lib/types';
import { revert } from '@/lib/undo';

export interface UndoEntry {
  label: string;
  run: (now: PersistedData) => PersistedData;
}

/** Something the owner has to know about their saved planner. */
export type StoreProblem =
  /** Storage did not answer. Nothing is saved until it does, so nothing is overwritten. */
  | { kind: 'unavailable' }
  /** The saved planner could not be read; `raw` is the untouched copy. */
  | { kind: 'broken'; raw: string }
  /** The last change did not reach storage, usually because it is full. */
  | { kind: 'unsaved' };

export interface Store {
  data: PersistedData;
  /** False until storage has been read, so the UI can hold back a flash of empty state. */
  ready: boolean;
  problem: StoreProblem | null;
  /** Tries reading storage again after it was unavailable. */
  retry: () => void;
  dismissProblem: () => void;
  /** Apply a change. Pass a label to make it undoable. */
  update: (fn: (d: PersistedData) => PersistedData, undoLabel?: string) => void;
  /** Replace everything — used by import and reset. */
  replaceAll: (next: PersistedData, undoLabel?: string) => void;
  undo: UndoEntry | null;
  runUndo: () => void;
  dismissUndo: () => void;
  /** The same planner, for what keeps it together with the person's other devices. */
  held: Held;
}

const savedNow = () => parseSaved(readNow(KEY));

const UNDO_TTL = 7000;
const SAVE_DELAY = 400;

export function useStore(): Store {
  const [data, setData] = useState<PersistedData>(emptyData);
  const [ready, setReady] = useState(false);
  const [problem, setProblem] = useState<StoreProblem | null>(null);
  const [undo, setUndo] = useState<UndoEntry | null>(null);
  const [attempt, setAttempt] = useState(0);

  // The newest data, read by handlers. Every change is worked out from this once,
  // outside React's state updaters, which may run twice for a single change.
  const latest = useRef(data);
  /** True while `latest` holds something storage does not. */
  const dirty = useRef(false);
  /** When a hand last changed something here. */
  const touched = useRef(0);
  const saveTimer = useRef<number | undefined>(undefined);
  const undoTimer = useRef<number | undefined>(undefined);

  // ---- load ------------------------------------------------------------
  useEffect(() => {
    let cancelled = false;
    // The native storage driver has to be registered before the first read, or
    // the app would load from the webview's evictable localStorage instead.
    initNative().then(loadData).then(loaded => {
      if (cancelled) return;
      latest.current = loaded.data;
      setData(loaded.data);
      setProblem(loaded.broken ? { kind: 'broken', raw: loaded.broken } : null);
      setReady(true);
    }).catch(() => {
      if (!cancelled) setProblem({ kind: 'unavailable' });
    });
    return () => { cancelled = true; };
  }, [attempt]);

  // ---- save ------------------------------------------------------------
  const settle = useCallback((): Promise<boolean> => {
    window.clearTimeout(saveTimer.current);
    if (!dirty.current) return Promise.resolve(true);
    dirty.current = false;
    return saveData(latest.current).then(
      () => { setProblem(p => (p?.kind === 'unsaved' ? null : p)); return true; },
      () => {
        dirty.current = true;
        setProblem({ kind: 'unsaved' });
        return false;
      },
    );
  }, []);
  const flush = useCallback(() => { void settle(); }, [settle]);

  const commit = useCallback((next: PersistedData) => {
    latest.current = next;
    dirty.current = true;
    setData(next);
    window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(flush, SAVE_DELAY);
  }, [flush]);

  // A backgrounded app can be killed by the OS without warning; save immediately
  // rather than losing whatever the delay was still holding.
  useEffect(() => {
    const onHide = () => { if (document.visibilityState === 'hidden') flush(); };
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', flush);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', flush);
    };
  }, [flush]);

  // Two windows of the web app used to save over each other: whichever wrote last
  // won, with a copy of the planner from before the other's changes. Taking on
  // what the other window saved keeps both working from the same one.
  useEffect(() => {
    if (!ready) return;
    return onSavedElsewhere(KEY, raw => {
      const theirs = parseSaved(raw);
      if (!theirs) return;
      window.clearTimeout(saveTimer.current);
      dirty.current = false;
      latest.current = theirs;
      setData(theirs);
    });
  }, [ready]);

  // ---- changes ---------------------------------------------------------
  const armUndo = useCallback((entry: UndoEntry) => {
    setUndo(entry);
    window.clearTimeout(undoTimer.current);
    undoTimer.current = window.setTimeout(() => setUndo(null), UNDO_TTL);
  }, []);

  const update = useCallback((fn: (d: PersistedData) => PersistedData, undoLabel?: string) => {
    const before = latest.current;
    const after = fn(before);
    if (after === before) return;
    touched.current = Date.now();
    commit(after);
    if (undoLabel) armUndo({ label: undoLabel, run: now => revert(now, before, after) });
  }, [armUndo, commit]);

  const replaceAll = useCallback((next: PersistedData, undoLabel?: string) => {
    const before = latest.current;
    touched.current = Date.now();
    commit(next);
    if (undoLabel) armUndo({ label: undoLabel, run: () => before });
  }, [armUndo, commit]);

  const dismissUndo = useCallback(() => {
    window.clearTimeout(undoTimer.current);
    setUndo(null);
  }, []);

  const runUndo = useCallback(() => {
    if (undo) commit(undo.run(latest.current));
    dismissUndo();
  }, [undo, commit, dismissUndo]);

  useEffect(() => () => {
    window.clearTimeout(undoTimer.current);
    window.clearTimeout(saveTimer.current);
  }, []);

  const retry = useCallback(() => { setProblem(null); setAttempt(n => n + 1); }, []);
  const dismissProblem = useCallback(() => setProblem(null), []);

  const held = useMemo<Held>(() => ({
    now: () => latest.current,
    fresh: () => {
      if (dirty.current) return latest.current;
      const theirs = savedNow();
      if (theirs && JSON.stringify(theirs) !== JSON.stringify(latest.current)) { latest.current = theirs; setData(theirs); }
      return latest.current;
    },
    take: next => { commit(next); return settle(); },
    settle,
    touched: () => touched.current,
  }), [commit, settle]);

  return { data, ready, problem, retry, dismissProblem, update, replaceAll, undo, runUndo, dismissUndo, held };
}
