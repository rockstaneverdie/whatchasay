import {
  englishSibling,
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
