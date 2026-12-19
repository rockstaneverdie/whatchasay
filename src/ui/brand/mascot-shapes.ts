import { dot, hook, line, quad, type Pose } from './morph';

/**
 * The mascot's poses, in the coordinates of brand/mark-black.svg. The resting face is symmetric:
 * two calm brows, two dot eyes. The right brow curling into "?" over the eye (the logo) is one
 * state among others: the moment of "what did he say?".
 */

export type Mood = 'idle' | 'curious' | 'think' | 'aha' | 'happy' | 'oops' | 'sleep' | 'away';

/** Everything any pose can reach, with room for bobbing. */
export const VIEWBOX = '12 14 104 84';

const BROW = 8;
const EYE = 16;

/** The brand "?" brow, exactly as in the logo. */
const questionBrow = hook(
  [85.9, 40.1],
  14,
  172,
  404,
  [
    [91, 53],
    [86, 55],
    [86, 60],
  ],
  BROW,
);

export const POSES: Record<Mood | 'blink' | 'wink', Pose> = {
  idle: {
    lb: line([28, 48], [52, 48], BROW),
    rb: line([74, 48], [98, 48], BROW),
    le: dot([40, 78], EYE),
    re: dot([86, 78], EYE),
  },
  // The logo: a sceptical left brow and the "?" over the right eye.
  curious: {
    lb: line([28, 46], [52, 50.5], BROW),
    rb: questionBrow,
    le: dot([40, 78], EYE),
    re: dot([86, 78], EYE),
  },
  think: {
    lb: line([28, 45], [52, 47], BROW),
    rb: line([74, 46], [98, 41], BROW),
    le: dot([37, 75], EYE),
    re: dot([83, 75], EYE),
  },
  // "?" straightens into "!": the right eye becomes its dot.
  aha: {
    lb: line([27, 41], [52, 37], BROW),
    rb: line([86, 30], [86, 58], BROW + 1),
    le: dot([40, 78], EYE + 3),
    re: dot([86, 79], EYE + 3),
  },
  happy: {
    lb: quad([28, 46], [40, 39], [52, 44], BROW),
    rb: quad([74, 44], [86, 39], [98, 46], BROW),
    le: quad([31, 83], [40, 68], [49, 83], BROW),
    re: quad([77, 83], [86, 68], [95, 83], BROW),
  },
  oops: {
    lb: line([28, 52], [52, 44], BROW),
    rb: line([74, 44], [98, 52], BROW),
    le: dot([40, 80], EYE - 4),
    re: dot([86, 80], EYE - 4),
  },
  sleep: {
    lb: line([28, 53], [52, 53], BROW),
    rb: line([74, 53], [98, 53], BROW),
    le: quad([32, 78], [40, 85], [48, 78], BROW - 1),
    re: quad([78, 78], [86, 85], [94, 78], BROW - 1),
  },
  // Looking away with eyes shut while a key is typed: "I'm not peeking".
  away: {
    lb: line([34, 43], [56, 39], BROW),
    rb: line([80, 39], [102, 43], BROW),
    le: quad([38, 78], [46, 83], [54, 78], BROW - 1),
    re: quad([84, 78], [92, 83], [100, 78], BROW - 1),
  },
  blink: {
    lb: line([28, 49], [52, 49], BROW),
    rb: line([74, 49], [98, 49], BROW),
    le: line([33, 79], [47, 79], BROW - 1),
    re: line([79, 79], [93, 79], BROW - 1),
  },
  wink: {
    lb: line([28, 47], [52, 47], BROW),
    rb: line([74, 50], [98, 50], BROW),
    le: dot([40, 78], EYE),
    re: quad([78, 80], [86, 74], [94, 80], BROW),
  },
};

/** Moods whose eyes are dots (they blink and look around); arcs and lines do not. */
export const OPEN_EYES: ReadonlySet<Mood> = new Set(['idle', 'curious', 'think', 'aha', 'oops']);
