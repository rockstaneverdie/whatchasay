import { mount, unmount } from 'svelte';
import { alignOffset, blobToBase64, recordClip, RecordFailure } from './audio-sync';
import { CueIndex, subtitleTime } from '../core/player/clock';
import { describeVideo, hasClosedPlayer } from '../core/player/find-video';
import { isEditableTarget } from '../core/player/hotkeys';
import {
  durationSuggestsNewMedia,
  routeKey,
  type KeyAction,
  type KeyContext,
  type PlayerState,
  type RoutedKey,
} from '../core/player/key-router';
import { SiteCaptionHider } from '../core/player/site-captions';
import { VideoWatcher } from '../core/player/video-watcher';
import { sendBg, type RemotePlayer, type TabRequest, type TabStatus } from '../core/messaging/types';
import { loadSettings, onSettingsChanged, saveSettings } from '../core/storage/settings';
import type { SubtitleEncoding } from '../core/subtitles/decode';
import { guessMediaInfo } from '../core/subtitles/media-info';
import { buildTrack, trackFromFile } from '../core/subtitles/track';
import { listPageTracks, readPageTrack } from '../core/player/page-tracks';
import {
  englishSibling,
  dirOf,
  listPageFiles,
  readPageFile,
  watchPageFiles,
  type PageFile,
} from '../core/player/page-files';
import type { MediaInfo, Track } from '../core/subtitles/types';
import { sha256Hex } from '../utils/hash';
import { log, safe } from '../utils/log';
import { pageInfo, pageTitle, pageUrl, sceneTimeFromUrl, type PageInfo } from '../utils/page';
import type { OverlayActions } from './actions';
import { OverlayHost } from './host';
import Overlay from './Overlay.svelte';
import { OverlayState, type ExplainTarget, type PageTrackChoice } from './state.svelte';

const SUBTITLE_FILE = /\.(srt|vtt)$/i;
const LAUNCHER_HIDE_MS = 2500;
const TOAST_MS = 4000;

function swallow(e: Event) {
  e.preventDefault();
  e.stopImmediatePropagation();
}

function sameIndices(a: readonly number[], b: readonly number[]): boolean {
  return a.length === b.length && a.every((v, i) => v === b[i]);
}

function hasFiles(e: DragEvent): boolean {
  return Array.from(e.dataTransfer?.types ?? []).includes('Files');
}

export interface AppContext {
  onInvalidated(cb: () => void): void;
}

/** Content-script controller: one per frame, owns the chosen <video> and the overlay. */
export class SubtextApp {
  readonly state = new OverlayState();
  private watcher: VideoWatcher | null = null;
  private video: HTMLVideoElement | null = null;
  private pinned: HTMLVideoElement | null = null;
  private host: OverlayHost | null = null;
  private component: Record<string, unknown> | null = null;
  private index: CueIndex | null = null;
  private raf = 0;
  private mediaKey = '';
  private lastSrc = '';
  /** A saved phrase's "back to the scene" link is honoured once per document. */
  private sceneDone = false;
  private file: { name: string; bytes: Uint8Array } | null = null;
  private videoCleanup: (() => void)[] = [];
  private globalCleanup: (() => void)[] = [];
  private toastTimer: ReturnType<typeof setTimeout> | undefined;
  private launcherTimer: ReturnType<typeof setTimeout> | undefined;
  private dragTimer: ReturnType<typeof setTimeout> | undefined;
  private offsetSaveTimer: ReturnType<typeof setTimeout> | undefined;
  private swallowSpaceUp = false;
  private toastSeq = 0;
  /** FR-V5: the frame of this tab that owns the video, when it is not this one. */
  private remote: RemotePlayer | null = null;
  private published = '';
  private publishTimer: ReturnType<typeof setTimeout> | undefined;
  private prevDuration = NaN;
  private prevDurationAt = 0;
  private lastPath = pageUrl().pathname;
  private videoFullscreenSeen = false;
  /** Set by the explain client (M2). */
  explainHandler: ((target: ExplainTarget) => void) | null = null;
  cardActions: Partial<OverlayActions> = {};
  /** Set by the sources client (M4). */
  sourceActions: Partial<OverlayActions> = {};

  constructor(private readonly ctx: AppContext) {}

