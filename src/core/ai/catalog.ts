/**
 * Catalog of AI providers. Adding a provider means adding one entry here: the options page, the
 * welcome flow, the popup, host permissions in the manifest and the background adapter all read it.
 *
 * Pure data and pure functions only: `wxt.config.ts` imports this file in Node.
 * Links and key formats were checked against each provider's docs on 2026-12-19.
 */

export type Protocol = 'gemini' | 'openai' | 'anthropic';
export type Badge = 'free' | 'free-models' | 'local' | 'paid' | 'custom';
type L10n = { ru: string; en: string };

export interface ProviderDef {
  id: string;
  name: string;
  protocol: Protocol;
  /** API root without a trailing slash. Local and custom providers let the user change it. */
  baseUrl: string;
  editableBaseUrl?: boolean;
  /** Creating an account (opens in a new tab). */
  signupUrl?: string;
  /** The page where the key is created. */
  keyUrl?: string;
  /** The label of the button that creates a key on that page, for the animated guide. */
  keyButton?: string;
  /** Local servers: where to download the app. */
  installUrl?: string;
  needsKey: boolean;
  /** Recognises a pasted key; also a soft format check. */
  keyPattern?: RegExp;
  keyPlaceholder?: string;
  badge: Badge;
  /** Sign-in that hands over a key without copy and paste. */
  oauth?: 'openrouter';
  /** Shown first, as the default choice for new users. */
  recommended?: boolean;
  /** Auto-pick order: exact ids first, then regular expressions (newest version wins on ties). */
  preferredModels: (string | RegExp)[];
  /** Hides models that cannot write text (embeddings, speech, images). */
  hideModel?: RegExp;
  blurb: L10n;
  /** One-line setup hint under the key field. */
  hint?: L10n;
}

const NOT_TEXT =
  /embed|whisper|tts|dall-?e|imagen|image|audio|moderation|realtime|transcri|speech|veo|live|aqa|guard/i;

