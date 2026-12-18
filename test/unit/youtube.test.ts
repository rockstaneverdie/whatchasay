import { describe, expect, it } from 'vitest';
import { parseJson3, parseTimedtext } from '../../src/adapters/youtube/parse';
import {
  describeTimedtext,
  isFromPage,
  isYouTubeHost,
  pickTrack,
  YT_TAG,
} from '../../src/adapters/youtube/protocol';
import { normalizeCues } from '../../src/core/subtitles/normalize';

// Invented caption data in YouTube's json3 shape.
const manual = JSON.stringify({
  events: [
    { tStartMs: 1000, dDurationMs: 2000, segs: [{ utf8: 'Hey, you made it!' }] },
    { tStartMs: 3500, dDurationMs: 1500, segs: [{ utf8: 'Barely.\nTraffic was a nightmare.' }] },
    { tStartMs: 6000, dDurationMs: 0, aAppend: 1, segs: [{ utf8: '\n' }] },
  ],
});

const auto = JSON.stringify({
  events: [
    { tStartMs: 0, dDurationMs: 40000, wWinId: 1 },
    {
      tStartMs: 1200,
      dDurationMs: 4000,
      segs: [{ utf8: 'so' }, { utf8: ' we', tOffsetMs: 300 }, { utf8: ' bailed', tOffsetMs: 600 }],
    },
    { tStartMs: 2600, dDurationMs: 30, aAppend: 1, segs: [{ utf8: '\n' }] },
    { tStartMs: 2700, dDurationMs: 3000, segs: [{ utf8: 'on' }, { utf8: ' it', tOffsetMs: 200 }] },
  ],
});

describe('YouTube json3', () => {
  it('reads manual captions with line breaks', () => {
    const cues = normalizeCues(parseJson3(manual));
    expect(cues).toHaveLength(2);
    expect(cues[0]).toMatchObject({ start: 1, end: 3, text: 'Hey, you made it!' });
    expect(cues[1]!.text).toBe('Barely. Traffic was a nightmare.');
    expect(cues[0]!.words).toBeUndefined();
  });

  it('keeps real word timings of automatic captions and stops overlap', () => {
    const raw = parseJson3(auto);
    expect(raw).toHaveLength(2);
    expect(raw[0]!.end).toBe(2.7);
    const cues = normalizeCues(raw);
    expect(cues[0]!.words?.map((w) => w.text)).toEqual(['so', 'we', 'bailed']);
    expect(cues[0]!.words!.map((w) => w.start)).toEqual([1.2, expect.closeTo(1.5), expect.closeTo(1.8)]);
    expect(cues[0]!.words!.at(-1)!.end).toBeCloseTo(2.7);
  });

  it('accepts srv3 XML too and ignores other bodies', () => {
    expect(parseTimedtext('<timedtext><body><p t="500" d="1000">Hello there</p></body></timedtext>')).toEqual(
      [{ start: 0.5, end: 1.5, text: 'Hello there' }],
    );
    expect(parseTimedtext('not captions')).toEqual([]);
  });
});

describe('YouTube protocol', () => {
  it('recognises YouTube hosts only', () => {
    expect(isYouTubeHost('www.youtube.com')).toBe(true);
    expect(isYouTubeHost('www.youtube-nocookie.com')).toBe(true);
    expect(isYouTubeHost('youtube.com.evil.example')).toBe(false);
  });

  it('describes caption requests', () => {
    expect(
      describeTimedtext('https://www.youtube.com/api/timedtext?v=abc&lang=en&kind=asr&fmt=json3'),
    ).toEqual({
      videoId: 'abc',
      lang: 'en',
      asr: true,
    });
    expect(describeTimedtext('/api/timedtext?lang=en')).toBeNull();
  });

  it('prefers manual English, then automatic English, then any manual track', () => {
    const asrEn = { lang: 'en', kind: 'asr', name: 'English (auto)' };
    const de = { lang: 'de', name: 'Deutsch' };
    const enGb = { lang: 'en-GB', name: 'English (UK)' };
    expect(pickTrack([asrEn, de, enGb])).toBe(enGb);
    expect(pickTrack([asrEn, de])).toBe(asrEn);
    expect(pickTrack([de])).toBe(de);
    expect(pickTrack([{ lang: 'fr', kind: 'asr', name: 'x' }])).toBeNull();
  });

  it('validates page messages', () => {
    expect(isFromPage({ [YT_TAG]: true, kind: 'timedtext', url: 'u', body: 'b' })).toBe(true);
    expect(isFromPage({ [YT_TAG]: true, kind: 'timedtext', url: 1 })).toBe(false);
    expect(isFromPage({ kind: 'tracks' })).toBe(false);
  });
});
