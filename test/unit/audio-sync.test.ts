import { describe, expect, it } from 'vitest';
import { parseSegments } from '../../src/core/ai/transcribe';
import type { Cue } from '../../src/core/subtitles/types';
import { alignOffset } from '../../src/ui/audio-sync';

const cue = (id: number, start: number, text: string): Cue => ({
  id,
  start,
  end: start + 2,
  text,
  lines: [text],
  kind: 'speech',
});

// Invented lines.
const cues = [
  cue(1, 100, 'Did you bring the props for the second act?'),
  cue(2, 104, "Okay, you're on in five. Break a leg!"),
  cue(3, 108, "Thanks. Honestly, I'm a total wreck."),
  cue(4, 112, "Relax. You've got this in the bag."),
];

describe('sync by sound', () => {
  it('finds the typical time difference between heard speech and subtitle lines', () => {
    // Recording began at 103 s; speech actually comes 1.5 s after the subtitles.
    const heard = [
      { start: 2.5, end: 4, text: "okay you're on in five break a leg" },
      { start: 6.5, end: 8, text: "thanks honestly i'm a total wreck" },
      { start: 10.5, end: 12, text: "relax you've got this in the bag" },
    ];
    expect(alignOffset(heard, 103, 1, cues)).toEqual({ offsetMs: 1500, matches: 3 });
  });

  it('accounts for playback speed and ignores noise', () => {
    const heard = [
      { start: 1, end: 2, text: 'uh' },
      { start: 2, end: 3, text: "okay you're on in five break a leg" },
      { start: 4, end: 5, text: 'Thanks. Honestly, I am a total wreck.' },
    ];
    // At 2× speed, 2 s of clip are 4 s of media: speech at 104 and 108 exactly.
    expect(alignOffset(heard, 100, 2, cues)?.offsetMs).toBe(0);
  });

  it('refuses to guess from one weak match or from speech that is not in the subtitles', () => {
    expect(
      alignOffset([{ start: 0, end: 1, text: 'break a leg tonight everyone' }], 100, 1, cues),
    ).toBeNull();
    expect(
      alignOffset([{ start: 0, end: 1, text: 'completely different words here' }], 100, 1, cues),
    ).toBeNull();
  });

  it('reads the transcript out of a model answer', () => {
    expect(parseSegments('```json\n[{"start": 1.2, "end": 2, "text": "Hi there"}]\n```')).toEqual([
      { start: 1.2, end: 2, text: 'Hi there' },
    ]);
    expect(parseSegments('no speech')).toEqual([]);
    expect(parseSegments('[{"start": "x", "text": "a"}, {"start": 3, "text": " b "}]')).toEqual([
      { start: 3, end: 5, text: 'b' },
    ]);
  });
});
