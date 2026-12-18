/** Lower-case words, apostrophes unified: how saved expressions are matched in subtitles. Pure. */
export function normalizeExpr(s: string): string {
  return s
    .toLowerCase()
    .replace(/[’`]/g, "'")
    .replace(/[^\p{L}\p{N}' ]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Word indices of `words` covered by any of the saved expressions (each a list of normalised words).
 * Linear in words × expressions; called only for the few lines around the active one.
 */
export function markSaved(words: string[], exprs: string[][]): Set<number> {
  const out = new Set<number>();
  if (!exprs.length) return out;
  const norm = words.map((w) => normalizeExpr(w));
  for (const e of exprs) {
    if (!e.length) continue;
    for (let i = 0; i + e.length <= norm.length; i++) {
      let ok = true;
      for (let j = 0; j < e.length; j++) {
        if (norm[i + j] !== e[j]) {
          ok = false;
          break;
        }
      }
      if (ok) for (let j = 0; j < e.length; j++) out.add(i + j);
    }
  }
  return out;
}
