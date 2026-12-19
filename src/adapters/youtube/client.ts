import { buildTrack } from '../../core/subtitles/track';
import type { SubtextApp } from '../../ui/app';
import { log, safe } from '../../utils/log';
import { parseTimedtext } from './parse';
import {
  describeTimedtext,
  isFromPage,
  pickTrack,
  YT_TAG,
  type YtToPage,
  type YtTrackInfo,
} from './protocol';

interface VideoMeta {
  videoId: string;
  title: string;
  author: string;
  description: string;
  tracks: YtTrackInfo[];
}

const HIDE_ATTR = 'data-whatchasay-cc';

/**
 * The one site-specific piece (owner's decision, docs/decisions.md D-020): on YouTube the captions
 * of the video load by themselves. Everything else stays generic; if YouTube changes and this stops
 * working, the user still has page tracks, OpenSubtitles and files.
 */
export class YouTubeAdapter {
  private meta: VideoMeta | null = null;
  /** Caption files the player fetched, by `videoId|lang|asr`. */
  private readonly bodies = new Map<string, string>();
  private wanted: { videoId: string; lang: string; asr: boolean } | null = null;
  private loadedFor = '';
  private timer: ReturnType<typeof setInterval>;

  constructor(private readonly app: SubtextApp) {
    window.addEventListener('message', this.onMessage);
    this.injectHideStyle();
    this.timer = setInterval(() => safe(() => this.tick()), 800);
    this.send({ [YT_TAG]: true, kind: 'hello' });
  }

  destroy() {
    clearInterval(this.timer);
    window.removeEventListener('message', this.onMessage);
    document.documentElement.removeAttribute(HIDE_ATTR);
  }

  private send(msg: YtToPage) {
    window.postMessage(msg, location.origin);
  }

  private onMessage = (e: MessageEvent) => {
    if (e.source !== window || !isFromPage(e.data)) return;
    const d = e.data;
    if (d.kind === 'tracks') {
      this.meta = {
        videoId: d.videoId,
        title: d.title,
        author: d.author,
        description: typeof d.description === 'string' ? d.description : '',
        tracks: d.tracks,
      };
      safe(() => this.tick());
      return;
    }
    const info = describeTimedtext(d.url);
    if (!info) return;
    this.bodies.set(`${info.videoId}|${info.lang}|${info.asr}`, d.body);
    safe(() => this.tick());
  };

  private get enabled(): boolean {
    return this.app.state.settings.sources.youtubeAuto;
  }

  /** Decides, from current state, whether to ask for captions or to load ones already fetched. */
  private tick() {
    this.syncHide();
    const meta = this.meta;
    if (!this.enabled || !meta || !this.app.currentVideo) return;
    if (this.loadedFor === meta.videoId) return;
    const current = this.app.state.track;
    // A track the user chose themselves (file, OpenSubtitles, page track) is never replaced.
    if (current && current.source !== 'youtube') return;
    const pick = pickTrack(meta.tracks);
    if (!pick) return;
    const asr = pick.kind === 'asr';
    const key = `${meta.videoId}|${pick.lang}|${asr}`;
    const body = this.bodies.get(key);
    if (body === '') {
      // YouTube answered with nothing (it does so for some sessions); say so once and step aside.
      this.loadedFor = meta.videoId;
      this.app.toast(this.app.state.t('toast.youtubeEmpty'), undefined, 6000);
      return;
    }
    if (body) {
      this.loadedFor = meta.videoId;
      void this.load(meta, pick, body).catch((err) => {
        this.loadedFor = '';
        log.warn('YouTube captions failed', err);
      });
      return;
    }
    const w = this.wanted;
    if (!w || w.videoId !== meta.videoId || w.lang !== pick.lang || w.asr !== asr) {
      this.wanted = { videoId: meta.videoId, lang: pick.lang, asr };
      this.send({ [YT_TAG]: true, kind: 'enable', lang: pick.lang, asr });
    }
  }

  private async load(meta: VideoMeta, pick: YtTrackInfo, body: string) {
    const raw = parseTimedtext(body);
    if (raw.length === 0) throw new Error('no cues');
    const label = pick.kind === 'asr' ? `YouTube · ${pick.name}` : `YouTube · ${pick.name || pick.lang}`;
    const track = await buildTrack(raw, { label, source: 'youtube', lang: pick.lang });
    if (this.meta?.videoId !== meta.videoId) return;
    // A YouTube video has no season or episode; its channel and description are the context.
    const synopsis = [
      meta.author && `YouTube video by ${meta.author}.`,
      meta.description.replace(/\s+/g, ' ').trim(),
    ]
      .filter(Boolean)
      .join(' ')
      .slice(0, 600);
    await this.app.loadTrack(track, { title: meta.title || undefined, ...(synopsis ? { synopsis } : {}) });
    this.syncHide();
    this.app.toast(this.app.state.t('toast.youtube', { n: track.cues.length }), undefined, 3500);
  }

  /** YouTube's own captions would repeat ours under the panel, so they hide while ours show. */
  private syncHide() {
    const ours = this.app.state.track !== null && this.app.state.panelVisible;
    if (ours) document.documentElement.setAttribute(HIDE_ATTR, 'hide');
    else document.documentElement.removeAttribute(HIDE_ATTR);
  }

  private injectHideStyle() {
    const style = document.createElement('style');
    style.textContent = `html[${HIDE_ATTR}='hide'] .ytp-caption-window-container { display: none !important; }`;
    (document.head ?? document.documentElement).append(style);
  }
}
