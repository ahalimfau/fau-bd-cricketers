import { describe, expect, it } from 'vitest';
import { MAX_UNDO, planUndo, pushEntry, sameList, type UndoEntry } from './undoStack';
import { applyOp } from './rawOps';
import { sanitizeEvents } from './validate';
import type { MatchMeta } from '../engine/types';

const e = (label: string, before: unknown[], after: unknown[]): UndoEntry => ({ label, before, after });

describe('sameList', () => {
  it('compares by content, ignoring fields that are undefined', () => {
    expect(sameList([{ a: 1, b: undefined }], [{ a: 1 }])).toBe(true);
    expect(sameList([{ a: 1 }], [{ a: 2 }])).toBe(false);
    expect(sameList([1], [1, 2])).toBe(false);
  });
});

describe('planUndo', () => {
  const l0: unknown[] = [{ n: 0 }];
  const l1: unknown[] = [{ n: 0 }, { n: 1 }];
  const l2: unknown[] = [{ n: 0 }, { n: 1 }, { n: 2 }];

  it('puts back the "before" list of the last step while the list is as we left it', () => {
    const stack = [e('one', l0, l1), e('two', l1, l2)];
    const plan = planUndo(stack, JSON.parse(JSON.stringify(l2)));
    expect(plan.kind).toBe('restore');
    if (plan.kind === 'restore') {
      expect(plan.entry.label).toBe('two');
      expect(plan.entry.before).toEqual(l1);
      expect(plan.rest).toHaveLength(1);
    }
  });

  it('falls back to removing the newest entry when someone else changed the list', () => {
    const stack = [e('one', l0, l1)];
    expect(planUndo(stack, [...l1, { n: 99 }]).kind).toBe('removeLast');
  });

  it('falls back when there is no history (fresh page)', () => {
    expect(planUndo([], l1).kind).toBe('removeLast');
  });
});

describe('pushEntry', () => {
  it('keeps only the most recent steps', () => {
    let s: UndoEntry[] = [];
    for (let i = 0; i < MAX_UNDO + 10; i++) s = pushEntry(s, e(String(i), [], []));
    expect(s).toHaveLength(MAX_UNDO);
    expect(s[s.length - 1].label).toBe(String(MAX_UNDO + 9));
  });
});

describe('restore op', () => {
  const meta: MatchMeta = {
    oversPerInnings: 2,
    battingFirst: 'A',
    teamA: { name: 'Tigers', playerIds: ['a1', 'a2', 'a3'] },
    teamB: { name: 'Lions', playerIds: ['b1', 'b2', 'b3'] },
  };
  it('returns a copy of the earlier list', () => {
    const before: unknown[] = [{ kind: 'swapStrike', inn: 1 }, { kind: 'hack' }];
    const out = applyOp(['x'], sanitizeEvents(['x'], meta), { type: 'restore', raw: before });
    expect(out).toEqual(before);
    expect(out).not.toBe(before);
  });
});
