import { decodeSubtitleBytes } from '../subtitles/decode';
import { parseSubtitles } from '../subtitles/parse';
import type { RawCue } from '../subtitles/types';
import { classifySubtitle, groupKeyOf, langHint } from '../sources/sniff';

/**
 * Subtitle files the player in this frame has already downloaded. Many players (Playerjs, custom
 * HTML5 players in embed frames) fetch `.vtt`/`.srt` files and draw the text themselves, so the
 * video has no text tracks. The file names are in the page's own resource timing list, and the
 * same file can be read again from this frame: no extra permission, nothing sent anywhere.
 */
export interface PageFile {
  url: string;
  label: string;
  lang?: string;
}

/** Preview-thumbnail sprites are WebVTT too (`collection.vtt`, `thumbnails.vtt`), but hold images. */
const NOT_SUBTITLES = /preview|thumb|sprite|storyboard|chapters?\b|tiles?\b/i;

const LANG_NAMES: Record<string, string> = {
  en: 'English',
  eng: 'English',
  ru: 'Русский',
  rus: 'Русский',
  uk: 'Українська',
  ukr: 'Українська',
  de: 'Deutsch',
  deu: 'Deutsch',
  fr: 'Français',
  fra: 'Français',
  es: 'Español',
  spa: 'Español',
};

function fileName(url: string): string {
  try {
    return decodeURIComponent(new URL(url).pathname.split('/').pop() ?? url);
  } catch {
    return url;
  }
}

/** Two-letter language for matching ("eng" → "en"). */
export function shortLang(code: string | undefined): string | undefined {
  if (!code) return undefined;
  const c = code.toLowerCase();
  const three: Record<string, string> = {
    eng: 'en',
    rus: 'ru',
    ukr: 'uk',
    deu: 'de',
    fra: 'fr',
    spa: 'es',
    por: 'pt',
    ita: 'it',
    jpn: 'ja',
    kor: 'ko',
    chi: 'zh',
    pol: 'pl',
  };
  return three[c] ?? c.slice(0, 2);
}

/**
 * Subtitle files among resource URLs, in the order they were loaded, without duplicates. Segmented
 * subtitles (`seg-1.vtt`, `seg-2.vtt`, … of a stream) are left out: one segment is a few seconds of
 * text, and the interception source (FR-S8) joins them.
 */
export function subtitleFilesFrom(urls: string[]): PageFile[] {
  const unique = [...new Set(urls)].filter((u) => /^https?:/i.test(u) && classifySubtitle(u, undefined));
  const groups = new Map<string, number>();
  for (const u of unique) groups.set(groupKeyOf(u), (groups.get(groupKeyOf(u)) ?? 0) + 1);
  const out: PageFile[] = [];
  for (const url of unique) {
    if ((groups.get(groupKeyOf(url)) ?? 0) > 1) continue;
    let path: string;
    try {
      path = new URL(url).pathname;
    } catch {
      continue;
    }
    if (NOT_SUBTITLES.test(path)) continue;
    const name = fileName(url);
    const hint = langHint(url);
    const lang = shortLang(hint);
    out.push({
      url,
      label: hint && LANG_NAMES[hint] ? `${LANG_NAMES[hint]} · ${name}` : name,
      ...(lang ? { lang } : {}),
    });
  }
  return out;
}

/**
 * Subtitle URLs seen by the observer. Ad-heavy pages fill the browser's resource timing buffer
 * (250 entries by default) long before the episode starts, and later entries never reach it; an
 * observer still sees them.
 */
const observed: string[] = [];

export function listPageFiles(perf: Performance = performance): PageFile[] {
  return subtitleFilesFrom([...perf.getEntriesByType('resource').map((e) => e.name), ...observed]);
}

/** Calls back whenever the page downloads another subtitle file; returns the stop function. */
export function watchPageFiles(onChange: () => void): () => void {
  if (typeof PerformanceObserver === 'undefined') return () => {};
  const obs = new PerformanceObserver((list) => {
    const subs = list
      .getEntries()
      .map((e) => e.name)
      .filter((n) => classifySubtitle(n, undefined));
    if (subs.length === 0) return;
    for (const n of subs) if (!observed.includes(n)) observed.push(n);
    onChange();
  });
  try {
    obs.observe({ type: 'resource', buffered: false });
  } catch {
    return () => {};
  }
  return () => obs.disconnect();
}

/** Thumbnail tracks name image files in their cues; real subtitles never do. */
export function looksLikeImageTrack(cues: RawCue[]): boolean {
  if (cues.length === 0) return false;
  const images = cues.filter((c) => /\.(?:jpe?g|png|webp|gif)(?:[#?]|$)|#xywh=/i.test(c.text.trim())).length;
  return images / cues.length > 0.5;
}

/** Reads a file the page already loaded. Empty when it cannot be read or is not subtitles. */
export async function readPageFile(url: string, doFetch: typeof fetch = fetch): Promise<RawCue[]> {
  try {
    const res = await doFetch(url, { credentials: 'include' });
    if (!res.ok) return [];
    const text = decodeSubtitleBytes(new Uint8Array(await res.arrayBuffer())).text;
    const { cues } = parseSubtitles(text, fileName(url));
    return looksLikeImageTrack(cues) ? [] : cues;
  } catch {
    return [];
  }
}

const TO_ENGLISH: Record<string, string> = {
  rus: 'eng',
  ru: 'en',
  ukr: 'eng',
  uk: 'en',
  deu: 'eng',
  de: 'en',
  fra: 'eng',
  fr: 'en',
  spa: 'eng',
  es: 'en',
  por: 'eng',
  pt: 'en',
  ita: 'eng',
  it: 'en',
  pol: 'eng',
  pl: 'en',
};

/**
 * Players often load only the default (local-language) file and fetch the English one when it is
 * picked in their menu. When a file name carries a language code (`…/rus.vtt`, `…_ru.srt`), the
 * English file usually sits next to it under the same pattern.
 */
export function englishSibling(url: string): string | null {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  const parts = u.pathname.split('/');
  const file = parts.pop() ?? '';
  const m = /(^|[._-])([a-z]{2,3})(?=[._-]|\.[a-z0-9]+$)/i.exec(file);
  if (!m) return null;
  const code = m[2]!.toLowerCase();
  const en = TO_ENGLISH[code];
  if (!en) return null;
  const swapped = code === m[2] ? en : en.toUpperCase();
  const at = m.index + m[1]!.length;
  parts.push(file.slice(0, at) + swapped + file.slice(at + code.length));
  u.pathname = parts.join('/');
  return u.href;
}