  async start(): Promise<void> {
    // FR-V8: keyboard first and synchronously — this runs at document_start, before the page's
    // scripts, so our capture listeners on window precede the player's.
    this.listen(window, 'keydown', this.onKeyDown, true);
    this.listen(window, 'keyup', this.onKeyUp, true);
    this.listen(window, 'keypress', this.onKeyUp, true);
    // FR-V5: before anything awaits, so the background drops this frame's (or, for the top frame,
    // the whole tab's) state from the previous document before any frame of this one reports.
    // The answer says where the video is, for forwarding hotkeys from a frame without one.
    void sendBg({ type: 'frames/get' })
      .then((r) => {
        if (!this.video) this.remote = r;
      })
      .catch(() => {});

    try {
      this.state.settings = await loadSettings();
    } catch (e) {
      log.warn('settings unavailable, using defaults', e);
    }
    this.globalCleanup.push(
      onSettingsChanged((s) => {
        this.state.settings = s;
        this.syncSiteCaptions();
      }),
    );

    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    const dark = matchMedia('(prefers-color-scheme: dark)');
    const syncMedia = () => {
      this.state.reducedMotion = motion.matches;
      this.state.systemDark = dark.matches;
    };
    syncMedia();
    this.listen(motion, 'change', syncMedia);
    this.listen(dark, 'change', syncMedia);

    this.listen(window, 'dragenter', this.onDragOver, true);
    this.listen(window, 'dragover', this.onDragOver, true);
    this.listen(window, 'drop', this.onDrop, true);
    this.listen(document, 'mousemove', this.onMouseMove, { capture: true, passive: true });
    this.listen(document, 'fullscreenchange', this.onFullscreenChange);
    this.listen(window, 'resize', this.reposition);

    const onMessage = (msg: unknown) => this.onTabMessage(msg as TabRequest);
    browser.runtime.onMessage.addListener(onMessage);
    this.globalCleanup.push(() => browser.runtime.onMessage.removeListener(onMessage));

    this.watcher = new VideoWatcher(document, (ranked) => safe(() => this.onVideos(ranked)));
    this.ctx.onInvalidated(() => this.destroy());

    // FR-V9: SPA navigation that keeps the same <video> shows up as a new path.
    const pathPoll = setInterval(() => safe(this.checkPath), 1000);
    this.globalCleanup.push(() => clearInterval(pathPoll));
    this.listen(window, 'pagehide', () => {
      if (!this.video) return;
      void sendBg({
        type: 'frames/state',
        state: { hasVideo: false, hasTrack: false, cardOpen: false },
      }).catch(() => {});
    });
  }

  private checkPath = () => {
    const path = pageUrl().pathname;
    if (path === this.lastPath) return;
    this.lastPath = path;
    if (this.video) setTimeout(() => void this.restoreForPage(), 300);
  };

  /** FR-V5: tells the background (and through it the other frames) what this frame's player is doing. */
  publishState() {
    clearTimeout(this.publishTimer);
    this.publishTimer = setTimeout(() => {
      const state: PlayerState = {
        hasVideo: !!this.video,
        hasTrack: !!this.state.track,
        cardOpen: !!this.state.card,
      };
      const key = JSON.stringify(state);
      if (key === this.published) return;
      this.published = key;
      void sendBg({ type: 'frames/state', state }).catch(() => {});
    }, 30);
  }

  private onFullscreenChange = () => {
    this.reposition();
    if (!this.host) return;
    // FR-V10: fullscreen on the bare <video> cannot show anything else; offer ours afterwards.
    if (this.host.videoItselfFullscreen) {
      this.videoFullscreenSeen = true;
    } else if (!document.fullscreenElement && this.videoFullscreenSeen) {
      this.videoFullscreenSeen = false;
      if (this.state.track) {
        this.toast(this.state.t('toast.videoFullscreen'), {
          label: this.state.t('menu.fullscreen'),
          run: () => this.actions.toggleFullscreen(),
        });
      }
    }
    setTimeout(() => safe(() => this.host?.ensureOnTop() && this.reposition()), 200);
  };

  private listen(
    target: EventTarget,
    type: string,
    fn: (e: never) => void,
    opts?: boolean | AddEventListenerOptions,
  ) {
    const wrapped = (e: Event) => safe(() => (fn as (e: Event) => void)(e));
    target.addEventListener(type, wrapped, opts);
    this.globalCleanup.push(() => target.removeEventListener(type, wrapped, opts));
  }

  // ---------------------------------------------------------------- videos

  private onVideos(ranked: HTMLVideoElement[]) {
    const cur = this.video;
    const keep =
      cur?.isConnected &&
      (cur === this.pinned ||
        (ranked.includes(cur) && (!cur.paused || !ranked[0] || ranked[0].paused || ranked[0] === cur)));
    if (!keep) {
      if (this.pinned && !this.pinned.isConnected) this.pinned = null;
      const next = this.pinned ?? ranked[0] ?? null;
      if (next !== cur) this.attach(next);
    }
    this.refreshVideoChoices();
  }

  private refreshVideoChoices() {
    const vids = this.watcher?.videos ?? [];
    this.state.videos = vids.map((v, index) => {
      const d = describeVideo(v);
      return { index, width: d.width, height: d.height, current: v === this.video };
    });
  }

