// Prints the mascot's moods as SVG markup (JSON), for brand/preview.png (scripts/e2e-ui.mjs).
import { POSES, VIEWBOX, type Mood } from '../src/ui/brand/mascot-shapes';
import { PARTS, toPath } from '../src/ui/brand/morph';

const color = process.argv[2] ?? '#161214';
const moods: Mood[] = ['idle', 'curious', 'think', 'aha', 'happy', 'oops', 'sleep'];
const svgs = moods.map(
  (m) =>
    `<svg viewBox="${VIEWBOX}" width="70">${PARTS.map(
      (k) =>
        `<path d="${toPath(POSES[m][k])}" stroke-width="${POSES[m][k].w}" fill="none" stroke="${color}" stroke-linecap="round" stroke-linejoin="round"/>`,
    ).join('')}</svg>`,
);
console.log(JSON.stringify(svgs));
