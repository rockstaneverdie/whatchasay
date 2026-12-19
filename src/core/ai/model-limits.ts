/**
 * Models whose daily quota ran out (free tiers: Gemini allows about 20 requests a day per model).
 * Remembered until the quota resets, so explanations and checks go straight to a model that still
 * answers instead of spending a request on one that will refuse.
 */

const KEY = 'modelLimits';
/** Without a hint from the server, a day. */
const DEFAULT_MS = 24 * 3600 * 1000;

type Limits = Record<string, number>;

const id = (provider: string, model: string) => `${provider}:${model}`;

async function read(): Promise<Limits> {
  try {
    const got = await browser.storage.local.get(KEY);
    const v = got[KEY];
    return v && typeof v === 'object' ? (v as Limits) : {};
  } catch {
    return {};
  }
}

export async function markExhausted(
  provider: string,
  model: string,
  retryAfterSec?: number,
  now = Date.now(),
): Promise<void> {
  const limits = await read();
  for (const [k, until] of Object.entries(limits)) if (until <= now) delete limits[k];
  limits[id(provider, model)] = now + (retryAfterSec ? retryAfterSec * 1000 : DEFAULT_MS);
  await browser.storage.local.set({ [KEY]: limits }).catch(() => {});
}

/** The models of a provider that are still out of quota. */
export async function exhaustedModels(provider: string, now = Date.now()): Promise<Set<string>> {
  const out = new Set<string>();
  const prefix = `${provider}:`;
  for (const [k, until] of Object.entries(await read())) {
    if (until > now && k.startsWith(prefix)) out.add(k.slice(prefix.length));
  }
  return out;
}

/** Puts models that are out of quota last (they are still tried if nothing else answers). */
export function withoutExhausted(queue: string[], exhausted: Set<string>): string[] {
  return [...queue.filter((m) => !exhausted.has(m)), ...queue.filter((m) => exhausted.has(m))];
}
