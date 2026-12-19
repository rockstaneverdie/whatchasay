import { YT_TAG, type YtFromPage, type YtToPage, type YtTrackInfo } from './protocol';

/**
 * Runs in YouTube's own page world (it has to: the player object and its network calls live
 * there). It only *observes*: the caption list the player already has and the caption files the
 * player itself downloads. It never builds caption URLs or tokens of its own; to get captions it
 * asks the player to switch them on, exactly as the CC button does.
 */

interface CaptionTrackRaw {
  languageCode?: string;
  kind?: string;
  vssId?: string;
  name?: { simpleText?: string; runs?: { text?: string }[] };
}

interface PlayerResponse {
  videoDetails?: { videoId?: string; title?: string; author?: string; shortDescription?: string };
  captions?: { playerCaptionsTracklistRenderer?: { captionTracks?: CaptionTrackRaw[] } };
}

interface YtPlayer extends HTMLElement {
  getPlayerResponse?: () => PlayerResponse | undefined;
  loadModule?: (name: string) => void;
  setOption?: (module: string, option: string, value: unknown) => void;
}

const TIMEDTEXT = /\/api\/timedtext/;

type Payload = YtFromPage extends infer T ? (T extends unknown ? Omit<T, typeof YT_TAG> : never) : never;

function post(msg: Payload) {
  window.postMessage({ [YT_TAG]: true, ...msg }, location.origin);
}

function player(): YtPlayer | null {
  return document.getElementById('movie_player') as YtPlayer | null;
}

function urlOf(input: RequestInfo | URL): string {
  if (typeof input === 'string') return input;
  if (input instanceof URL) return input.href;
  return input.url;
}

function hookFetch() {
  const orig = window.fetch;
  window.fetch = function (this: unknown, input: RequestInfo | URL, init?: RequestInit) {
    const p = orig.call(this, input, init);
    try {
      const url = urlOf(input);
      if (TIMEDTEXT.test(url)) {
        void p
          .then((r) => (r.ok ? r.clone().text() : null))
          // An empty body is reported too: the content script tells the user instead of waiting.
          .then((body) => body !== null && post({ kind: 'timedtext', url, body }))
          .catch(() => {});
      }
    } catch {
      // Never break the page's own request.
    }
    return p;
  } as typeof fetch;
}

function hookXhr() {
  const open = XMLHttpRequest.prototype.open;
  const urls = new WeakMap<XMLHttpRequest, string>();
  XMLHttpRequest.prototype.open = function (this: XMLHttpRequest, ...args: unknown[]) {
    try {
      const url = String(args[1]);
      if (TIMEDTEXT.test(url)) {
        urls.set(this, url);
        this.addEventListener('load', () => {
          try {
            if (this.status < 200 || this.status >= 300) return;
            const rt = this.responseType;
            // Binary responses are not caption formats we read; never report them as empty.
            if (rt !== '' && rt !== 'text' && rt !== 'json') return;
            const body = rt === 'json' ? JSON.stringify(this.response ?? '') : this.responseText;
            post({ kind: 'timedtext', url: urls.get(this) ?? url, body });
          } catch {
            // Ignore.
          }
        });
      }
    } catch {
      // Ignore.
    }
    return (open as (...a: unknown[]) => void).apply(this, args);
  } as typeof XMLHttpRequest.prototype.open;
}

function trackName(t: CaptionTrackRaw): string {
  return t.name?.simpleText ?? t.name?.runs?.map((r) => r.text ?? '').join('') ?? t.languageCode ?? '';
}

let lastSent = '';

function reportTracks() {
  const pr = player()?.getPlayerResponse?.();
  const videoId = pr?.videoDetails?.videoId;
  if (!videoId) return;
  const raw = pr?.captions?.playerCaptionsTracklistRenderer?.captionTracks ?? [];
  const tracks: YtTrackInfo[] = raw
    .filter((t) => t.languageCode)
    .map((t) => ({
      lang: t.languageCode!,
      ...(t.kind ? { kind: t.kind } : {}),
      name: trackName(t),
      ...(t.vssId ? { vssId: t.vssId } : {}),
    }));
  const key = `${videoId}|${tracks.map((t) => t.vssId ?? t.lang).join(',')}`;
  if (key === lastSent) return;
  lastSent = key;
  post({
    kind: 'tracks',
    videoId,
    title: pr?.videoDetails?.title ?? '',
    author: pr?.videoDetails?.author ?? '',
    description: (pr?.videoDetails?.shortDescription ?? '').slice(0, 600),
    tracks,
  });
}

function onRequest(e: MessageEvent) {
  if (e.source !== window) return;
  const d = e.data as Partial<YtToPage> | null;
  if (!d || d[YT_TAG] !== true || d.kind !== 'enable' || typeof d.lang !== 'string') return;
  const p = player();
  try {
    p?.loadModule?.('captions');
    p?.setOption?.('captions', 'track', { languageCode: d.lang, ...(d.asr ? { kind: 'asr' } : {}) });
  } catch {
    // The player API changed; the content script falls back to the generic sources.
  }
}

export function installYouTubeBridge(): void {
  hookFetch();
  hookXhr();
  window.addEventListener('message', onRequest);
  const again = () => {
    lastSent = '';
    reportTracks();
  };
  document.addEventListener('yt-navigate-finish', again);
  document.addEventListener('yt-player-updated', again);
  // The player appears late and its response changes with every video; cheap to poll.
  setInterval(reportTracks, 1000);
  // The content script asks again when it (re)starts.
  window.addEventListener('message', (e) => {
    const d = e.data as { [YT_TAG]?: boolean; kind?: string } | null;
    if (e.source === window && d?.[YT_TAG] === true && d.kind === 'hello') again();
  });
}
