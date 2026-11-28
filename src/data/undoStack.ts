// What UNDO does.
//
// Every change the scorer makes (a ball, a wicket, a fix, a delete, a retire,
// an oops) is remembered as "the list before" and "the list after". UNDO puts
// the "before" list back, so it always reverses the last thing that was done:
// including a fix or a delete, which "remove the last ball" would get wrong.
//
// The history lives only on this phone. After a refresh it is empty, and UNDO
// falls back to removing the newest entry. The same fallback is used if the
// list was changed by someone else since (another phone), because then the
// remembered "before" would wipe out their work.

export interface UndoEntry {
  /** What was done, in words ("Rafi · 4 runs"). Shown as "Undone: …". */
  label: string;
  before: unknown[];
  after: unknown[];
}

/** How many steps can be undone one after another. */
export const MAX_UNDO = 40;

export function sameList(a: unknown[], b: unknown[]): boolean {
  if (a === b) return true;
  if (a.length !== b.length) return false;
  // JSON, not ===: what comes back from the server is a fresh copy, and
  // optional fields set to undefined are dropped on the way.
  return JSON.stringify(a) === JSON.stringify(b);
}

export function pushEntry(stack: UndoEntry[], entry: UndoEntry): UndoEntry[] {
  const next = [...stack, entry];
  return next.length > MAX_UNDO ? next.slice(next.length - MAX_UNDO) : next;
}

export type UndoPlan =
  | { kind: 'restore'; entry: UndoEntry; rest: UndoEntry[] }
  | { kind: 'removeLast' };

/** Decides how to undo given the list as it is right now. */
export function planUndo(stack: UndoEntry[], current: unknown[]): UndoPlan {
  const top = stack[stack.length - 1];
  if (top && sameList(top.after, current)) return { kind: 'restore', entry: top, rest: stack.slice(0, -1) };
  return { kind: 'removeLast' };
}
