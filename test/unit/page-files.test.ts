import {
  dirOf,
  englishSibling,
  listPageFiles,
  looksLikeImageTrack,
  readPageFile,
  subtitleFilesFrom,
} from '../../src/core/player/page-files';
import { pageInfo } from '../../src/utils/page';

const BASE = 'https://cinemar.example/static/subtitle/685/101685/f2d9';

describe('subtitle files a player downloaded', () => {
  it('finds subtitle files, skips thumbnail sprites and duplicates, and names the language', () => {
    const files = subtitleFilesFrom([
      'https://cinemar.example/assets/app.js',
      'https://cinemar.example/static/preview/685/101685/f2d9/collection.vtt',
      `${BASE}/rus.vtt`,
      `${BASE}/rus.vtt`,
      `${BASE}/eng.vtt`,
      'blob:https://cinemar.example/abc',
    ]);
    expect(files).toEqual([
      { url: `${BASE}/rus.vtt`, label: 'Русский · rus.vtt', lang: 'ru' },
      { url: `${BASE}/eng.vtt`, label: 'English · eng.vtt', lang: 'en' },
    ]);
  });

  it('guesses the English file next to a local-language one', () => {
    expect(englishSibling(`${BASE}/rus.vtt`)).toBe(`${BASE}/eng.vtt`);
    expect(englishSibling('https://x.example/s/Movie_ru.srt?t=1')).toBe(
      'https://x.example/s/Movie_en.srt?t=1',
    );
    expect(englishSibling('https://x.example/s/RUS.vtt')).toBe('https://x.example/s/ENG.vtt');
    expect(englishSibling('https://x.example/s/episode.vtt')).toBeNull();
    expect(englishSibling(`${BASE}/eng.vtt`)).toBeNull();
  });

  it('tells thumbnail tracks from subtitles', () => {
    expect(looksLikeImageTrack([{ start: 0, end: 5, text: 'sprite-1.jpg#xywh=0,0,160,90' }])).toBe(true);
    expect(looksLikeImageTrack([{ start: 0, end: 5, text: 'A time for leisure' }])).toBe(false);
  });

  it('reads a file again and refuses one that is not subtitles', async () => {
    const vtt = 'WEBVTT\n\n00:00:01.000 --> 00:00:03.000\nA time for leisure, recreation,\n';
    const ok = vi.fn().mockResolvedValue(new Response(vtt));
    expect(await readPageFile(`${BASE}/eng.vtt`, ok)).toEqual([
      expect.objectContaining({ start: 1, end: 3, text: 'A time for leisure, recreation,' }),
    ]);
    const missing = vi.fn().mockResolvedValue(new Response('', { status: 404 }));
    expect(await readPageFile(`${BASE}/eng.vtt`, missing)).toEqual([]);
    // A plain 404 is an answer: no second try with cookies.
    expect(missing).toHaveBeenCalledTimes(1);
  });

  it('reads a file without cookies first, then with them', async () => {
    const vtt = 'WEBVTT\n\n00:00:01.000 --> 00:00:03.000\nHe owns a horse farm.\n';
    // A CDN answering `Access-Control-Allow-Origin: *` refuses a request with cookies (TypeError).
    const cdn = vi.fn(async (_url: string, init?: RequestInit) => {
      if (init?.credentials === 'include') throw new TypeError('CORS');
      return new Response(vtt);
    });
    expect(await readPageFile(`${BASE}/eng.vtt`, cdn as typeof fetch)).toHaveLength(1);
    expect(cdn.mock.calls[0]![1]).toEqual({ credentials: 'same-origin' });
    // Refused both ways: two requests, no more.
    const refused = vi.fn().mockRejectedValue(new TypeError('NetworkError'));
    expect(await readPageFile(`${BASE}/eng.vtt`, refused)).toEqual([]);
    expect(refused).toHaveBeenCalledTimes(2);
    // A server that wants its cookies gets them on the second try.
    const private_ = vi.fn(
      async (_url: string, init?: RequestInit) =>
        new Response(init?.credentials === 'include' ? vtt : '', {
          status: init?.credentials === 'include' ? 200 : 403,
        }),
    );
    expect(await readPageFile(`${BASE}/eng.vtt`, private_ as typeof fetch)).toHaveLength(1);
  });

  it('lists files by their latest download, so a voice-over picked again comes last', () => {
    const dub = 'https://cinemar.example/static/subtitle/685/101685/f2d9';
    const orig = 'https://cinemar.example/static/subtitle/685/101685/f7bb';
    const perf = {
      getEntriesByType: () => [
        { name: `${orig}/rus.vtt`, startTime: 100 },
        { name: `${dub}/rus.vtt`, startTime: 200 },
        { name: `${orig}/rus.vtt`, startTime: 300 },
      ],
    } as unknown as Performance;
    expect(listPageFiles(perf).map((f) => [f.url, f.seenAt])).toEqual([
      [`${dub}/rus.vtt`, 200],
      [`${orig}/rus.vtt`, 300],
    ]);
    expect(dirOf(`${orig}/rus.vtt?t=1/2`)).toBe(`${orig}/`);
  });
});

describe('page info', () => {
  it('reads the title and the original title shown beside it', () => {
    document.head.innerHTML =
      '<meta property="og:title" content="Гравити Фолз"><meta name="description" content="Близнецы Диппер и Мэйбл…">';
    document.body.innerHTML = '<h1>Гравити Фолз</h1><div class="b-post__origtitle">Gravity Falls</div>';
    expect(pageInfo()).toEqual({
      title: 'Гравити Фолз',
      origTitle: 'Gravity Falls',
      description: 'Близнецы Диппер и Мэйбл…',
    });
  });
});
