import type { ExplainClientMsg, ExplainServerMsg } from '../messaging/types';
import { getCached, putCached } from '../storage/cache';
import { loadSecrets, type Secrets } from '../storage/secrets';
import { loadSettings, type Settings } from '../storage/settings';
import { cacheKey } from './cache-key';
import { ensureModel } from './connection';
import { exhaustedModels, markExhausted, withoutExhausted } from './model-limits';
import { createProvider, providerModel } from './providers';
import { DEFAULT_RETRY, LatestOnlyRunner, withFirstTokenTimeout, withRetries } from './queue';
import { ResponseParser } from './response-parser';
import { ProviderError, type ExplainRequest, type Provider } from './types';

export const FIRST_TOKEN_TIMEOUT_MS = 15_000;

export interface ExplainDeps {
  loadSettings: () => Promise<Settings>;
  loadSecrets: () => Promise<Secrets>;
  createProvider: (s: Settings, k: Secrets) => Promise<Provider>;
  /** Chooses a model for a provider that has none yet. */
  ensureModel: (s: Settings) => Promise<Settings>;
  getCached: typeof getCached;
  putCached: typeof putCached;
  firstTokenMs: number;
  retry: typeof DEFAULT_RETRY;
  /** Models whose daily quota is used up, and how to remember one more. */
  exhausted: (provider: string) => Promise<Set<string>>;
  markExhausted: (provider: string, model: string, retryAfterSec?: number) => Promise<void>;
}

const defaultDeps: ExplainDeps = {
  loadSettings,
  loadSecrets,
  createProvider,
  ensureModel: (s) => ensureModel(s),
  getCached,
  putCached,
  firstTokenMs: FIRST_TOKEN_TIMEOUT_MS,
  retry: DEFAULT_RETRY,
  exhausted: exhaustedModels,
  markExhausted,
};

/** Background side of the explain port (TZ 6.7). One active request across all tabs (FR-A6). */
export class ExplainService {
  private readonly runner = new LatestOnlyRunner();
  private readonly owners = new Map<number, (msg: ExplainServerMsg) => void>();
  private seq = 0;

  constructor(private readonly deps: ExplainDeps = defaultDeps) {}

  /** Wires a runtime port. Request ids from the content script are mapped to global ids. */
  attach(port: {
    postMessage(m: unknown): void;
    onMessage: { addListener(fn: (m: unknown) => void): void };
    onDisconnect: { addListener(fn: () => void): void };
  }): void {
    const local = new Map<number, number>();
    const post = (m: ExplainServerMsg) => {
      try {
        port.postMessage(m);
      } catch {
        // Port went away mid-stream; the request is cancelled below.
      }
    };
    port.onMessage.addListener((raw) => {
      const msg = raw as ExplainClientMsg;
      if (msg?.type === 'start') {
        const id = ++this.seq;
        local.set(msg.reqId, id);
        void this.run(id, msg.req, !!msg.force, (m) => post({ ...m, reqId: msg.reqId }));
      } else if (msg?.type === 'cancel') {
        const id = local.get(msg.reqId);
        if (id !== undefined) this.runner.cancel(id);
      }
    });
    port.onDisconnect.addListener(() => {
      for (const id of local.values()) this.runner.cancel(id);
    });
  }

  run(id: number, req: ExplainRequest, force: boolean, emit: (m: ExplainServerMsg) => void): Promise<void> {
    return this.runner
      .run(id, (signal) => this.execute(req, force, signal, emit))
      .catch((e: unknown) => {
        const err =
          e instanceof ProviderError
            ? e
            : new ProviderError('bad-response', e instanceof Error ? e.message : String(e));
        if (err.code === 'aborted') return;
        emit({
          type: 'error',
          reqId: 0,
          code: err.code,
          message: err.message,
          ...(err.retryAfter !== undefined ? { retryAfter: err.retryAfter } : {}),
        });
      });
  }

