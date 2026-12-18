import type { Mood } from './mascot-shapes';

/** What the mascot feels in each place. Pure, so the choices are tested, not guessed. */

export interface PopupFacts {
  loaded: boolean;
  configured: boolean;
  hasVideo: boolean;
  hasTrack: boolean;
  due: number;
}

export function popupMood(f: PopupFacts): Mood | 'hello' {
  if (!f.loaded) return 'think';
  if (!f.configured) return 'oops';
  if (f.due > 0 && !f.hasVideo) return 'aha';
  if (f.hasVideo && f.hasTrack) return 'happy';
  if (f.hasVideo) return 'curious';
  return 'idle';
}

export type CardStatus = 'loading' | 'streaming' | 'done' | 'error';

export function cardMood(status: CardStatus, saved = false): Mood {
  if (status === 'error') return 'oops';
  if (status === 'loading' || status === 'streaming') return 'think';
  return saved ? 'happy' : 'aha';
}

export function checkMood(state: 'idle' | 'checking' | 'ok' | 'error', ready: boolean): Mood {
  if (state === 'checking') return 'think';
  if (state === 'ok') return 'happy';
  if (state === 'error') return 'oops';
  return ready ? 'idle' : 'curious';
}

export function levelMood(level: 'A2' | 'B1' | 'B2' | 'C1'): Mood {
  return level === 'A2' ? 'curious' : level === 'B1' ? 'idle' : level === 'B2' ? 'happy' : 'aha';
}

export type ReviewPhase = 'question' | 'answer' | 'remembered' | 'forgot' | 'done' | 'empty';

export function reviewMood(p: ReviewPhase): Mood {
  return {
    question: 'curious',
    answer: 'aha',
    remembered: 'happy',
    forgot: 'oops',
    done: 'sleep',
    empty: 'curious',
  }[p] as Mood;
}
