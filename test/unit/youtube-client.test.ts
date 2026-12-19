import { afterEach, describe, expect, it, vi } from 'vitest';
import { YouTubeAdapter } from '../../src/adapters/youtube/client';
import { YT_TAG } from '../../src/adapters/youtube/protocol';
import { DEFAULT_SETTINGS } from '../../src/core/storage/settings';
import type { Track } from '../../src/core/subtitles/types';
import type { SubtextApp } from '../../src/ui/app';

function fakeApp(track: Track | null = null) {
  const app = {
    state: {
      settings: structuredClone(DEFAULT_SETTINGS),
      track,
      panelVisible: false,
      t: (k: string, p?: Record<string, unknown>) => `${k}${p ? JSON.stringify(p) : ''}`,
    },
    currentVideo: {} as HTMLVideoElement,
    loadTrack: vi.fn(async (t: Track, _media?: { title?: string }) => {
      app.state.track = t;
      app.state.panelVisible = true;
    }),
    toast: vi.fn(),
  };
  return app;
}

const fromPage = (data: object) =>
  window.dispatchEvent(new MessageEvent('message', { data: { [YT_TAG]: true, ...data }, source: window }));

const tracks = {
  kind: 'tracks',
  videoId: 'vid1',
  title: 'An invented short film',
  author: 'Someone',
  tracks: [
    { lang: 'en', kind: 'asr', name: 'English (auto)' },
    { lang: 'en', name: 'English' },
  ],
};

const body = JSON.stringify({
  events: [{ tStartMs: 0, dDurationMs: 1500, segs: [{ utf8: 'Hello there.' }] }],
});

let adapter: YouTubeAdapter | null = null;
afterEach(() => {
  adapter?.destroy();
  adapter = null;
  vi.restoreAllMocks();
});

describe('YouTubeAdapter', () => {
  it('asks the player for manual English captions and loads what the player fetched', async () => {
    const post = vi.spyOn(window, 'postMessage');
    const app = fakeApp();
    adapter = new YouTubeAdapter(app as unknown as SubtextApp);
    fromPage(tracks);
    expect(post).toHaveBeenCalledWith(
      { [YT_TAG]: true, kind: 'enable', lang: 'en', asr: false },
      location.origin,
    );
    fromPage({ kind: 'timedtext', url: '/api/timedtext?v=vid1&lang=en&fmt=json3', body });
    await vi.waitFor(() => expect(app.loadTrack).toHaveBeenCalled());
    const [track, media] = app.loadTrack.mock.calls[0]!;
    expect(track).toMatchObject({ source: 'youtube', lang: 'en', label: 'YouTube · English' });
    expect(track.cues[0]!.text).toBe('Hello there.');
    expect(media).toEqual({ title: 'An invented short film', synopsis: 'YouTube video by Someone.' });
    expect(document.documentElement.getAttribute('data-whatchasay-cc')).toBe('hide');
  });

  it('never replaces a track the user chose', () => {
    const post = vi.spyOn(window, 'postMessage');
    const own = { id: 'x', label: 'mine.srt', source: 'file', cues: [], offsetMs: 0 } as Track;
    const app = fakeApp(own);
    adapter = new YouTubeAdapter(app as unknown as SubtextApp);
    fromPage(tracks);
    fromPage({ kind: 'timedtext', url: '/api/timedtext?v=vid1&lang=en', body });
    expect(post).not.toHaveBeenCalledWith(expect.objectContaining({ kind: 'enable' }), expect.anything());
    expect(app.loadTrack).not.toHaveBeenCalled();
  });

  it('says so when YouTube answers with an empty body', () => {
    const app = fakeApp();
    adapter = new YouTubeAdapter(app as unknown as SubtextApp);
    fromPage(tracks);
    fromPage({ kind: 'timedtext', url: '/api/timedtext?v=vid1&lang=en&fmt=json3', body: '' });
    expect(app.toast).toHaveBeenCalledWith('toast.youtubeEmpty', undefined, 6000);
    expect(app.loadTrack).not.toHaveBeenCalled();
  });

  it('stays off when the setting is off', () => {
    const post = vi.spyOn(window, 'postMessage');
    const app = fakeApp();
    app.state.settings.sources.youtubeAuto = false;
    adapter = new YouTubeAdapter(app as unknown as SubtextApp);
    fromPage(tracks);
    expect(post).not.toHaveBeenCalledWith(expect.objectContaining({ kind: 'enable' }), expect.anything());
  });
});
