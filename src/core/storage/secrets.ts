import { detectProvider } from '../ai/catalog';
import { SETTINGS_KEY, migrateLegacySettings } from './settings';

/**
 * API keys. NFR-4: storage.local only (never sync), never logged, never sent to content scripts.
 * Only the background, options, welcome and popup pages import this module.
 */
export interface Secrets {
  /** AI provider keys by catalog id. */
  keys?: Record<string, string>;
  /** OpenSubtitles consumer API key (BYOK, FR-S7). */
  osApiKey?: string;
  /** OpenSubtitles login token (JWT). The password itself is never stored. */
  osToken?: string;
  /** Epoch ms after which the token is treated as expired. */
  osTokenExpires?: number;
  osUser?: string;
  /** VIP accounts get their own API host from /login. */
  osBaseUrl?: string;
}

interface LegacySecrets extends Secrets {
  geminiKey?: string;
  openaiKey?: string;
}

const KEY = 'secrets';

/**
 * Versions before the provider catalog kept `geminiKey` and one `openaiKey`. The OpenAI-compatible key
 * goes to the provider its format names, else to the provider the old settings pointed at.
 */
export function migrateLegacySecrets(raw: LegacySecrets, compatProvider: string): Secrets {
  const { geminiKey, openaiKey, ...rest } = raw;
  if (!geminiKey && !openaiKey) return raw;
  const keys = { ...rest.keys };
  if (geminiKey && !keys.gemini) keys.gemini = geminiKey;
  if (openaiKey) {
    const id = detectProvider(openaiKey)?.id ?? compatProvider;
    if (!keys[id]) keys[id] = openaiKey;
  }
  return { ...rest, keys };
}

export async function loadSecrets(): Promise<Secrets> {
  const stored = await browser.storage.local.get([KEY, SETTINGS_KEY]);
  const raw = (stored[KEY] as LegacySecrets | undefined) ?? {};
  if (!raw.geminiKey && !raw.openaiKey) return raw;
  const settings = migrateLegacySettings(stored[SETTINGS_KEY]);
  const compat = settings?.provider && settings.provider !== 'gemini' ? settings.provider : 'custom';
  const migrated = migrateLegacySecrets(raw, compat);
  await browser.storage.local.set({ [KEY]: migrated });
  return migrated;
}

export async function saveSecrets(patch: Secrets): Promise<void> {
  const cur = await loadSecrets();
  const next: Secrets = { ...cur, ...patch };
  if (patch.keys) next.keys = { ...cur.keys, ...patch.keys };
  if (next.keys) {
    for (const id of Object.keys(next.keys)) if (!next.keys[id]) delete next.keys[id];
    if (!Object.keys(next.keys).length) delete next.keys;
  }
  for (const k of Object.keys(next) as (keyof Secrets)[]) if (!next[k]) delete next[k];
  await browser.storage.local.set({ [KEY]: next });
}

export function keyFor(secrets: Secrets, providerId: string): string {
  return secrets.keys?.[providerId] ?? '';
}
