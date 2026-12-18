import { log } from '../utils/log';

/**
 * The overlay lives in a shadow root, which cannot declare @font-face, so the bundled Nunito is
 * registered on the page's document under a name no site uses. Loaded once per document; if a site
 * forbids it the overlay falls back to system fonts.
 */
const FAMILY = 'WhatchaSay Nunito';
const SUBSETS: [file: string, range: string][] = [
  ['/fonts/nunito-latin.woff2', 'U+0000-00FF, U+0131, U+0152-0153, U+2000-206F, U+20AC, U+2122, U+2212'],
  ['/fonts/nunito-cyrillic.woff2', 'U+0301, U+0400-045F, U+0490-0491, U+04B0-04B1, U+2116'],
];

let done = false;

export function ensureOverlayFont(doc: Document = document): void {
  if (done || typeof FontFace !== 'function' || !doc.fonts) return;
  done = true;
  for (const [file, unicodeRange] of SUBSETS) {
    try {
      const url = browser.runtime.getURL(file as '/fonts/nunito-latin.woff2');
      const face = new FontFace(FAMILY, `url(${url}) format('woff2')`, {
        weight: '200 1000',
        unicodeRange,
        display: 'swap',
      });
      doc.fonts.add(face);
      void face.load().catch((e: unknown) => log.warn('overlay font not loaded', e));
    } catch (e) {
      log.warn('overlay font unavailable', e);
    }
  }
}
