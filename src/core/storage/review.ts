import { getDb, newSrs, type SavedPhrase, type SrsState } from './idb';

/**
 * Spaced repetition for saved phrases: a small SM-2 variant with four answers. Pure scheduling
 * (`schedule`) plus the IndexedDB queries the review page and the popup need.
 */

export type Grade = 'again' | 'hard' | 'good' | 'easy';

const DAY = 24 * 60 * 60 * 1000;
const MIN = 60 * 1000;
/** A forgotten phrase comes back within the same session. */
const RELEARN_MS = 10 * MIN;
const MAX_INTERVAL_DAYS = 365;

export function schedule(prev: SrsState | undefined, grade: Grade, now = Date.now()): SrsState {
  const s = prev ?? newSrs(now);
  if (grade === 'again') {
    return {
      due: now + RELEARN_MS,
      interval: 0,
      ease: Math.max(1.3, s.ease - 0.2),
      reps: 0,
      lapses: s.lapses + 1,
      lastReview: now,
    };
  }
  let interval: number;
  let ease = s.ease;
  if (grade === 'hard') {
    interval = s.reps === 0 ? 1 : Math.max(1, s.interval * 1.2);
    ease = Math.max(1.3, ease - 0.15);
  } else if (grade === 'good') {
    interval = s.reps === 0 ? 1 : s.reps === 1 ? 3 : s.interval * ease;
  } else {
    interval = s.reps === 0 ? 4 : Math.max(s.interval + 1, s.interval * ease * 1.3);
    ease += 0.15;
  }
  interval = Math.min(MAX_INTERVAL_DAYS, Math.round(interval * 10) / 10);
  return { due: now + interval * DAY, interval, ease, reps: s.reps + 1, lapses: s.lapses, lastReview: now };
}

/** Rough "next time" for the answer buttons: "10 min", "1 d", "3 d". */
export function previewInterval(prev: SrsState | undefined, grade: Grade, now = Date.now()): number {
  return schedule(prev, grade, now).due - now;
}

export async function dueCount(now = Date.now()): Promise<number> {
  return (await getDb()).countFromIndex('phrases', 'byDue', IDBKeyRange.upperBound(now));
}

export async function reviewStats(now = Date.now()): Promise<{ total: number; due: number }> {
  const db = await getDb();
  const [total, due] = await Promise.all([db.count('phrases'), dueCount(now)]);
  return { total, due };
}

/** Due phrases, longest overdue first. */
export async function duePhrases(limit = 50, now = Date.now()): Promise<SavedPhrase[]> {
  const db = await getDb();
  const out: SavedPhrase[] = [];
  let cursor = await db.transaction('phrases').store.index('byDue').openCursor(IDBKeyRange.upperBound(now));
  while (cursor && out.length < limit) {
    out.push(cursor.value);
    cursor = await cursor.continue();
  }
  return out;
}

export async function gradePhrase(id: number, grade: Grade, now = Date.now()): Promise<SavedPhrase | null> {
  const db = await getDb();
  const p = await db.get('phrases', id);
  if (!p) return null;
  const next = { ...p, srs: schedule(p.srs, grade, now) };
  await db.put('phrases', next);
  return next;
}

/** Lower-case words, apostrophes unified: how saved expressions are matched in subtitles. */
export function normalizeExpr(s: string): string {
  return s
    .toLowerCase()
    .replace(/[’`]/g, "'")
    .replace(/[^\p{L}\p{N}' ]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Expressions to mark in the subtitles; short or very common single words are left out. */
export async function savedExpressions(): Promise<string[]> {
  const all = await (await getDb()).getAll('phrases');
  const set = new Set<string>();
  for (const p of all) {
    const e = normalizeExpr(p.phrase);
    if (e.length >= 3 && e.split(' ').length <= 8) set.add(e);
  }
  return [...set];
}