  private attach(video: HTMLVideoElement | null) {
    this.detachVideo();
    this.video = video;
    if (!video) return;

    const host = new OverlayHost(video, (f) => this.actions.loadFile(f));
    this.host = host;
    host.attach();
    this.component = mount(Overlay, {
      target: host.root,
      props: {
        ui: this.state,
        actions: this.actions,
        getSelection: () => this.host?.getSelectionIn() ?? null,
        root: host.root,
      },
    });

    const on = (type: string, fn: () => void) => {
      const wrapped = () => safe(fn);
      video.addEventListener(type, wrapped);
      this.videoCleanup.push(() => video.removeEventListener(type, wrapped));
    };
    on('play', () => {
      this.state.playing = true;
      this.startLoop();
    });
    on('playing', () => this.startLoop());
    on('pause', () => {
      this.state.playing = false;
      this.updateClock();
    });
    on('ended', () => (this.state.playing = false));
    for (const t of ['seeking', 'seeked', 'timeupdate', 'ratechange', 'loadedmetadata'])
      on(t, this.updateClock);
    on('loadstart', () => this.onSourceChange());
    this.seekToLinkedScene(video);
    this.prevDuration = video.duration;
    this.prevDurationAt = Date.now();
    on('durationchange', () => {
      const now = Date.now();
      if (
        durationSuggestsNewMedia(
          this.prevDuration,
          video.duration,
          video.currentTime,
          now - this.prevDurationAt,
        )
      ) {
        setTimeout(() => void this.restoreForPage(true), 300);
      }
      this.prevDuration = video.duration;
      this.prevDurationAt = now;
    });
    on('loadedmetadata', this.refreshPageTracks);
    const tt = video.textTracks;
    const onTracks = () => safe(this.refreshPageTracks);
    tt.addEventListener('addtrack', onTracks);
    tt.addEventListener('removetrack', onTracks);
    this.videoCleanup.push(() => {
      tt.removeEventListener('addtrack', onTracks);
      tt.removeEventListener('removetrack', onTracks);
    });
    this.videoCleanup.push(watchPageFiles(() => safe(this.refreshPageTracks)));
    const hider = new SiteCaptionHider(video, (el) => !!this.host?.owns(el));
    hider.start();
    this.captionHider = hider;
    this.videoCleanup.push(() => {
      hider.stop();
      if (this.captionHider === hider) this.captionHider = null;
    });
    this.syncSiteCaptions();
    this.refreshPageTracks();

    const ro = new ResizeObserver(() => safe(this.reposition));
    ro.observe(video);
    if (video.parentElement) ro.observe(video.parentElement);
    this.videoCleanup.push(() => ro.disconnect());
    let ticks = 0;
    const interval = setInterval(
      () =>
        safe(() => {
          this.reposition();
          // FR-V7: players add their layers late; re-check every other second.
          if (++ticks % 2 === 0 && this.host?.ensureOnTop()) this.reposition();
        }),
      1000,
    );
    this.videoCleanup.push(() => clearInterval(interval));
    const lift = setTimeout(() => safe(() => this.host?.ensureOnTop() && this.reposition()), 150);
    this.videoCleanup.push(() => clearTimeout(lift));

    const src = video.currentSrc || video.src;
    if (this.lastSrc && src !== this.lastSrc) {
      // Back from another video (a preroll ad the player showed in its own element) to a new
      // stream: files downloaded before belong to what played earlier.
      this.sourceSince = performance.now();
      this.autoTried.clear();
    }
    this.lastSrc = src;
    this.state.playing = !video.paused;
    this.reposition();
    if (this.state.playing) this.startLoop();
    // Titles of SPA pages often settle a moment after the player swaps.
    const t = setTimeout(() => void this.restoreForPage(), 300);
    this.videoCleanup.push(() => clearTimeout(t));
    this.remote = null;
    this.publishState();
  }

  private syncSiteCaptionsOff() {
    for (const tr of this.hiddenTracks.splice(0)) if (tr.mode === 'hidden') tr.mode = 'showing';
    this.captionHider?.setActive(false);
  }

  /** Captions the player draws as page text (no text track); see core/player/site-captions.ts. */
  private captionHider: SiteCaptionHider | null = null;

  /** Page caption tracks we switched to hidden; given back when ours stop showing. */
  private hiddenTracks: TextTrack[] = [];

  /**
   * Ordinary subtitles and ours in the same spot would read twice, so while our track shows, the
   * page's showing caption tracks are set to hidden (cues stay readable) and restored afterwards.
   * Players that draw captions themselves (YouTube) are handled by their adapter.
   */
  private syncSiteCaptions() {
    const v = this.video;
    const want = !!(
      v &&
      this.state.track &&
      this.state.panelVisible &&
      this.state.settings.panel.hideSiteCaptions
    );
    if (!want || !v) {
      this.syncSiteCaptionsOff();
      return;
    }
    for (const tr of Array.from(v.textTracks)) {
      if (tr.mode !== 'showing' || (tr.kind !== 'subtitles' && tr.kind !== 'captions')) continue;
      tr.mode = 'hidden';
      this.hiddenTracks.push(tr);
    }
    this.captionHider?.setActive(true);
  }

  private detachVideo() {
    this.syncSiteCaptionsOff();
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    for (const fn of this.videoCleanup.splice(0)) safe(fn);
    if (this.component) void unmount(this.component);
    this.component = null;
    this.host?.destroy();
    this.host = null;
    const had = this.video !== null;
    this.video = null;
    if (had) this.publishState();
  }

  /** FR-V2: a new source in the same element means a new episode. */
  private onSourceChange() {
    const v = this.video;
    if (!v) return;
    const src = v.currentSrc || v.src;
    if (!src || src === this.lastSrc) return;
    const hadSource = this.lastSrc !== '';
    this.lastSrc = src;
    if (!hadSource) return;
    // Files the player downloads from now on belong to the new video (another episode or voice-over).
    this.sourceSince = performance.now();
    // Nothing is switched on by itself until the restore below has cleared the previous video's
    // track: the player often fetches the new subtitle file within those 300 ms, and the restore
    // would wipe what was just switched on (hdrezka, changing the voice-over).
    this.restoreSettled = false;
    this.autoTried.clear();
    setTimeout(() => void this.restoreForPage(true), 300);
  }