  private async execute(
    req: ExplainRequest,
    force: boolean,
    signal: AbortSignal,
    emit: (m: ExplainServerMsg) => void,
  ): Promise<void> {
    const d = this.deps;
    let settings = await d.loadSettings();
    const key = await cacheKey(req, settings.provider);

    if (!force) {
      const hit = await d.getCached(key);
      if (hit) {
        emit({ type: 'meta', reqId: 0, cacheKey: key, cached: true, model: hit.model });
        if (hit.literal || hit.meaning) {
          emit({
            type: 'fields',
            reqId: 0,
            ...(hit.literal ? { literal: hit.literal } : {}),
            ...(hit.meaning ? { meaning: hit.meaning } : {}),
          });
        }
        if (hit.text) emit({ type: 'chunk', reqId: 0, text: hit.text });
        emit({
          type: 'done',
          reqId: 0,
          cacheKey: key,
          result: {
            text: hit.text,
            type: hit.type,
            confidence: hit.confidence,
            ...(hit.expr ? { expr: hit.expr } : {}),
            ...(hit.literal ? { literal: hit.literal } : {}),
            ...(hit.meaning ? { meaning: hit.meaning } : {}),
            ...(hit.examples?.length ? { examples: hit.examples } : {}),
          },
        });
        return;
      }
    }

    settings = await d.ensureModel(settings);
    const chosen = providerModel(settings);
    // An overloaded model (free tiers) hands over to the next one the connection check found.
    // A model whose daily quota ran out goes to the back until the quota resets.
    const queue = withoutExhausted(
      [chosen, ...(settings.fallbackModels[settings.provider] ?? []).filter((m) => m && m !== chosen)],
      await d.exhausted(settings.provider),
    );
    const secrets = await d.loadSecrets();
    let model = chosen;
    let parser = new ResponseParser();
    let streamed = false;
    for (let i = 0; i < queue.length; i++) {
      model = queue[i]!;
      const last = i === queue.length - 1;
      const provider = await d.createProvider(
        { ...settings, models: { ...settings.models, [settings.provider]: model } },
        secrets,
      );
      if (i === 0) emit({ type: 'meta', reqId: 0, cacheKey: key, cached: false, model });
      parser = new ResponseParser();
      try {
        await withRetries(
          async () => {
            try {
              for await (const chunk of withFirstTokenTimeout(
                (s) => provider.explain(req, s),
                signal,
                d.firstTokenMs,
              )) {
                streamed = true;
                const visible = parser.push(chunk);
                const fields = parser.takeFields();
                if (fields) emit({ type: 'fields', reqId: 0, ...fields });
                if (visible) emit({ type: 'chunk', reqId: 0, text: visible });
              }
            } catch (err) {
              // Retries happen only before anything was shown; once text streams, errors surface.
              if (streamed && err instanceof ProviderError) err.final = true;
              throw err;
            }
          },
          {
            ...d.retry,
            // With another model waiting, move on quickly instead of backing off.
            retries: last ? d.retry.retries : 0,
            signal,
            onRetry: (attempt, delayMs) => emit({ type: 'retrying', reqId: 0, attempt, delayMs }),
          },
        );
        break;
      } catch (err) {
        if (err instanceof ProviderError && err.code === 'day-limit') {
          await d.markExhausted(settings.provider, model, err.retryAfter).catch(() => {});
        }
        const overloaded =
          err instanceof ProviderError &&
          !streamed &&
          (err.code === 'server' || err.code === 'rate-limit' || err.code === 'day-limit');
        if (!overloaded || last || signal.aborted) throw err;
      }
    }
    if (signal.aborted) return;

    const result = parser.finish();
    if (!result.text && !result.meaning) throw new ProviderError('empty', 'empty explanation');
    await d.putCached(key, result, model, settings.cacheMaxMB * 1024 * 1024).catch(() => {});
    emit({ type: 'done', reqId: 0, cacheKey: key, result });
  }
}
