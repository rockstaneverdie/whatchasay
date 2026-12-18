import { keyFor, type Secrets } from '../storage/secrets';
import type { Settings } from '../storage/settings';
import { getProvider, type ProviderDef } from './catalog';
import { AnthropicProvider } from './provider-anthropic';
import { GeminiProvider } from './provider-gemini';
import { normalizeBaseUrl, OpenAICompatProvider } from './provider-openai-compat';
import { ProviderError, type Provider } from './types';

export function originPattern(baseUrl: string): string | null {
  try {
    const u = new URL(normalizeBaseUrl(baseUrl));
    return `${u.protocol}//${u.hostname}/*`;
  } catch {
    return null;
  }
}

export function baseUrlOf(settings: Settings, def: ProviderDef): string {
  return normalizeBaseUrl((def.editableBaseUrl && settings.baseUrls[def.id]) || def.baseUrl);
}

export function providerModel(settings: Settings, id = settings.provider): string {
  return settings.models[id] ?? '';
}

/** Hosts outside the manifest (local servers, custom endpoints) need an optional permission. */
export function needsHostGrant(settings: Settings, def: ProviderDef): string | null {
  return def.editableBaseUrl ? originPattern(baseUrlOf(settings, def)) : null;
}

export interface ProviderTarget {
  id?: string;
  /** Overrides the saved model (used while checking a connection). */
  model?: string;
}

/**
 * Background only: builds an adapter for the active (or the given) provider.
 * Throws `no-key` / `no-permission` / `bad-model` as ProviderErrors the UI can explain.
 */
export async function createProvider(
  settings: Settings,
  secrets: Secrets,
  target: ProviderTarget = {},
): Promise<Provider> {
  const def = getProvider(target.id ?? settings.provider);
  const apiKey = keyFor(secrets, def.id);
  if (def.needsKey && !apiKey) throw new ProviderError('no-key', `no ${def.name} API key`);
  const baseUrl = baseUrlOf(settings, def);
  if (!baseUrl) throw new ProviderError('no-key', 'no base URL');
  const pattern = needsHostGrant(settings, def);
  if (pattern) {
    // FR-A3: custom hosts are optional permissions granted from the options page.
    const granted = await browser.permissions.contains({ origins: [pattern] }).catch(() => false);
    if (!granted) throw new ProviderError('no-permission', `no host permission for ${pattern}`);
  }
  const model = target.model ?? providerModel(settings, def.id);
  switch (def.protocol) {
    case 'gemini':
      return new GeminiProvider({ apiKey, model });
    case 'anthropic':
      return new AnthropicProvider({ apiKey, model, baseUrl });
    default:
      return new OpenAICompatProvider({ id: def.id, baseUrl, apiKey, model });
  }
}
