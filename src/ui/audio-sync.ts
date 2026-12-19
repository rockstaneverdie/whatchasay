import type { HeardSegment } from '../core/ai/transcribe';
import { normalizeExpr } from '../core/storage/expr';
import type { Cue } from '../core/subtitles/types';

/**
 * Subtitle sync by sound. A short clip of the audio the user is playing is transcribed (Gemini), the
 * heard phrases are matched to subtitle lines by their words, and the typical time difference becomes
 * the offset. Matching is pure and tested; recording needs a real <video>.
 */

const words = (s: string) =>
  normalizeExpr(s)
    .split(' ')
    .filter((w) => w.length > 1);

function overlap(a: string[], b: string[]): number {
  if (a.length === 0 || b.length === 0) return 0;
  const set = new Set(b);
  const hits = a.filter((w) => set.has(w)).length;
  return hits / Math.max(a.length, b.length);
}

export interface Alignment {
  offsetMs: number;
  matches: number;
}

/**
 * @param clipStart media time (s) when recording began
 * @param rate playback rate during the recording (clip seconds × rate = media seconds)
 */
export function alignOffset(
  heard: HeardSegment[],
  clipStart: number,
  rate: number,
  cues: Cue[],
  windowSec = 120,
): Alignment | null {
  const diffs: number[] = [];
  let strong = false;
  for (const seg of heard) {
    const w = words(seg.text);
    if (w.length < 2) continue;
    const at = clipStart + seg.start * rate;
    let best: { score: number; cue: Cue } | null = null;
    for (const cue of cues) {
      if (cue.kind !== 'speech' || Math.abs(cue.start - at) > windowSec) continue;
      const score = overlap(w, words(cue.text));
      if (score > (best?.score ?? 0)) best = { score, cue };
    }
    if (!best || best.score < 0.5) continue;
    if (best.score >= 0.8) strong = true;
    diffs.push(at - best.cue.start);
  }
  if (diffs.length === 0 || (diffs.length === 1 && !strong)) return null;
  diffs.sort((a, b) => a - b);
  const mid = diffs[Math.floor(diffs.length / 2)]!;
  const median = diffs.length % 2 ? mid : (mid + diffs[diffs.length / 2 - 1]!) / 2;
  return { offsetMs: Math.round(median * 1000), matches: diffs.length };
}

export type RecordError = 'no-audio' | 'protected' | 'unsupported';

export class RecordFailure extends Error {
  constructor(readonly code: RecordError) {
    super(code);
  }
}

type Capturable = HTMLVideoElement & {
  captureStream?: () => MediaStream;
  mozCaptureStream?: () => MediaStream;
};

/** Records `seconds` of the playing video's sound. The video keeps playing and stays audible. */
export async function recordClip(
  video: HTMLVideoElement,
  seconds: number,
): Promise<{ blob: Blob; mime: string; start: number; rate: number }> {
  const v = video as Capturable;
  if (typeof MediaRecorder !== 'function') throw new RecordFailure('unsupported');
  let stream: MediaStream;
  try {
    stream = v.captureStream
      ? v.captureStream()
      : v.mozCaptureStream
        ? v.mozCaptureStream()
        : (() => {
            throw new RecordFailure('unsupported');
          })();
  } catch (e) {
    // Cross-origin media without CORS, or DRM: the page itself cannot read that sound either.
    throw e instanceof RecordFailure ? e : new RecordFailure('protected');
  }
  // Firefox's capture takes the sound away from the speakers; play it back through an AudioContext.
  let ctx: AudioContext | null = null;
  if (!v.captureStream && v.mozCaptureStream) {
    ctx = new AudioContext();
    ctx.createMediaStreamSource(stream).connect(ctx.destination);
  }
  if (video.paused) await video.play().catch(() => {});
  const tracks = stream.getAudioTracks();
  if (tracks.length === 0) {
    void ctx?.close();
    throw new RecordFailure('no-audio');
  }
  const mime = ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/webm'].find((m) =>
    MediaRecorder.isTypeSupported(m),
  );
  if (!mime) throw new RecordFailure('unsupported');
  const recorder = new MediaRecorder(new MediaStream(tracks), { mimeType: mime, audioBitsPerSecond: 32_000 });
  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const start = video.currentTime;
  const rate = video.playbackRate || 1;
  const done = new Promise<void>((resolve) => (recorder.onstop = () => resolve()));
  recorder.start();
  await new Promise((r) => setTimeout(r, seconds * 1000));
  recorder.stop();
  await done;
  void ctx?.close();
  return { blob: new Blob(chunks, { type: mime }), mime, start, rate };
}

export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).replace(/^data:[^,]*,/, ''));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}
