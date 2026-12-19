import { keyFor, loadSecrets, type Secrets } from '../storage/secrets';
import { loadSettings, saveSettings, type Settings } from '../storage/settings';
import { candidateModels, getProvider, pickModel, PROVIDERS, sortModels } from './catalog';
import { exhaustedModels, markExhausted, withoutExhausted } from './model-limits';
import { createProvider, providerModel } from './providers';
import { ProviderError, type ExplainRequest, type ModelInfo, type ProviderErrorCode } from './types';

/** Background only. Checking a provider, choosing its model, and the status every page shows. */

export interface ProviderState {
  id: string;
  /** Has what it needs to try (a key, or no key needed). */
  ready: boolean;
  model: string;
}

export interface ConnectionStatus {
  active: string;
  /** The active provider is ready to explain. */
  configured: boolean;
  model: string;
  providers: ProviderState[];
}

export async function connectionStatus(): Promise<ConnectionStatus> {
  const [settings, secrets] = await Promise.all([loadSettings(), loadSecrets()]);
  const providers = PROVIDERS.map((def) => ({
    id: def.id,
    ready: def.needsKey ? !!keyFor(secrets, def.id) : !!(settings.baseUrls[def.id] || def.baseUrl),
    model: providerModel(settings, def.id),
  }));
  const active = providers.find((p) => p.id === settings.provider) ?? providers[0]!;
  return { active: active.id, configured: active.ready, model: active.model, providers };
}

export type TestResult =
  | {
      ok: true;
      model: string;
      models: ModelInfo[];
      latencyMs: number;
      /** Models that answered "overloaded" before this one worked (the key itself is fine). */
      busy?: string[];
      /**
       * The key is valid (the model list came back) but every model was overloaded or silent. The
       * provider is connected anyway; explanations try the models in turn.
       */
      degraded?: boolean;
    }
  | {
      ok: false;
      code: ProviderErrorCode | 'unknown';
      message: string;
      status?: number;
      models?: ModelInfo[];
    };

/** A tiny real request: proves key, model and streaming together. Only the first token is awaited. */
export const PING_REQUEST: ExplainRequest = {
  media: { title: 'Connection check' },
  transcriptHash: 'ping',
  transcript: [{ id: 1, speaker: 'ANN', text: 'Break a leg tonight!' }],
  target: { cueId: 1, focusText: 'Break a leg' },
  prev: [],
  next: [],
  outLang: 'en-simple',
  mode: 'short',
  onlyPast: false,
};

/** Per model; overloaded free tiers sometimes never answer, so the check moves on. */
const PING_TIMEOUT_MS = 12_000;

function asFailure(e: unknown, models?: ModelInfo[]): TestResult {
  const err = e instanceof ProviderError ? e : null;
  return {
    ok: false,
    code: err?.code ?? 'unknown',
    message: (e instanceof Error ? e.message : String(e)).slice(0, 300),
    ...(err?.status ? { status: err.status } : {}),
    ...(models ? { models } : {}),
  };
}

export async function listModelsFor(id: string): Promise<ModelInfo[]> {
  const def = getProvider(id);
  const provider = await createProvider(await loadSettings(), await loadSecrets(), { id, model: '' });
  const models = await provider.listModels();
  const order = sortModels(
    def,
    models.map((m) => m.id),
  );
  const byId = new Map(models.map((m) => [m.id, m]));
  return order.map((mid) => byId.get(mid)!).filter(Boolean);
}

/**
 * Checks a provider end to end. On success the model is saved for it, and with `activate` the
 * provider becomes the active one. A model the user picked is kept if the server still lists it.
 */
