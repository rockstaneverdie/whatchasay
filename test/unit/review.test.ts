import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { markSaved, normalizeExpr } from '../../src/core/storage/expr';
import { newSrs, resetDbForTests } from '../../src/core/storage/idb';
import { addPhrase } from '../../src/core/storage/phrases';
import {
  duePhrases,
  gradePhrase,
  reviewStats,
  savedExpressions,
  schedule,
} from '../../src/core/storage/review';

const DAY = 86_400_000;

beforeEach(async () => {
  await resetDbForTests();
  await new Promise((resolve) => {
    const r = indexedDB.deleteDatabase('subtext');
    r.onsuccess = r.onerror = r.onblocked = resolve;
  });
});

describe('spaced repetition schedule', () => {
  const t0 = 1_000_000;

  it('grows intervals with good answers: 1, 3, then × ease', () => {
    let s = schedule(newSrs(t0), 'good', t0);
    expect(s.interval).toBe(1);
    s = schedule(s, 'good', t0);
    expect(s.interval).toBe(3);
    s = schedule(s, 'good', t0);
    expect(s.interval).toBe(7.5);
    expect(s.due).toBe(t0 + 7.5 * DAY);
  });

  it('brings a forgotten phrase back in minutes and lowers its ease', () => {
    const s = schedule({ ...newSrs(t0), reps: 3, interval: 10 }, 'again', t0);
    expect(s).toMatchObject({ reps: 0, interval: 0, lapses: 1, ease: 2.3 });
    expect(s.due - t0).toBe(10 * 60_000);
  });

  it('gives easy a head start and never drops ease below 1.3', () => {
    expect(schedule(newSrs(t0), 'easy', t0).interval).toBe(4);
    let s = newSrs(t0);
    for (let i = 0; i < 20; i++) s = schedule(s, 'hard', t0);
    expect(s.ease).toBe(1.3);
  });
});

describe('review storage', () => {
  const phrase = (p: string) => ({
    phrase: p,
    cueText: `I said ${p}.`,
    explanation: 'x',
    type: 'idiom' as const,
    show: 'Maple Street',
    time: 12,
  });

  it('new phrases are due at once; grading moves them out', async () => {
    const id = await addPhrase(phrase('break a leg'));
    await addPhrase(phrase('in the bag'));
    expect(await reviewStats()).toEqual({ total: 2, due: 2 });
    await gradePhrase(id, 'good');
    expect((await reviewStats()).due).toBe(1);
    expect((await duePhrases()).map((p) => p.phrase)).toEqual(['in the bag']);
  });

  it('lists saved expressions for marking subtitles', async () => {
    await addPhrase(phrase('Break a leg!'));
    await addPhrase(phrase('ok'));
    expect(await savedExpressions()).toEqual(['break a leg']);
  });
});

describe('expression matching', () => {
  it('normalises case, punctuation and apostrophes', () => {
    expect(normalizeExpr('You’ve got this, in the BAG!')).toBe("you've got this in the bag");
  });

  it('marks every occurrence of a saved expression', () => {
    const words = ['Relax.', 'It’s', 'in', 'the', 'bag,', 'totally', 'in', 'the', 'bag!'];
    expect([...markSaved(words, [['in', 'the', 'bag']])]).toEqual([2, 3, 4, 6, 7, 8]);
    expect(markSaved(words, []).size).toBe(0);
  });
});
