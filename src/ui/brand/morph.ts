/**
 * Mascot geometry. Every part of the face (two brows, two eyes) is one stroke made of exactly
 * four cubic Bézier segments: 13 points, 26 numbers. Because all poses share that structure, any
 * pose morphs into any other by interpolating numbers (a calm brow curls into "?", "?" straightens
 * into "!", a dot eye opens into a "^" arc). Pure functions, no DOM.
 */

export type Pt = readonly [number, number];

export interface Stroke {
  /** 13 points: start, then (control, control, end) × 4. */
  pts: number[];
  /** Stroke width; a zero-length stroke with a round cap is a dot of this diameter. */
  w: number;
}

export interface Pose {
  lb: Stroke;
  rb: Stroke;
  le: Stroke;
  re: Stroke;
}

export const PARTS = ['lb', 'rb', 'le', 're'] as const;
export const POINTS = 13;

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

function flat(points: Pt[]): number[] {
  return points.flatMap(([x, y]) => [x, y]);
}

/** A straight line as four collinear cubic segments. */
export function line(a: Pt, b: Pt, w: number): Stroke {
  const pts: Pt[] = [];
  for (let i = 0; i < POINTS; i++) {
    const t = i / (POINTS - 1);
    pts.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t)]);
  }
  return { pts: flat(pts), w };
}

/** A dot: every point in one place, drawn by the round cap. */
export function dot(p: Pt, d: number): Stroke {
  return { pts: flat(Array.from({ length: POINTS }, () => p)), w: d };
}

/** A quadratic curve split into four pieces, each raised to a cubic. */
export function quad(p0: Pt, c: Pt, p2: Pt, w: number): Stroke {
  const at = (t: number): Pt => [
    (1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * c[0] + t * t * p2[0],
    (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * c[1] + t * t * p2[1],
  ];
  // Derivative of the quadratic, for the control points of each piece.
  const d = (t: number): Pt => [
    2 * (1 - t) * (c[0] - p0[0]) + 2 * t * (p2[0] - c[0]),
    2 * (1 - t) * (c[1] - p0[1]) + 2 * t * (p2[1] - c[1]),
  ];
  const pts: Pt[] = [at(0)];
  for (let i = 0; i < 4; i++) {
    const t0 = i / 4;
    const t1 = (i + 1) / 4;
    const h = (t1 - t0) / 3;
    const a = at(t0);
    const b = at(t1);
    const da = d(t0);
    const db = d(t1);
    pts.push([a[0] + da[0] * h, a[1] + da[1] * h], [b[0] - db[0] * h, b[1] - db[1] * h], b);
  }
  return { pts: flat(pts), w };
}

/**
 * The brand's question-mark brow: an arc of radius `r` around `c` from angle `a0` sweeping
 * clockwise to `a1` (degrees, screen coordinates), in three cubic pieces, then a tail curve.
 */
export function hook(c: Pt, r: number, a0: number, a1: number, tail: [Pt, Pt, Pt], w: number): Stroke {
  const rad = (deg: number) => (deg * Math.PI) / 180;
  const step = (a1 - a0) / 3;
  const k = (4 / 3) * Math.tan(rad(step) / 4) * r;
  const on = (a: number): Pt => [c[0] + r * Math.cos(rad(a)), c[1] + r * Math.sin(rad(a))];
  const pts: Pt[] = [on(a0)];
  for (let i = 0; i < 3; i++) {
    const s = a0 + i * step;
    const e = s + step;
    const p0 = on(s);
    const p3 = on(e);
    pts.push(
      [p0[0] - k * Math.sin(rad(s)), p0[1] + k * Math.cos(rad(s))],
      [p3[0] + k * Math.sin(rad(e)), p3[1] - k * Math.cos(rad(e))],
      p3,
    );
  }
  pts.push(...tail);
  return { pts: flat(pts), w };
}

export function lerpStroke(a: Stroke, b: Stroke, t: number): Stroke {
  return { pts: a.pts.map((v, i) => lerp(v, b.pts[i]!, t)), w: Math.max(0.5, lerp(a.w, b.w, t)) };
}

export function lerpPose(a: Pose, b: Pose, t: number): Pose {
  return {
    lb: lerpStroke(a.lb, b.lb, t),
    rb: lerpStroke(a.rb, b.rb, t),
    le: lerpStroke(a.le, b.le, t),
    re: lerpStroke(a.re, b.re, t),
  };
}

/** Moves a stroke (eyes looking around, a bob). */
export function shift(s: Stroke, dx: number, dy: number): Stroke {
  return { pts: s.pts.map((v, i) => v + (i % 2 ? dy : dx)), w: s.w };
}

const n = (v: number) => (Math.round(v * 100) / 100).toString();

export function toPath(s: Stroke): string {
  const p = s.pts;
  let d = `M${n(p[0]!)} ${n(p[1]!)}`;
  for (let i = 2; i < p.length; i += 6) {
    d += `C${n(p[i]!)} ${n(p[i + 1]!)} ${n(p[i + 2]!)} ${n(p[i + 3]!)} ${n(p[i + 4]!)} ${n(p[i + 5]!)}`;
  }
  return d;
}

/** A soft spring: overshoots a little and settles. 0 → 0, 1 → 1. */
export function spring(t: number): number {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  return 1 - Math.exp(-6 * t) * Math.cos(9 * t);
}

export function easeInOut(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
}