  /** `performance.now()` when the current source started; 0 for the first one. */
  private sourceSince = 0;
  /** When each page file was last downloaded (siblings take the time of the file they were found from). */
  private fileSeenAt = new Map<string, number>();

  /** Folder of the subtitle file the page downloaded last: where the current video's files live. */
  private newestFileDir = '';

  /** A page file the player loaded for the current video, not for an earlier one. */
  private isCurrentFile(url: string): boolean {
    if (dirOf(url) === this.newestFileDir) return true;
    // The player may fetch the subtitles a moment before it hands the new stream to the video.
    return (this.fileSeenAt.get(url) ?? 0) >= this.sourceSince - 3000;
  }

  /** Index offset that tells page files apart from text tracks in one list. */
  private static readonly FILE_INDEX = 1000;
  /** English files found next to a loaded local-language file (see englishSibling). */
  private siblingFiles: PageFile[] = [];
  private siblingTried = new Set<string>();

  private refreshPageTracks = () => {
    if (!this.video) {
      this.state.pageTracks = [];
      return;
    }
    const files = listPageFiles();
    const all = [...files, ...this.siblingFiles.filter((s) => !files.some((f) => f.url === s.url))];
    this.fileSeenAt.clear();
    const newest = files.at(-1);
    this.newestFileDir = newest ? dirOf(newest.url) : '';
    for (const f of files) {
      const at = f.seenAt ?? 0;
      this.fileSeenAt.set(f.url, Math.max(this.fileSeenAt.get(f.url) ?? 0, at));
      const sibling = englishSibling(f.url);
      if (sibling) this.fileSeenAt.set(sibling, Math.max(this.fileSeenAt.get(sibling) ?? 0, at));
    }
    this.state.pageTracks = [
      ...listPageTracks(this.video),
      ...all.map((f, i) => ({
        index: SubtextApp.FILE_INDEX + i,
        label: f.label,
        url: f.url,
        ...(f.lang ? { lang: f.lang } : {}),
      })),
    ];
    this.findEnglishSiblings(all);
    this.maybeAutoPageTrack();
  };

  /**
   * The player loaded only a local-language file: look for the English one beside it. Folder by
   * folder: each episode and voice-over has its own, and an English file of an earlier one does
   * not make the search for the current one unnecessary.
   */
  private findEnglishSiblings(files: PageFile[]) {
    const withEnglish = new Set(files.filter((f) => f.lang === 'en').map((f) => dirOf(f.url)));
    for (const f of files) {
      if (withEnglish.has(dirOf(f.url))) continue;
      const url = englishSibling(f.url);
      if (!url || this.siblingTried.has(url)) continue;
      this.siblingTried.add(url);
      void readPageFile(url).then((cues) => {
        if (cues.length === 0 || this.siblingFiles.some((s) => s.url === url)) return;
        const name = decodeURIComponent(new URL(url).pathname.split('/').pop() ?? url);
        this.siblingFiles.push({ url, label: `English · ${name}`, lang: 'en' });
        safe(this.refreshPageTracks);
      });
    }
  }

  private async importPageTrack(index: number, auto = false): Promise<boolean> {
    const video = this.video;
    const info = this.state.pageTracks.find((t) => t.index === index);
    if (!video || !info) return false;
    const raw = info.url ? await readPageFile(info.url) : await readPageTrack(video, index);
    if (raw.length === 0) {
      if (!auto) this.toast(this.state.t('toast.trackFailed'));
      return false;
    }
    if (auto && this.state.track) return true;
    const track = await buildTrack(raw, {
      label: info.label,
      source: 'dom-track',
      ...(info.lang ? { lang: info.lang } : {}),
    });
    await this.loadTrack(track);
    this.toast(this.state.t(auto ? 'toast.pageTrackAuto' : 'toast.trackImported', { label: info.label }));
    return true;
  }

  private reposition = () => {
    if (!this.host) return;
    const box = this.host.position();
    if (box.width !== this.state.box.width || box.height !== this.state.box.height) this.state.box = box;
  };

  // ---------------------------------------------------------------- tracks

  private async computeMediaKey(): Promise<string> {
    const page = pageUrl();
    return (await sha256Hex(page.origin + page.pathname + pageTitle())).slice(0, 16);
  }

  /** FR-S5: pick up the track remembered for this page. */
  private async restoreForPage(sourceChanged = false) {
    this.restoreSettled = false;
    try {
      await this.restoreForPageInner(sourceChanged);
    } finally {
      this.restoreSettled = true;
      this.maybeAutoPageTrack();
    }
  }

  /** Library restore has finished for the current page; page tracks may be switched on after it. */
  private restoreSettled = false;
  private autoTried = new Set<string>();

