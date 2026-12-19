/**
 * The page a frame belongs to. A frame without a URL of its own (about:blank, about:srcdoc), which
 * players sometimes build from script, inherits its creator's base URL; its title is usually empty,
 * so the parent's is used when it is reachable.
 */
export function pageUrl(): URL {
  return new URL(location.protocol === 'about:' ? document.baseURI : location.href);
}

export function pageTitle(): string {
  if (document.title || location.protocol !== 'about:') return document.title;
  try {
    return window.parent.document.title;
  } catch {
    return '';
  }
}

/** Marks a moment in a page URL so a saved phrase can bring the viewer back to its scene. */
export const SCENE_PARAM = 'wsay-t';

function topPageUrl(): URL {
  if (window.top === window) return pageUrl();
  try {
    return new URL(window.top!.location.href);
  } catch {
    // Cross-origin parent: the referrer is the embedding page in almost every player.
    return document.referrer ? new URL(document.referrer) : pageUrl();
  }
}

/** A link back to this moment: YouTube's own `t=` where it exists, else `#wsay-t=<seconds>`. */
export function sceneUrl(time: number): string {
  const u = topPageUrl();
  const s = Math.max(0, Math.floor(time));
  if (/(^|\.)youtube\.com$/.test(u.hostname) && u.searchParams.get('v')) {
    u.searchParams.set('t', `${s}s`);
    u.hash = '';
    return u.href;
  }
  u.hash = `${SCENE_PARAM}=${s}`;
  return u.href;
}

/** The scene time a link carries for this document, if any. */
export function sceneTimeFromUrl(hash = location.hash): number | null {
  const m = new RegExp(`[#&]${SCENE_PARAM}=(\\d+)`).exec(hash);
  return m ? Number(m[1]) : null;
}

/** The page's own short description (Open Graph or meta), as context for explanations. */
export function pageDescription(doc: Document = document): string {
  const pick = (sel: string) => doc.querySelector<HTMLMetaElement>(sel)?.content?.trim() ?? '';
  return (pick('meta[property="og:description"]') || pick('meta[name="description"]'))
    .replace(/\s+/g, ' ')
    .slice(0, 400);
}

/** What the page itself says about the film or show, as context for explanations. */
export interface PageInfo {
  title: string;
  /** The original (usually English) title, when the page shows one next to a translated title. */
  origTitle?: string;
  description: string;
}

/** Elements sites commonly use for the original title next to a translated one. */
const ORIG_TITLE = [
  '[itemprop="alternativeHeadline"]',
  '[itemprop="alternateName"]',
  '[class*="origtitle" i]',
  '[class*="orig-title" i]',
  '[class*="original-title" i]',
  '[class*="original_title" i]',
  '[class*="originalTitle"]',
].join(',');

export function pageInfo(doc: Document = document): PageInfo {
  const meta = (sel: string) => doc.querySelector<HTMLMetaElement>(sel)?.content?.trim() ?? '';
  const h1 = doc.querySelector('h1')?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
  const title = (meta('meta[property="og:title"]') || h1 || doc.title).slice(0, 200);
  const orig = doc.querySelector(ORIG_TITLE)?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
  return {
    title,
    ...(orig && orig.length <= 120 && orig !== title ? { origTitle: orig } : {}),
    description: pageDescription(doc),
  };
}
