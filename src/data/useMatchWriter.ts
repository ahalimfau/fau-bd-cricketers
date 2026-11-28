import { useCallback, useRef } from 'react';
import type { MatchEvent } from '../engine/types';
import { applyOp, type Op } from './rawOps';
import { writeErrorText, writeMatch } from './repo';
import { planUndo, pushEntry, type UndoEntry } from './undoStack';
import { sanitizeEvents, type MatchDoc, type MatchStatus } from './validate';

interface Base {
  id: string;
  raw: unknown[];
  version: number;
}

/** What UNDO just did: put back a remembered step, or removed the newest entry. */
export interface UndoResult {
  /** The step that was reversed, in words (when a remembered step was put back). */
  label?: string;
  /** The entry that was removed (when there was no remembered step). */
  removed?: MatchEvent;
}

/**
 * Sends scoring changes to Firestore.
 *
 * Each write must carry version = stored version + 1 (enforced by the rules,
 * so two phones can't overwrite each other). Fast double taps can happen
 * before the screen has re-rendered, so the last written list and version are
 * remembered here and used as the base for the next tap. If the server ever
 * refuses a write, that memory is dropped and the next tap starts again from
 * what the server has.
 *
 * It also remembers each step you make, so `undo` reverses the last thing you
 * did (see undoStack.ts).
 */
export function useMatchWriter(match: MatchDoc | null, onError: (msg: string) => void) {
  const latest = useRef<Base | null>(null);
  const history = useRef<{ id: string; stack: UndoEntry[] }>({ id: '', stack: [] });

  const baseOf = (m: MatchDoc): Base => {
    const l = latest.current;
    return l && l.id === m.id && l.version > m.version ? l : { id: m.id, raw: m.raw, version: m.version };
  };

  const commit = (m: MatchDoc, base: Base, raw: unknown[], status?: MatchStatus) => {
    const next: Base = { id: m.id, raw, version: base.version + 1 };
    latest.current = next;
    writeMatch(m.id, raw, next.version, status).catch((e) => {
      if (latest.current === next || (latest.current && latest.current.version >= next.version)) latest.current = null;
      // Later steps were built on this one, so none of them can be put back safely.
      history.current = { id: m.id, stack: [] };
      onError(writeErrorText(e));
    });
  };

  /**
   * Applies one change. Pass `label` for anything the scorer could want to
   * undo; it is remembered for UNDO and shown as "Undone: <label>".
   */
  const write = useCallback(
    (op: Op, status?: MatchStatus, label?: string) => {
      if (!match) return;
      const base = baseOf(match);
      const clean = sanitizeEvents(base.raw, match.meta);
      let raw: unknown[];
      try {
        raw = applyOp(base.raw, clean, op);
      } catch (e) {
        onError(e instanceof Error ? e.message : 'That change could not be applied.');
        return;
      }
      commit(match, base, raw, status);
      if (label !== undefined && op.type !== 'none') {
        const h = history.current.id === match.id ? history.current.stack : [];
        history.current = { id: match.id, stack: pushEntry(h, { label, before: base.raw, after: raw }) };
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [match, onError],
  );

  /** Reverses the last thing done. Returns null when there is nothing to undo. */
  const undo = useCallback((): UndoResult | null => {
    if (!match) return null;
    const base = baseOf(match);
    const stack = history.current.id === match.id ? history.current.stack : [];
    const plan = planUndo(stack, base.raw);
    if (plan.kind === 'restore') {
      history.current = { id: match.id, stack: plan.rest };
      commit(match, base, plan.entry.before.slice());
      return { label: plan.entry.label };
    }
    // Nothing remembered (fresh page, or someone else changed the match): take off the newest entry.
    history.current = { id: match.id, stack: [] };
    const clean = sanitizeEvents(base.raw, match.meta);
    const removed = clean.events[clean.events.length - 1];
    if (!removed) return null;
    commit(match, base, applyOp(base.raw, clean, { type: 'undo' }));
    return { removed };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [match, onError]);

  /** True when UNDO would do something. */
  const canUndo = !!match && ((history.current.id === match.id && history.current.stack.length > 0) || match.clean.events.length > 0);

  return { write, undo, canUndo };
}
