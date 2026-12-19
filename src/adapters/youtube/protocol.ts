/**
 * Messages between the YouTube page bridge (MAIN world) and the content script (isolated world),
 * sent with window.postMessage. Page scripts can read and forge them, so they carry only public
 * caption data and the content script validates every field.
 */
export const YT_TAG = 'whatchasay-yt';

export interface YtTrackInfo {
  /** BCP-47-ish code as YouTube gives it ("en", "en-GB"). */
  lang: string;
  /** "asr" for automatic captions. */
  kind?: string;
  name: string;
  vssId?: string;
}

export type YtFromPage =
  | {
      [YT_TAG]: true;
      kind: 'tracks';
      videoId: string;
      title: string;
      author: string;
      /** The start of the video description: context for explanations. */
      description?: string;
      tracks: YtTrackInfo[];
    }
  | { [YT_TAG]: true; kind: 'timedtext'; url: string; body: string };

export type YtToPage =
  | { [YT_TAG]: true; kind: 'enable'; lang: string; asr: boolean }
  /** The content script started: report the tracks again. */
  | { [YT_TAG]: true; kind: 'hello' };

export function isYouTubeHost(hostname: string): boolean {
  return /(^|\.)youtube(-nocookie)?\.com$/.test(hostname);
}

export function isFromPage(data: unknown): data is YtFromPage {
  const d = data as Partial<YtFromPage> | null;
  if (!d || typeof d !== 'object' || d[YT_TAG] !== true) return false;
  if (d.kind === 'timedtext') return typeof d.url === 'string' && typeof d.body === 'string';
  if (d.kind === 'tracks') return typeof d.videoId === 'string' && Array.isArray(d.tracks);
  return false;
}

/** Which caption request a timedtext URL is: video, language and whether it is automatic. */
export function describeTimedtext(url: string): { videoId: string; lang: string; asr: boolean } | null {
  try {
    const u = new URL(url, 'https://www.youtube.com');
    const videoId = u.searchParams.get('v');
    const lang = u.searchParams.get('lang') ?? u.searchParams.get('tlang');
    if (!videoId || !lang) return null;
    return { videoId, lang, asr: u.searchParams.get('kind') === 'asr' };
  } catch {
    return null;
  }
}

/** Manual English first, then automatic English, then any manual track. */
export function pickTrack(tracks: YtTrackInfo[]): YtTrackInfo | null {
  const en = (t: YtTrackInfo) => /^en\b/i.test(t.lang);
  return (
    tracks.find((t) => en(t) && t.kind !== 'asr') ??
    tracks.find((t) => en(t) && t.kind === 'asr') ??
    tracks.find((t) => t.kind !== 'asr') ??
    null
  );
}