export const PROVIDERS: readonly ProviderDef[] = [
  {
    id: 'gemini',
    name: 'Google Gemini',
    protocol: 'gemini',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    signupUrl: 'https://aistudio.google.com/',
    keyUrl: 'https://aistudio.google.com/apikey',
    keyButton: 'Create API key',
    needsKey: true,
    // Classic keys start with AIza; AI Studio also issues keys starting with AQ. (seen 2026-12).
    keyPattern: /^(?:AIza[0-9A-Za-z_-]{30,}|AQ\.[0-9A-Za-z_.-]{20,})$/,
    keyPlaceholder: 'AIza… / AQ.…',
    badge: 'free',
    recommended: true,
    // Lite first: on a free key the flash models allow about 20 requests a day each (seen 2026-12),
    // gone in one episode; lite answers in about a second and its quota lasts. Flash stays as backup.
    preferredModels: [
      /^gemini-[\d.]+-flash-lite$/,
      'gemini-flash-lite-latest',
      /^gemini-[\d.]+-flash$/,
      'gemini-flash-latest',
    ],
    hideModel: NOT_TEXT,
    blurb: {
      ru: 'Бесплатный ключ за минуту. Хватает на ежедневный просмотр.',
      en: 'A free key in a minute. Enough for daily watching.',
    },
    hint: {
      ru: 'Войдите в Google → Create API key → скопируйте ключ.',
      en: 'Sign in with Google → Create API key → copy the key.',
    },
  },
  {
    id: 'openrouter',
    name: 'OpenRouter',
    protocol: 'openai',
    baseUrl: 'https://openrouter.ai/api/v1',
    signupUrl: 'https://openrouter.ai/sign-up',
    keyUrl: 'https://openrouter.ai/settings/keys',
    keyButton: 'Create Key',
    needsKey: true,
    keyPattern: /^sk-or-[0-9A-Za-z_-]{20,}$/,
    keyPlaceholder: 'sk-or-v1-…',
    badge: 'free-models',
    oauth: 'openrouter',
    preferredModels: [
      /^google\/gemini-[\d.]+-flash:free$/,
      /^deepseek\/.*:free$/,
      /^meta-llama\/.*:free$/,
      /:free$/,
    ],
    hideModel: NOT_TEXT,
    blurb: {
      ru: 'Сотни моделей одним ключом, есть бесплатные. Вход в один клик.',
      en: 'Hundreds of models with one key, some free. One-click sign-in.',
    },
  },
  {
    id: 'groq',
    name: 'Groq',
    protocol: 'openai',
    baseUrl: 'https://api.groq.com/openai/v1',
    signupUrl: 'https://console.groq.com/',
    keyUrl: 'https://console.groq.com/keys',
    keyButton: 'Create API Key',
    needsKey: true,
    keyPattern: /^gsk_[0-9A-Za-z]{20,}$/,
    keyPlaceholder: 'gsk_…',
    badge: 'free',
    preferredModels: ['llama-3.3-70b-versatile', /^openai\/gpt-oss-\d+b$/, /llama/],
    hideModel: NOT_TEXT,
    blurb: {
      ru: 'Бесплатный тариф и очень быстрые ответы на открытых моделях.',
      en: 'Free tier and very fast answers from open models.',
    },
  },
  {
    id: 'openai',
    name: 'OpenAI',
    protocol: 'openai',
    baseUrl: 'https://api.openai.com/v1',
    signupUrl: 'https://platform.openai.com/signup',
    keyUrl: 'https://platform.openai.com/api-keys',
    keyButton: 'Create new secret key',
    needsKey: true,
    keyPattern: /^sk-(?:proj-|svcacct-|admin-)?[0-9A-Za-z_-]{20,}$/,
    keyPlaceholder: 'sk-proj-…',
    badge: 'paid',
    preferredModels: [/^gpt-[\d.]+-mini$/, /^gpt-[\d.]+$/, /^gpt-/],
    hideModel: new RegExp(`${NOT_TEXT.source}|search|computer|codex|instruct|^o\\d|davinci|babbage`, 'i'),
    blurb: { ru: 'Модели GPT. Оплата по использованию.', en: 'GPT models. Pay as you go.' },
  },
  {
    id: 'anthropic',
    name: 'Anthropic Claude',
    protocol: 'anthropic',
    baseUrl: 'https://api.anthropic.com/v1',
    signupUrl: 'https://platform.claude.com/',
    keyUrl: 'https://platform.claude.com/settings/keys',
    keyButton: 'Create Key',
    needsKey: true,
    keyPattern: /^sk-ant-[0-9A-Za-z_-]{20,}$/,
    keyPlaceholder: 'sk-ant-…',
    badge: 'paid',
    preferredModels: [/^claude-haiku-[\d-]+$/, /haiku/, /sonnet/],
    blurb: {
      ru: 'Claude: тонко чувствует иронию и подтекст. Оплата по использованию.',
      en: 'Claude: good at irony and subtext. Pay as you go.',
    },
  },
  {
    id: 'deepseek',
    name: 'DeepSeek',
    protocol: 'openai',
    baseUrl: 'https://api.deepseek.com/v1',
    signupUrl: 'https://platform.deepseek.com/sign_up',
    keyUrl: 'https://platform.deepseek.com/api_keys',
    keyButton: 'Create new API key',
    needsKey: true,
    keyPattern: /^sk-[0-9a-f]{32}$/,
    keyPlaceholder: 'sk-…',
    badge: 'paid',
    preferredModels: ['deepseek-chat', /chat/],
    blurb: { ru: 'Очень дешёвые запросы, хорошее качество.', en: 'Very cheap requests, good quality.' },
  },
  {
    id: 'mistral',
    name: 'Mistral',
    protocol: 'openai',
    baseUrl: 'https://api.mistral.ai/v1',
    signupUrl: 'https://console.mistral.ai/',
    keyUrl: 'https://console.mistral.ai/api-keys',
    keyButton: 'Create new key',
    needsKey: true,
    badge: 'free',
    preferredModels: ['mistral-small-latest', 'mistral-medium-latest', /latest$/],
    hideModel: new RegExp(`${NOT_TEXT.source}|ocr|codestral|pixtral|voxtral`, 'i'),
    blurb: {
      ru: 'Европейский провайдер, бесплатный тариф «Experiment».',
      en: 'European provider with a free “Experiment” plan.',
    },
  },
  {
    id: 'xai',
    name: 'xAI Grok',
    protocol: 'openai',
    baseUrl: 'https://api.x.ai/v1',
    signupUrl: 'https://accounts.x.ai/sign-up',
    keyUrl: 'https://console.x.ai/',
    keyButton: 'Create API key',
    needsKey: true,
    keyPattern: /^xai-[0-9A-Za-z]{20,}$/,
    keyPlaceholder: 'xai-…',
    badge: 'paid',
    preferredModels: [/grok-[\d.]+-fast/, /mini/, /^grok/],
    hideModel: NOT_TEXT,
    blurb: { ru: 'Модели Grok. Оплата по использованию.', en: 'Grok models. Pay as you go.' },
  },
  {
    id: 'ollama',
    name: 'Ollama',
    protocol: 'openai',
    baseUrl: 'http://localhost:11434/v1',
    editableBaseUrl: true,
    installUrl: 'https://ollama.com/download',
    needsKey: false,
    badge: 'local',
    preferredModels: [/llama3|qwen|gemma|mistral/],
    hideModel: NOT_TEXT,
    blurb: {
      ru: 'Модели на вашем компьютере: бесплатно и без интернета.',
      en: 'Models on your own computer: free and offline.',
    },
    hint: {
      ru: 'Установите Ollama и скачайте модель: ollama pull gemma3. Если ответ «403», запустите Ollama с OLLAMA_ORIGINS=*.',
      en: 'Install Ollama and pull a model: ollama pull gemma3. On “403”, start Ollama with OLLAMA_ORIGINS=*.',
    },
  },
  {
    id: 'lmstudio',
    name: 'LM Studio',
    protocol: 'openai',
    baseUrl: 'http://localhost:1234/v1',
    editableBaseUrl: true,
    installUrl: 'https://lmstudio.ai/download',
    needsKey: false,
    badge: 'local',
    preferredModels: [/./],
    hideModel: NOT_TEXT,
    blurb: {
      ru: 'Локальные модели с удобным приложением.',
      en: 'Local models with a friendly desktop app.',
    },
    hint: {
      ru: 'В LM Studio: Developer → Start Server, загрузите модель.',
      en: 'In LM Studio: Developer → Start Server, load a model.',
    },
  },
  {
    id: 'custom',
    name: 'OpenAI-compatible',
    protocol: 'openai',
    baseUrl: '',
    editableBaseUrl: true,
    needsKey: false,
    badge: 'custom',
    preferredModels: [/./],
    blurb: {
      ru: 'Любой сервер с API /chat/completions: укажите адрес.',
      en: 'Any server with a /chat/completions API: enter its URL.',
    },
  },
];