  /**
   * A beginner just wants subtitles: if the page has its own track and nothing else is loaded, the
   * English one (else the first) is switched on without asking.
   */
  private maybeAutoPageTrack() {
    if (!this.restoreSettled || this.state.track || !this.video) return;
    if (!this.state.settings.sources.autoPageTracks) return;
    // A player that switched episodes or voice-overs still has the old files in its list: only files
    // it downloaded for the current video count.
    const list = this.state.pageTracks.filter((tr) => !tr.url || this.isCurrentFile(tr.url));
    const seenAt = (tr: PageTrackChoice) => (tr.url ? (this.fileSeenAt.get(tr.url) ?? 0) : 0);
    // The newest English one, else one in an unknown language. Subtitles known to be in another
    // language are never put on by themselves: the viewer is here for English.
    const english = (tr: PageTrackChoice) => /^en/i.test(tr.lang ?? '') || /english/i.test(tr.label);
    const newestEnglish = list
      .filter(english)
      .reduce<PageTrackChoice | undefined>(
        (best, tr) => (!best || seenAt(tr) >= seenAt(best) ? tr : best),
        undefined,
      );
    // A downloaded file without a known language may be anything (a commentary, a forced track).
    const pick = newestEnglish ?? list.find((tr) => !tr.lang && !tr.url);
    if (!pick) return;
    const key = `${this.mediaKey}#${pick.url ?? pick.index}`;
    if (this.autoTried.has(key)) return;
    this.autoTried.add(key);
    void this.importPageTrack(pick.index, true).then((ok) => {
      // Cues of a page track sometimes arrive late; let a later track event try again. Not for a
      // file: reading it again shows up in the page's resource list, which would ask once more and
      // loop (thousands of requests a minute when the server refuses us).
      if (!ok && !pick.url) this.autoTried.delete(key);
    });
  }

  private async restoreForPageInner(sourceChanged: boolean) {
    const key = await this.computeMediaKey();
    if (key === this.mediaKey && this.state.track && !sourceChanged) return;
    const hadTrack = this.state.track !== null;
    const sameKey = key === this.mediaKey;
    this.mediaKey = key;
    this.clearTrack();
    // FR-V9: a new source under the same page key (playlists, same-URL players) is another video;
    // the library entry for this key belongs to the previous one, so do not restore it.
    if (sourceChanged && sameKey) {
      if (hadTrack) {
        this.toast(this.state.t('toast.newVideo'), {
          label: this.state.t('panel.choose'),
          run: () => this.actions.pickFile(),
        });
      }
      return;
    }
    const found = await sendBg({ type: 'library/get', mediaKey: key }).catch((e) => {
      log.warn('library lookup failed', e);
      return null;
    });
    if (key !== this.mediaKey) return;
    if (found) {
      this.setTrack(found.track);
      this.state.mediaInfo = found.entry.mediaInfo;
      this.toast(this.state.t('toast.restored', { label: found.track.label }), {
        label: this.state.t('toast.change'),
        run: () => this.actions.pickFile(),
      });
    } else if (hadTrack) {
      this.toast(this.state.t('toast.newVideo'), {
        label: this.state.t('panel.choose'),
        run: () => this.actions.pickFile(),
      });
    }
  }

  private setTrack(track: Track) {
    this.cardActions.closeCard?.(false);
    this.index = new CueIndex(track.cues);
    this.state.offsetMs = track.offsetMs;
    this.state.track = track;
    this.state.panelVisible = true;
    this.state.focus = -1;
    this.state.active = [];
    this.updateClock();
    this.publishState();
    this.syncSiteCaptions();
  }

  private clearTrack() {
    this.cardActions.closeCard?.(false);
    this.index = null;
    this.state.track = null;
    this.state.active = [];
    this.state.focus = -1;
    this.state.offsetMs = 0;
    this.state.mediaInfo = {};
    this.publishState();
    this.syncSiteCaptions();
  }

  private async loadBytes(name: string, bytes: Uint8Array, encoding?: SubtitleEncoding) {
    try {
      const { track } = await trackFromFile(bytes, name, encoding);
      const known = await sendBg({ type: 'library/track-info', trackId: track.id }).catch(() => null);
      const info: MediaInfo = { ...(await this.pageMedia(name)), ...(known ?? {}) };
      this.setTrack(track);
      this.state.mediaInfo = info;
      this.mediaKey ||= await this.computeMediaKey();
      await sendBg({ type: 'library/save', mediaKey: this.mediaKey, track, mediaInfo: info }).catch((e) =>
        log.warn('could not save track', e),
      );
      this.toast(this.state.t('toast.loaded', { label: track.label, n: track.cues.length }));
    } catch (e) {
      log.warn('parse failed', e);
      this.toast(this.state.t('toast.parseError', { error: e instanceof Error ? e.message : String(e) }));
    }
  }

  /** Loads a track from a non-file source; `media` (e.g. from OpenSubtitles) wins over the page title guess. */
  async loadTrack(track: Track, media?: MediaInfo) {
    this.setTrack(track);
    this.state.mediaInfo = { ...(await this.pageMedia()), ...(media ?? {}) };
    this.mediaKey ||= await this.computeMediaKey();
    await sendBg({
      type: 'library/save',
      mediaKey: this.mediaKey,
      track,
      mediaInfo: { ...this.state.mediaInfo },
    }).catch((e) => log.warn('could not save track', e));
  }

  /**
   * What the page says about the film. A player in an embedded frame (hdrezka, kinogo and many
   * others) sits on a page of its own titled after the player; the tab's main page has the real
   * title, so it is asked through the background.
   */
  private async pageInfoForTab(): Promise<PageInfo> {
    const own = pageInfo();
    if (window.top === window) return own;
    const top = await Promise.race([
      sendBg({ type: 'page/top-info' }).catch(() => null),
      new Promise<null>((r) => setTimeout(() => r(null), 1500)),
    ]);
    return top?.title ? top : own;
  }

