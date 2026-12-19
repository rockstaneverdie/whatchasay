import { describe, expect, it } from 'vitest';
import {
  candidateModels,
  detectProvider,
  fixedHostPermissions,
  getProvider,
  keyLooksValid,
  pickModel,
  PROVIDERS,
  sortModels,
} from '../../src/core/ai/catalog';
import { migrateLegacySecrets } from '../../src/core/storage/secrets';
import { migrateLegacySettings } from '../../src/core/storage/settings';

describe('provider catalog', () => {
  it('has unique ids and the links a new user needs', () => {
    expect(new Set(PROVIDERS.map((p) => p.id)).size).toBe(PROVIDERS.length);
    for (const p of PROVIDERS) {
      if (p.needsKey) expect(p.keyUrl, p.id).toMatch(/^https:\/\//);
      if (p.badge === 'local') expect(p.installUrl, p.id).toMatch(/^https:\/\//);
    }
    expect(PROVIDERS.find((p) => p.recommended)?.id).toBe('gemini');
  });

  it('recognises pasted keys by their prefix', () => {
    expect(detectProvider('AIzaSyA1234567890abcdefghijklmnopqrstuv')?.id).toBe('gemini');
    expect(detectProvider('sk-ant-api03-abcdefghijklmnopqrstuvwxyz')?.id).toBe('anthropic');
    expect(detectProvider('sk-or-v1-0123456789abcdef0123456789')?.id).toBe('openrouter');
    expect(detectProvider('gsk_abcdefghijklmnopqrstuvwxyz12')?.id).toBe('groq');
    expect(detectProvider('xai-abcdefghijklmnopqrstuvwxyz')?.id).toBe('xai');
    expect(detectProvider('sk-proj-abcdefghijklmnopqrstuvwxyz')?.id).toBe('openai');
    expect(detectProvider('  hello  ')).toBeNull();
  });

  it('checks key format softly', () => {
    expect(keyLooksValid(getProvider('gemini'), 'sk-abc')).toBe(false);
    expect(keyLooksValid(getProvider('mistral'), 'a'.repeat(32))).toBe(true);
  });

  it('picks the newest preferred model and hides non-text ones', () => {
    const g = getProvider('gemini');
    const ids = [
      'gemini-3.5-flash',
      'gemini-3.9-flash',
      'gemini-3.5-flash-lite',
      'gemini-3.6-flash-lite',
      'text-embedding-004',
      'gemini-2.5-flash-preview-tts',
    ];
    // Lite first: a free key gets about 20 flash requests a day per model.
    expect(pickModel(g, ids)).toBe('gemini-3.6-flash-lite');
    expect(candidateModels(g, ids)).toEqual([
      'gemini-3.6-flash-lite',
      'gemini-3.5-flash-lite',
      'gemini-3.9-flash',
      'gemini-3.5-flash',
    ]);
    expect(pickModel(g, ['gemini-3.8-flash', 'gemini-3.9-flash'])).toBe('gemini-3.9-flash');
    expect(sortModels(g, ids)).not.toContain('text-embedding-004');
    expect(pickModel(getProvider('openrouter'), ['openai/gpt-x', 'meta-llama/llama-4:free'])).toBe(
      'meta-llama/llama-4:free',
    );
    expect(pickModel(getProvider('ollama'), [])).toBe('');
  });

  it('lists fixed hosts for the manifest, never local ones', () => {
    const hosts = fixedHostPermissions();
    expect(hosts).toContain('https://generativelanguage.googleapis.com/*');
    expect(hosts).toContain('https://api.anthropic.com/*');
    expect(hosts.some((h) => h.includes('localhost'))).toBe(false);
  });
});

describe('migration from the two-provider settings', () => {
  it('maps an OpenAI-compatible base URL onto the catalog', () => {
    const s = migrateLegacySettings({
      provider: 'openai-compat',
      gemini: { model: 'gemini-3.5-flash' },
      openai: { baseUrl: 'https://api.groq.com/openai/v1/', model: 'llama-3.3-70b-versatile' },
      level: 'B2',
    });
    expect(s).toMatchObject({
      provider: 'groq',
      models: { gemini: 'gemini-3.5-flash', groq: 'llama-3.3-70b-versatile' },
    });
    expect(s).not.toHaveProperty('openai');
  });

  it('keeps an unknown endpoint as the custom provider', () => {
    const s = migrateLegacySettings({
      provider: 'openai-compat',
      openai: { baseUrl: 'https://llm.example/v1', model: 'm' },
    });
    expect(s).toMatchObject({
      provider: 'custom',
      baseUrls: { custom: 'https://llm.example/v1' },
      models: { custom: 'm' },
    });
  });

  it('leaves new settings alone', () => {
    const fresh = { provider: 'anthropic', models: { anthropic: 'x' } };
    expect(migrateLegacySettings(fresh)).toBe(fresh);
  });

  it('moves old keys into the per-provider map', () => {
    expect(
      migrateLegacySecrets(
        { geminiKey: 'AIza1', openaiKey: 'gsk_abcdefghijklmnopqrstuvwxyz', osApiKey: 'o' },
        'custom',
      ),
    ).toEqual({
      keys: { gemini: 'AIza1', groq: 'gsk_abcdefghijklmnopqrstuvwxyz' },
      osApiKey: 'o',
    });
    expect(migrateLegacySecrets({ openaiKey: 'plain' }, 'lmstudio')).toEqual({ keys: { lmstudio: 'plain' } });
  });
});