export const DEFAULT_PROVIDER = 'gemini';

const byId = new Map(PROVIDERS.map((p) => [p.id, p]));

export function getProvider(id: string): ProviderDef {
  return byId.get(id) ?? byId.get(DEFAULT_PROVIDER)!;
}

export function isProviderId(id: string): boolean {
  return byId.has(id);
}

/** Origins of fixed provider hosts: requested at install, so they never need a prompt. */
export function fixedHostPermissions(): string[] {
  const out = new Set<string>();
  for (const p of PROVIDERS) {
    if (p.editableBaseUrl || !p.baseUrl) continue;
    out.add(`${new URL(p.baseUrl).origin}/*`);
  }
  return [...out];
}

/** Which provider a pasted key belongs to. DeepSeek and old OpenAI keys look alike: OpenAI wins. */
export function detectProvider(key: string): ProviderDef | null {
  const k = key.trim();
  if (!k) return null;
  const order = ['anthropic', 'openrouter', 'gemini', 'groq', 'xai', 'openai', 'deepseek'];
  for (const id of order) {
    const p = byId.get(id);
    if (p?.keyPattern?.test(k)) return p;
  }
  return null;
}

/** A soft check: `false` only when the provider has a known format and the key clearly misses it. */
export function keyLooksValid(def: ProviderDef, key: string): boolean {
  const k = key.trim();
  if (!k) return false;
  return def.keyPattern ? def.keyPattern.test(k) : k.length >= 16;
}

/** Compares dotted versions inside model ids, newest first ("gemini-3.8-flash" before "gemini-3.5-flash"). */
function versionOf(id: string): number[] {
  return (id.match(/\d+(?:[.-]\d+)*/)?.[0] ?? '0').split(/[.-]/).map(Number);
}

function newerFirst(a: string, b: string): number {
  const va = versionOf(a);
  const vb = versionOf(b);
  for (let i = 0; i < Math.max(va.length, vb.length); i++) {
    const d = (vb[i] ?? 0) - (va[i] ?? 0);
    if (d) return d;
  }
  return a.localeCompare(b);
}

export function visibleModels(def: ProviderDef, ids: string[]): string[] {
  return def.hideModel ? ids.filter((id) => !def.hideModel!.test(id)) : ids;
}

/** Picks the model a new user gets. Returns '' when the server lists nothing usable. */
export function pickModel(def: ProviderDef, ids: string[]): string {
  const usable = visibleModels(def, ids);
  for (const pref of def.preferredModels) {
    if (typeof pref === 'string') {
      if (usable.includes(pref)) return pref;
      continue;
    }
    const hits = usable.filter((id) => pref.test(id)).sort(newerFirst);
    if (hits.length) return hits[0]!;
  }
  return usable[0] ?? '';
}

/**
 * Models to try in order when checking a connection or when the chosen one is overloaded: the
 * preferred ones first (newest version first), at most `n`.
 */
export function candidateModels(def: ProviderDef, ids: string[], n = 4): string[] {
  const usable = visibleModels(def, ids);
  const out: string[] = [];
  for (const pref of def.preferredModels) {
    const hits =
      typeof pref === 'string'
        ? usable.filter((id) => id === pref)
        : usable.filter((id) => pref.test(id)).sort(newerFirst);
    for (const h of hits) if (!out.includes(h)) out.push(h);
    if (out.length >= n) break;
  }
  if (out.length === 0 && usable[0]) out.push(usable[0]);
  return out.slice(0, n);
}

/** Recommended models first, then the rest alphabetically. */
export function sortModels(def: ProviderDef, ids: string[]): string[] {
  const usable = visibleModels(def, ids);
  const rank = (id: string) => {
    const i = def.preferredModels.findIndex((p) => (typeof p === 'string' ? p === id : p.test(id)));
    return i < 0 ? def.preferredModels.length : i;
  };
  return [...usable].sort((a, b) => rank(a) - rank(b) || newerFirst(a, b));
}
