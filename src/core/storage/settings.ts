import { DEFAULT_PROVIDER, PROVIDERS } from '../ai/catalog';
import { DEFAULT_HOTKEYS, type HotkeyAction } from '../player/hotkeys';

export type Level = 'A2' | 'B1' | 'B2' | 'C1';
export type OutLang = 'en-simple' | 'ru';
/** An id from `core/ai/catalog.ts`. */
export type ProviderId = string;
export type UiLang = 'ru' | 'en';
export type Theme = 'auto' | 'dark' | 'light';

/** Everything here is non-secret and may be read by content scripts. Keys live in `secrets.ts`. */
export interface Settings {
  /** The active provider. */
  provider: ProviderId;
  /** Chosen model per provider; empty means "pick automatically". */
  models: Record<ProviderId, string>;
  /** Models to try, in order, when the chosen one is overloaded (filled by the connection check). */
  fallbackModels: Record<ProviderId, string[]>;
  /** API roots the user changed (local servers, custom endpoint). */
  baseUrls: Record<ProviderId, string>;
  level: Level;
  outLang: OutLang;
  contextBudgetTokens: number;
  contextWindowCues: number;
  onlyPast: boolean;
  panel: {
    /**
     * Where subtitles show: at the bottom centre like ordinary subtitles (default), or as a side panel
     * with the whole transcript.
     */
    layout: 'bottom' | 'side';
    /** Bottom layout: near the bottom or the top edge of the video. */
    position: 'bottom' | 'top';
    /** Bottom layout: distance from that edge, % of the video height (4…40). */
    offsetPct: number;
    /** Hide the page's own captions while ours show, so the text is not doubled. */
    hideSiteCaptions: boolean;
    side: 'right' | 'left';
    /** Percent of the video width, 28…40. */
    widthPct: number;
    /** Multiplier of the base font size. */
    fontScale: number;
    /** Side layout: fall back to the bottom layout when the panel would be too narrow (auto). */
    compact: 'auto' | 'on' | 'off';
    /** What sits behind the subtitle text: readability on bright video. */
    textBg: 'glass' | 'shadow' | 'solid';
  };
  theme: Theme;
  hotkeys: Record<HotkeyAction, string>;
  uiLang: UiLang;
  cacheMaxMB: number;
  /** M4 subtitle sources. */
  sources: {
    /** OpenSubtitles language codes, comma separated (e.g. "en" or "en,pt-br"). */
    osLanguages: string;
    /** Normally the official API; tests point it at a local mock. */
    osBaseUrl: string;
    /** Align downloaded subtitles to the page's own track when one is available. */
    autoSync: boolean;
    /** YouTube: load the video's own captions automatically (D-020). */
    youtubeAuto: boolean;
    /** The user agreed to send a short sound clip to Gemini when they ask for sync by sound. */
    audioSyncOk: boolean;
    /** Switch on the page's own English subtitle track by itself when there is one. */
    autoPageTracks: boolean;
  };
}

/** Checked against ai.google.dev/gemini-api/docs/models on 2026-10-22 (see docs/decisions.md, D-007). */
export const DEFAULT_GEMINI_MODEL = 'gemini-3.8-flash';

export const DEFAULT_SETTINGS: Settings = {
  provider: DEFAULT_PROVIDER,
  models: {},
  fallbackModels: {},
  baseUrls: {},
  level: 'B1',
  outLang: 'ru',
  contextBudgetTokens: 40_000,
  contextWindowCues: 150,
  onlyPast: false,
  panel: {
    // E2E scenarios were written against the side panel; they opt into the bottom layout themselves.
    layout: import.meta.env?.MODE === 'e2e' ? 'side' : 'bottom',
    position: 'bottom',
    offsetPct: 12,
    hideSiteCaptions: true,
    side: 'right',
    widthPct: 34,
    fontScale: 1,
    compact: 'auto',
    textBg: 'glass',
  },
  theme: 'auto',
  hotkeys: { ...DEFAULT_HOTKEYS },
  uiLang: 'ru',
  cacheMaxMB: 20,
  sources: {
    osLanguages: 'en',
    osBaseUrl: 'https://api.opensubtitles.com/api/v1',
    autoSync: true,
    youtubeAuto: true,
    audioSyncOk: false,
    // E2E scenarios import page tracks by hand.
    autoPageTracks: import.meta.env?.MODE !== 'e2e',
  },
};