  private async pageMedia(filename?: string): Promise<MediaInfo> {
    const info = await this.pageInfoForTab();
    // The original title is what the model knows the show by; the translated one goes to the notes.
    const title = info.origTitle ?? info.title;
    const aka = info.origTitle && info.title ? `Also known as "${info.title}". ` : '';
    const synopsis = `${aka}${info.description}`.trim().slice(0, 600);
    const guessed = guessMediaInfo(filename, title);
    return {
      ...guessed,
      ...(info.origTitle ? { title: info.origTitle } : {}),
      ...(synopsis ? { synopsis } : {}),
    };
  }

  // ---------------------------------------------------------------- clock

  /** NFR-1/NFR-3: per-frame only while playing; single updates on pause/seek. */
  private updateClock = () => {
    const v = this.video;
    if (!v) return;
    const t = subtitleTime(v.currentTime, this.state.offsetMs);
    this.state.time = t;
    if (!this.index) return;
    const act = this.index.active(t);
    if (!sameIndices(act, this.state.active)) this.state.active = act;
    const f = this.index.focusIndex(t);
    if (f !== this.state.focus) this.state.focus = f;
  };

  private loop = () => {
    this.raf = 0;
    safe(this.updateClock);
    const v = this.video;
    if (v && !v.paused && !v.ended) this.raf = requestAnimationFrame(this.loop);
  };

  private startLoop() {
    if (!this.raf) this.raf = requestAnimationFrame(this.loop);
  }

  // ---------------------------------------------------------------- input

  private localKeyContext(editable: boolean): KeyContext {
    return {
      hasVideo: !!this.video,
      hasTrack: !!this.state.track,
      cardOpen: !!this.state.card,
      dialogOpen: this.state.searchOpen || this.state.mediaFormOpen || this.state.menuOpen,
      editable,
      hotkeys: this.state.settings.hotkeys,
    };
  }

  /**
   * FR-I4, FR-V5, FR-V8: keys are routed the same way whether the video is in this frame or in
   * another frame of the tab; in the latter case the key is forwarded through the background.
   */
  private onKeyDown = (e: KeyboardEvent) => {
    if (e.isComposing) return;
    const editable = isEditableTarget(e);
    const local = !!this.video;
    const remote = this.remote;
    let ctx: KeyContext;
    if (local) ctx = this.localKeyContext(editable);
    else if (remote) ctx = { ...remote, dialogOpen: false, editable, hotkeys: this.state.settings.hotkeys };
    else return;
    const routed = routeKey(e, ctx);
    if (!routed) return;
    if (routed.swallow) swallow(e);
    if (routed.action?.kind === 'card-resume') this.swallowSpaceUp = true;
    if (!routed.action) return;
    if (local) {
      this.perform(routed.action);
      return;
    }
    const key: RoutedKey = {
      code: e.code,
      altKey: e.altKey,
      ctrlKey: e.ctrlKey,
      shiftKey: e.shiftKey,
      metaKey: e.metaKey,
      repeat: e.repeat,
    };
    void sendBg({ type: 'hotkey/relay', key }).catch(() => {});
  };

  private perform(a: KeyAction) {
    switch (a.kind) {
      case 'close-dialogs':
        this.state.searchOpen = false;
        this.state.mediaFormOpen = false;
        this.state.menuOpen = false;
        break;
      case 'card-resume':
        this.actions.closeCard(true);
        break;
      case 'card-close':
        this.actions.closeCard(false);
        break;
      case 'toggle-panel':
        this.actions.togglePanel();
        break;
      case 'explain':
        this.explainCurrent();
        break;
      case 'repeat':
        this.actions.repeatCue(this.state.focus);
        break;
      case 'save':
        this.actions.saveCard();
        break;
      case 'offset':
        this.actions.nudgeOffset(a.deltaMs);
        break;
    }
  }

  private onKeyUp = (e: KeyboardEvent) => {
    if (this.swallowSpaceUp && e.code === 'Space') {
      swallow(e);
      if (e.type === 'keyup') this.swallowSpaceUp = false;
    }
  };

  private pointInVideo(x: number, y: number): boolean {
    const r = this.video?.getBoundingClientRect();
    return !!r && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
  }

  private onDragOver = (e: DragEvent) => {
    if (!this.video || !hasFiles(e)) return;
    const inside = this.pointInVideo(e.clientX, e.clientY);
    if (!inside) {
      this.state.dragOver = false;
      return;
    }
    swallow(e);
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
    this.state.dragOver = true;
    clearTimeout(this.dragTimer);
    this.dragTimer = setTimeout(() => (this.state.dragOver = false), 400);
  };

  private onDrop = (e: DragEvent) => {
    if (!this.video || !hasFiles(e) || !this.pointInVideo(e.clientX, e.clientY)) return;
    swallow(e);
    this.state.dragOver = false;
    const files = Array.from(e.dataTransfer?.files ?? []);
    const file = files.find((f) => SUBTITLE_FILE.test(f.name)) ?? files[0];
    if (file) this.actions.loadFile(file);
  };

