import { keyFor, loadSecrets, type Secrets } from '../storage/secrets';
import { loadSettings, saveSettings, type Settings } from '../storage/settings';
import { getProvider, pickModel, PROVIDERS, sortModels } from './catalog';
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
  | { ok: true; model: string; models: ModelInfo[]; latencyMs: number }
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
  level: 'B1',
  outLang: 'en-simple',
  mode: 'short',
  onlyPast: false,
};

const PING_TIMEOUT_MS = 30_000;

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
  let models: ModelInfo[] = [];
  try {
    models = await listModelsFor(id);
  } catch (e) {
    return asFailure(e);
  }
  const settings = await loadSettings();
  const wanted = opts.model ?? providerModel(settings, id);
  const ids = models.map((m) => m.id);
  const model = wanted && (ids.length === 0 || ids.includes(wanted)) ? wanted : pickModel(def, ids);
  if (!model) return { ok: false, code: 'bad-model', message: 'the server lists no text models', models };

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(new ProviderError('timeout', 'no answer')), PING_TIMEOUT_MS);
  const t0 = performance.now();
  let latencyMs = 0;
  try {
    const provider = await createProvider(settings, await loadSecrets(), { id, model });
    for await (const chunk of provider.explain(PING_REQUEST, ctrl.signal)) {
      if (!chunk) continue;
      latencyMs = Math.round(performance.now() - t0);
      break;
    }
  } catch (e) {
    return asFailure(e, models);
  } finally {
    clearTimeout(timer);
    ctrl.abort();
  }
  await saveSettings({ models: { [id]: model }, ...(opts.activate ? { provider: id } : {}) });
  return { ok: true, model, models, latencyMs };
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
