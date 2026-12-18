import { describe, expect, it } from 'vitest';
import { POSES, VIEWBOX } from '../../src/ui/brand/mascot-shapes';
import { dot, hook, lerpPose, line, PARTS, POINTS, spring, toPath } from '../../src/ui/brand/morph';

describe('mascot geometry', () => {
  it('gives every part of every pose the same structure, so any pose morphs into any other', () => {
    for (const [name, pose] of Object.entries(POSES)) {
      for (const part of PARTS) {
        expect(pose[part].pts, `${name}.${part}`).toHaveLength(POINTS * 2);
        expect(pose[part].pts.every(Number.isFinite), `${name}.${part}`).toBe(true);
      }
    }
  });

  it('keeps the logo: the curious right brow is the brand "?" hook', () => {
    const rb = POSES.curious.rb.pts;
    expect(rb[0]).toBeCloseTo(72, 0);
    expect(rb[1]).toBeCloseTo(42, 0);
    // The arc ends where the tail of the original path starts, then the tail ends at (86, 60).
    expect(rb[18]).toBeCloseTo(95.9, 0);
    expect(rb[19]).toBeCloseTo(49.9, 0);
    expect(rb.slice(-2)).toEqual([86, 60]);
  });

  it('rests on a symmetric face', () => {
    const { lb, rb, le, re } = POSES.idle;
    expect(lb.pts[1]).toBe(rb.pts[1]);
    expect(le.pts[1]).toBe(re.pts[1]);
    expect(le.w).toBe(re.w);
  });

  it('interpolates numbers and widths, and draws four cubic segments', () => {
    const a = {
      lb: line([0, 0], [12, 0], 8),
      rb: line([0, 0], [12, 0], 8),
      le: dot([0, 0], 16),
      re: dot([0, 0], 16),
    };
    const b = { ...a, le: dot([10, 10], 8) };
    const mid = lerpPose(a, b, 0.5);
    expect(mid.le.pts.slice(0, 2)).toEqual([5, 5]);
    expect(mid.le.w).toBe(12);
    expect(toPath(a.lb).match(/C/g)).toHaveLength(4);
    expect(toPath(a.lb).startsWith('M0 0C1 0 2 0 3 0')).toBe(true);
  });

  it('springs from 0 to 1 with a little overshoot', () => {
    expect(spring(0)).toBe(0);
    expect(spring(1)).toBe(1);
    expect(Math.max(...[0.3, 0.35, 0.4, 0.45].map(spring))).toBeGreaterThan(1);
  });

  it('builds arcs that stay on their circle', () => {
    const s = hook(
      [0, 0],
      10,
      0,
      270,
      [
        [0, -10],
        [0, -10],
        [0, -10],
      ],
      8,
    );
    for (const i of [0, 6, 12]) expect(Math.hypot(s.pts[i]!, s.pts[i + 1]!)).toBeCloseTo(10, 5);
    expect(VIEWBOX.split(' ')).toHaveLength(4);
  });
});

describe('mascot moods by place', () => {
  it('popup: thinking while loading, upset without an AI, happy when everything is ready', async () => {
    const { popupMood } = await import('../../src/ui/brand/moods');
    const base = { loaded: true, configured: true, hasVideo: false, hasTrack: false, due: 0 };
    expect(popupMood({ ...base, loaded: false })).toBe('think');
    expect(popupMood({ ...base, configured: false })).toBe('oops');
    expect(popupMood(base)).toBe('idle');
    expect(popupMood({ ...base, hasVideo: true })).toBe('curious');
    expect(popupMood({ ...base, hasVideo: true, hasTrack: true })).toBe('happy');
    expect(popupMood({ ...base, due: 3 })).toBe('aha');
  });

  it('card: thinks, gets it, is glad when saved, upset on errors', async () => {
    const { cardMood } = await import('../../src/ui/brand/moods');
    expect(cardMood('loading')).toBe('think');
    expect(cardMood('streaming')).toBe('think');
    expect(cardMood('done')).toBe('aha');
    expect(cardMood('done', true)).toBe('happy');
    expect(cardMood('error')).toBe('oops');
  });
});