  /** FR-V4: the launcher shows up while the pointer is over the video. */
  private onMouseMove = (e: MouseEvent) => {
    if (!this.video || !this.pointInVideo(e.clientX, e.clientY)) return;
    if (!this.state.launcherVisible) this.state.launcherVisible = true;
    clearTimeout(this.launcherTimer);
    this.launcherTimer = setTimeout(() => (this.state.launcherVisible = false), LAUNCHER_HIDE_MS);
  };

  private onTabMessage(msg: TabRequest): Promise<unknown> | undefined {
    if (msg?.type === 'ui/page-info') {
      return window.top === window ? Promise.resolve(pageInfo()) : undefined;
    }
    if (msg?.type === 'ui/remote-state') {
      if (!this.video) this.remote = msg.state;
      return undefined;
    }
    if (!this.video) {
      // FR-V6: say why nothing shows when a player locks its video in a closed shadow root.
      if (msg?.type === 'ui/status' && hasClosedPlayer(document)) {
        const closed: TabStatus = { hasVideo: false, closedPlayer: true, panelVisible: false };
        return Promise.resolve(closed);
      }
      return undefined;
    }
    if (msg?.type === 'ui/hotkey') {
      const routed = routeKey(msg.key, this.localKeyContext(false));
      if (routed?.action) this.perform(routed.action);
      return Promise.resolve(true);
    }
    const status = (): TabStatus => ({
      hasVideo: true,
      ...(this.state.track ? { trackLabel: this.state.track.label, cues: this.state.track.cues.length } : {}),
      panelVisible: this.state.panelVisible,
    });
    switch (msg?.type) {
      case 'ui/status':
        return Promise.resolve(status());
      case 'ui/toggle-panel':
        this.actions.togglePanel();
        return Promise.resolve(status());
      case 'ui/load-file': {
        const bytes = new Uint8Array(msg.bytes);
        this.file = { name: msg.name, bytes };
        this.state.hasFile = true;
        this.state.encoding = 'auto';
        return this.loadBytes(msg.name, bytes).then(status);
      }
      default:
        return undefined;
    }
  }

  // ---------------------------------------------------------------- UI glue