export async function testConnection(
  id: string,
  opts: { model?: string; activate?: boolean } = {},
): Promise<TestResult> {
  const def = getProvider(id);
  let models: ModelInfo[];
  try {
    models = await listModelsFor(id);
  } catch (e) {
    return asFailure(e);
  }
  const settings = await loadSettings();
  const wanted = opts.model ?? providerModel(settings, id);
  const ids = models.map((m) => m.id);
  // The chosen model first, then the preferred ones: free tiers are sometimes overloaded for one
  // model while another answers at once.
  // Models whose daily quota is spent go last: a ping would only spend the user's wait on a refusal.
  const queue = withoutExhausted(
    [
      ...(wanted && (ids.length === 0 || ids.includes(wanted)) ? [wanted] : []),
      ...candidateModels(def, ids, 6).filter((m) => m !== wanted),
    ],
    await exhaustedModels(id),
  ).slice(0, opts.model ? 1 : 6);
  if (queue.length === 0)
    return { ok: false, code: 'bad-model', message: 'the server lists no text models', models };

  const secrets = await loadSecrets();
  const busy: string[] = [];
  /** Answered "no requests left today". */
  const spent: string[] = [];
  let last: TestResult | null = null;
  for (const model of queue) {
    const res = await ping(settings, secrets, id, model);
    if (!res.ok && res.code === 'day-limit') {
      const retry = res.error instanceof ProviderError ? res.error.retryAfter : undefined;
      await markExhausted(id, model, retry);
      spent.push(model);
      last = { ...asFailure(res.error, models) };
      continue;
    }
    if (res.ok) {
      const fallbacks = queue.filter((m) => m !== model);
      await saveSettings({
        models: { [id]: model },
        fallbackModels: { [id]: fallbacks },
        ...(opts.activate ? { provider: id } : {}),
      });
      return { ok: true, model, models, latencyMs: res.latencyMs, ...(busy.length ? { busy } : {}) };
    }
    last = { ...asFailure(res.error, models) };
    // A bad key, no network or no permission will not get better with another model.
    if (
      !['server', 'rate-limit', 'bad-model', 'timeout', 'empty', 'no-credits', 'blocked'].includes(res.code)
    )
      break;
    busy.push(model);
  }
  // The key works (models were listed) and only capacity is missing: connect with all of them as
  // fallbacks rather than turning a valid key away.
  if (last && !last.ok && busy.length > 0 && busy.length + spent.length === queue.length) {
    const order = [...busy, ...spent];
    await saveSettings({
      models: { [id]: order[0]! },
      fallbackModels: { [id]: order.slice(1) },
      ...(opts.activate ? { provider: id } : {}),
    });
    return { ok: true, model: order[0]!, models, latencyMs: 0, busy, degraded: true };
  }
  return last ?? { ok: false, code: 'unknown', message: 'no model answered', models };
}

async function ping(
  settings: Settings,
  secrets: Secrets,
  id: string,
  model: string,
): Promise<{ ok: true; latencyMs: number } | { ok: false; code: string; error: unknown }> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(new ProviderError('timeout', 'no answer')), PING_TIMEOUT_MS);
  const t0 = performance.now();
  try {
    const provider = await createProvider(settings, secrets, { id, model });
    for await (const chunk of provider.explain(PING_REQUEST, ctrl.signal)) {
      if (chunk) return { ok: true, latencyMs: Math.round(performance.now() - t0) };
    }
    return { ok: false, code: 'empty', error: new ProviderError('empty', 'no text') };
  } catch (e) {
    return { ok: false, code: e instanceof ProviderError ? e.code : 'unknown', error: e };
  } finally {
    clearTimeout(timer);
    ctrl.abort();
  }
}

/** Before the first explanation of a provider whose model was never chosen: pick one now. */
export async function ensureModel(settings: Settings, secrets?: Secrets): Promise<Settings> {
  if (providerModel(settings)) return settings;
  const def = getProvider(settings.provider);
  const provider = await createProvider(settings, secrets ?? (await loadSecrets()), { model: '' });
  const model = pickModel(
    def,
    (await provider.listModels()).map((m) => m.id),
  );
  if (!model) throw new ProviderError('bad-model', 'the server lists no text models');
  return saveSettings({ models: { [def.id]: model } });
}
