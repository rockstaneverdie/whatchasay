import type { RawCue, WordTiming } from '../../core/subtitles/types';

interface Json3Seg {
  utf8?: string;
  tOffsetMs?: number;
}

interface Json3Event {
  tStartMs?: number;
  dDurationMs?: number;
  segs?: Json3Seg[];
  aAppend?: number;
}

/**
 * YouTube's `fmt=json3` captions. Manual captions have one segment per event; automatic ones have
 * a segment per word with its own offset, which becomes real word timing for the karaoke fill.
 * Automatic events overlap (two rolling lines), so each one ends where the next begins.
 */
export function parseJson3(body: string): RawCue[] {
  const data = JSON.parse(body) as { events?: Json3Event[] };
  const events = (data.events ?? []).filter(
    (e) => !e.aAppend && e.segs?.some((s) => (s.utf8 ?? '').trim()) && typeof e.tStartMs === 'number',
  );
  const out: RawCue[] = [];
  events.forEach((e, i) => {
    const start = e.tStartMs! / 1000;
    let end = (e.tStartMs! + (e.dDurationMs ?? 2000)) / 1000;
    const next = events[i + 1];
    const segs = e.segs!;
    const timed = segs.length > 1 && segs.some((s) => typeof s.tOffsetMs === 'number');
    if (timed && next && next.tStartMs! / 1000 < end) end = next.tStartMs! / 1000;
    const text = segs
      .map((s) => s.utf8 ?? '')
      .join('')
      .trim();
    if (!text || end <= start) return;
    const cue: RawCue = { start, end, text };
    if (timed) {
      const words: WordTiming[] = [];
      segs.forEach((s, k) => {
        const parts = (s.utf8 ?? '').split(/\s+/).filter(Boolean);
        if (!parts.length) return;
        const ws = start + (s.tOffsetMs ?? 0) / 1000;
        const nextOffset = segs.slice(k + 1).find((x) => typeof x.tOffsetMs === 'number')?.tOffsetMs;
        const we = Math.min(end, nextOffset !== undefined ? start + nextOffset / 1000 : end);
        const step = Math.max(0.01, (we - ws) / parts.length);
        parts.forEach((p, j) => words.push({ text: p, start: ws + j * step, end: ws + (j + 1) * step }));
      });
      cue.words = words;
    }
    out.push(cue);
  });
  return out;
}

/** `fmt=srv3` (XML): `<p t="ms" d="ms">text<s t="offset">word</s></p>`. Content scripts only (DOMParser). */
export function parseSrv3(body: string): RawCue[] {
  const doc = new DOMParser().parseFromString(body, 'text/xml');
  const out: RawCue[] = [];
  for (const p of Array.from(doc.getElementsByTagName('p'))) {
    const t = Number(p.getAttribute('t'));
    const d = Number(p.getAttribute('d'));
    const text = (p.textContent ?? '').trim();
    if (!Number.isFinite(t) || !text) continue;
    out.push({ start: t / 1000, end: (t + (Number.isFinite(d) ? d : 2000)) / 1000, text });
  }
  return out;
}

export function parseTimedtext(body: string): RawCue[] {
  const s = body.trimStart();
  if (s.startsWith('{')) return parseJson3(s);
  if (s.startsWith('<')) return parseSrv3(s);
  return [];
}