  toast(text: string, action?: { label: string; run: () => void }, ms = TOAST_MS) {
    this.state.toast = { id: ++this.toastSeq, text, ...(action ? { action } : {}) };
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => (this.state.toast = null), action ? ms * 2 : ms);
  }

  /** Sync by sound: asks once for consent, listens 20 s, lets Gemini transcribe, aligns by words. */
  private async syncByAudio(confirmed = false) {
    const video = this.video;
    const track = this.state.track;
    if (!video || !track || this.state.syncing) return;
    if (!confirmed && !this.state.settings.sources.audioSyncOk) {
      this.toast(
        this.state.t('sync.ask'),
        {
          label: this.state.t('sync.ask.yes'),
          run: () => {
            void saveSettings({ sources: { audioSyncOk: true } });
            void this.syncByAudio(true);
          },
        },
        15000,
      );
      return;
    }
    const SECONDS = 20;
    this.state.syncing = true;
    try {
      this.toast(this.state.t('sync.listening', { s: SECONDS }), undefined, (SECONDS + 1) * 1000);
      const clip = await recordClip(video, SECONDS);
      this.toast(this.state.t('sync.thinking'), undefined, 30000);
      const res = await sendBg({
        type: 'audio/transcribe',
        audio: await blobToBase64(clip.blob),
        mime: clip.mime,
      });
      if (!res.ok) {
        if (res.code === 'needs-gemini') {
          this.toast(this.state.t('sync.needsGemini'), {
            label: this.state.t('error.openSettings'),
            run: () => this.actions.openSettings(),
          });
        } else this.toast(this.state.t('sync.failed'));
        return;
      }
      const fit = alignOffset(res.segments, clip.start, clip.rate, track.cues);
      if (!fit) {
        this.toast(this.state.t(res.segments.length ? 'sync.noMatch' : 'sync.silent'));
        return;
      }
      this.actions.nudgeOffset(fit.offsetMs - this.state.offsetMs);
      const s = fit.offsetMs / 1000;
      this.toast(this.state.t('sync.done', { s: `${s >= 0 ? '+' : ''}${s.toFixed(1)}` }), undefined, 4000);
    } catch (e) {
      const code = e instanceof RecordFailure ? e.code : 'failed';
      this.toast(this.state.t(code === 'no-audio' || code === 'protected' ? 'sync.noAudio' : 'sync.failed'));
      log.warn('sync by sound failed', e);
    } finally {
      this.state.syncing = false;
    }
  }

  /** `#wsay-t=<seconds>` (added by a saved phrase's scene link) seeks the first video once. */
  private seekToLinkedScene(video: HTMLVideoElement) {
    const time = sceneTimeFromUrl();
    if (time === null || this.sceneDone) return;
    this.sceneDone = true;
    const go = () =>
      safe(() => {
        video.currentTime = time;
        history.replaceState(history.state, '', location.href.replace(/#wsay-t=\d+$/, ''));
      });
    if (video.readyState >= 1) go();
    else video.addEventListener('loadedmetadata', go, { once: true });
  }

  get currentVideo(): HTMLVideoElement | null {
    return this.video;
  }

  get currentMediaKey(): string {
    return this.mediaKey;
  }

  private explainCurrent() {
    const i = this.state.active.at(-1) ?? this.state.focus;
    if (i < 0) return;
    const cue = this.state.track?.cues[i];
    if (!cue || cue.kind !== 'speech') return;
    const el = this.host?.root.querySelector(`.line[data-index="${i}"]`) ?? undefined;
    this.actions.explain({ cueIndex: i, ...(el ? { anchorEl: el } : {}) });
  }

  readonly actions: OverlayActions = {
    pickFile: () => this.host?.fileInput.click(),
    loadFile: (file) =>
      void (async () => {
        if (!SUBTITLE_FILE.test(file.name)) {
          this.toast(this.state.t('toast.badFile'));
          return;
        }
        const bytes = new Uint8Array(await file.arrayBuffer());
        this.file = { name: file.name, bytes };
        this.state.hasFile = true;
        this.state.encoding = 'auto';
        await this.loadBytes(file.name, bytes);
      })(),
    setEncoding: (enc) => {
      this.state.encoding = enc;
      if (this.file) void this.loadBytes(this.file.name, this.file.bytes, enc === 'auto' ? undefined : enc);
    },
    seekToCue: (index) => {
      const cue = this.state.track?.cues[index];
      if (!cue || !this.video) return;
      this.video.currentTime = Math.max(0, cue.start + this.state.offsetMs / 1000);
      this.updateClock();
    },
    togglePanel: () => {
      if (!this.video) return;
      this.state.panelVisible = !this.state.panelVisible;
      this.syncSiteCaptions();
    },
    setLayout: (layout) => {
      this.state.settings.panel.layout = layout;
      void saveSettings({ panel: { layout } });
    },
    setCompact: (mode) => {
      this.state.settings.panel.compact = mode;
      void saveSettings({ panel: { compact: mode } });
    },
    setPanelWidth: (pct, persist) => {
      const v = Math.min(40, Math.max(28, pct));
      this.state.settings.panel.widthPct = v;
      if (persist) void saveSettings({ panel: { widthPct: v } });
    },
    saveMediaInfo: (info) => {
      this.state.mediaInfo = info;
      if (this.mediaKey) void sendBg({ type: 'library/update', mediaKey: this.mediaKey, mediaInfo: info });
    },
    selectVideo: (index) => {
      const v = this.watcher?.videos[index];
      if (!v) return;
      this.pinned = v;
      if (v !== this.video) this.attach(v);
      this.refreshVideoChoices();
    },
    importPageTrack: (index) =>
      void this.importPageTrack(index).catch((e) => log.warn('track import failed', e)),
    syncByAudio: () => void this.syncByAudio(),
    nudgeOffset: (deltaMs) => {
      this.state.offsetMs = Math.round(this.state.offsetMs + deltaMs);
      this.updateClock();
      const secs = this.state.offsetMs / 1000;
      this.toast(
        this.state.t('toast.offset', { value: `${secs >= 0 ? '+' : ''}${secs.toFixed(1)}` }),
        undefined,
        1500,
      );
      clearTimeout(this.offsetSaveTimer);
      this.offsetSaveTimer = setTimeout(() => {
        if (this.mediaKey && this.state.track) {
          void sendBg({ type: 'library/update', mediaKey: this.mediaKey, offsetMs: this.state.offsetMs });
        }
      }, 500);
    },
    openSettings: () => void sendBg({ type: 'open-options', section: 'settings' }),
    toggleFullscreen: () => {
      this.state.menuOpen = false;
      void this.host?.toggleFullscreen().catch((e) => log.warn('fullscreen refused', e));
    },
    dismissToast: () => {
      clearTimeout(this.toastTimer);
      this.state.toast = null;
    },
    repeatCue: (index) => {
      const i = index >= 0 ? index : this.state.focus;
      const cue = this.state.track?.cues[i];
      if (!cue || !this.video) return;
      this.cardActions.closeCard?.(false);
      this.video.currentTime = Math.max(0, cue.start + this.state.offsetMs / 1000);
      void this.video.play().catch(() => {});
    },
    explain: (target) => {
      if (this.explainHandler) this.explainHandler(target);
      else this.video?.pause();
    },
    openSearch: () => {
      this.state.menuOpen = false;
      this.state.searchOpen = true;
    },
    osSearch: (params) =>
      this.sourceActions.osSearch?.(params) ??
      Promise.resolve({ ok: false, code: 'unknown', message: 'unavailable' }),
    osLoad: (result) => this.sourceActions.osLoad?.(result) ?? Promise.resolve(),
    refreshSniffed: () => this.sourceActions.refreshSniffed?.(),
    importSniffed: (key) => this.sourceActions.importSniffed?.(key),
    closeCard: (resume) => this.cardActions.closeCard?.(resume),
    explainMore: () => this.cardActions.explainMore?.(),
    refreshCard: () => this.cardActions.refreshCard?.(),
    saveCard: () => this.cardActions.saveCard?.(),
    copyCard: () => this.cardActions.copyCard?.(),
    rateCard: (v) => this.cardActions.rateCard?.(v),
    retryCard: () => this.cardActions.retryCard?.(),
  };

  destroy() {
    this.detachVideo();
    this.watcher?.destroy();
    for (const fn of this.globalCleanup.splice(0)) safe(fn);
  }
}