export const SETTINGS_KEY = 'settings';

type DeepPartial<T> = { [K in keyof T]?: T[K] extends object ? DeepPartial<T[K]> : T[K] };
export type SettingsPatch = DeepPartial<Settings>;

/** One level of nesting is enough for this shape. */
export function mergeSettings(base: Settings, patch: SettingsPatch | undefined): Settings {
  if (!patch) return structuredClone(base);
  const out = structuredClone(base) as unknown as Record<string, unknown>;
  for (const [k, v] of Object.entries(patch)) {
    if (v === undefined) continue;
    const cur = out[k];
    out[k] =
      cur && typeof cur === 'object' && !Array.isArray(cur) && typeof v === 'object'
        ? { ...(cur as object), ...(v as object) }
        : v;
  }
  return out as unknown as Settings;
}

export function clampSettings(s: Settings): Settings {
  s.panel.widthPct = Math.min(40, Math.max(28, s.panel.widthPct));
  s.panel.fontScale = Math.min(1.6, Math.max(0.7, s.panel.fontScale));
  s.panel.offsetPct = Math.min(40, Math.max(4, Math.round(s.panel.offsetPct)));
  s.contextBudgetTokens = Math.max(2_000, Math.round(s.contextBudgetTokens));
  s.contextWindowCues = Math.max(10, Math.round(s.contextWindowCues));
  s.cacheMaxMB = Math.max(1, s.cacheMaxMB);
  return s;
}

interface LegacySettings {
  provider?: string;
  gemini?: { model?: string };
  openai?: { baseUrl?: string; model?: string };
}

const trimUrl = (u: string) => u.trim().replace(/\/+$/, '');

/**
 * Settings from versions before the provider catalog had `gemini.model` and an "openai-compat"
 * provider with a base URL. Maps them onto catalog ids; pure, so content scripts can use it.
 */
export function migrateLegacySettings(raw: unknown): SettingsPatch | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const old = raw as Omit<SettingsPatch, 'provider'> & LegacySettings;
  if (!old.gemini && !old.openai && old.provider !== 'openai-compat') return old as SettingsPatch;
  const { gemini, openai, ...rest } = old;
  const models: Record<string, string> = { ...(rest.models as Record<string, string> | undefined) };
  const baseUrls: Record<string, string> = { ...(rest.baseUrls as Record<string, string> | undefined) };
  if (gemini?.model) models.gemini = gemini.model;
  let compatId: string | undefined;
  const url = openai?.baseUrl ? trimUrl(openai.baseUrl) : '';
  if (url) {
    compatId = PROVIDERS.find((p) => p.baseUrl && trimUrl(p.baseUrl) === url)?.id;
    if (!compatId) {
      compatId = 'custom';
      baseUrls.custom = url;
    }
    if (openai?.model) models[compatId] = openai.model;
  }
  const provider =
    old.provider === 'openai-compat' ? (compatId ?? 'custom') : (old.provider ?? DEFAULT_PROVIDER);
  return { ...rest, provider, models, baseUrls } as SettingsPatch;
}

export async function loadSettings(): Promise<Settings> {
  const stored = (await browser.storage.local.get(SETTINGS_KEY))[SETTINGS_KEY];
  return clampSettings(mergeSettings(DEFAULT_SETTINGS, migrateLegacySettings(stored)));
}

export async function saveSettings(patch: SettingsPatch): Promise<Settings> {
  const next = clampSettings(mergeSettings(await loadSettings(), patch));
  await browser.storage.local.set({ [SETTINGS_KEY]: next });
  return next;
}

export function onSettingsChanged(cb: (s: Settings) => void): () => void {
  const listener = (changes: Record<string, { newValue?: unknown }>, area: string) => {
    if (area !== 'local' || !changes[SETTINGS_KEY]) return;
    cb(clampSettings(mergeSettings(DEFAULT_SETTINGS, migrateLegacySettings(changes[SETTINGS_KEY].newValue))));
  };
  browser.storage.onChanged.addListener(listener);
  return () => browser.storage.onChanged.removeListener(listener);
}
