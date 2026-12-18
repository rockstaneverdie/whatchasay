import { errorFromFetch, errorFromResponse } from './http-errors';
import { buildSystemPrompt, buildUserMessage } from './prompt';
import { readSSE } from './sse';
import { ProviderError, type ExplainRequest, type ModelInfo, type Provider } from './types';

export interface AnthropicConfig {
  apiKey: string;
  model: string;
  baseUrl?: string;
  fetch?: typeof fetch;
}

interface AnthropicEvent {
  type?: string;
  delta?: { type?: string; text?: string; stop_reason?: string };
  error?: { type?: string; message?: string };
}

const VERSION = '2023-06-01';

/** FR-A4: Messages API with streaming. Calls come from the extension background, never a page. */
export class AnthropicProvider implements Provider {
  readonly id = 'anthropic' as const;
  private readonly fetch: typeof fetch;
  private readonly base: string;

  constructor(private readonly cfg: AnthropicConfig) {
    this.fetch = cfg.fetch ?? globalThis.fetch.bind(globalThis);
    this.base = (cfg.baseUrl ?? 'https://api.anthropic.com/v1').replace(/\/+$/, '');
  }

  private headers(): Record<string, string> {
    return {
      'content-type': 'application/json',
      'x-api-key': this.cfg.apiKey,
      'anthropic-version': VERSION,
      // Required for any call that carries an Origin header, which extension fetches do.
      'anthropic-dangerous-direct-browser-access': 'true',
    };
  }

  buildBody(req: ExplainRequest): unknown {
    return {
      model: this.cfg.model,
      max_tokens: req.mode === 'detailed' ? 700 : 350,
      stream: true,
      system: buildSystemPrompt(req.level, req.outLang),
      messages: [{ role: 'user', content: buildUserMessage(req) }],
    };
  }

  async *explain(req: ExplainRequest, signal: AbortSignal): AsyncGenerator<string> {
    if (!this.cfg.apiKey) throw new ProviderError('no-key', 'no Anthropic API key');
    if (!this.cfg.model) throw new ProviderError('bad-model', 'no model selected');
    let res: Response;
    try {
      res = await this.fetch(`${this.base}/messages`, {
        method: 'POST',
        headers: this.headers(),
        body: JSON.stringify(this.buildBody(req)),
        signal,
      });
    } catch (e) {
      throw errorFromFetch(e, signal);
    }
    if (!res.ok) throw await errorFromResponse(res);
    if (!res.body) throw new ProviderError('empty', 'no response body');
    let produced = false;
    try {
      for await (const ev of readSSE(res.body, signal)) {
        let data: AnthropicEvent;
        try {
          data = JSON.parse(ev.data) as AnthropicEvent;
        } catch {
          throw new ProviderError('bad-response', 'malformed stream chunk');
        }
        if (data.type === 'error') {
          const overloaded = data.error?.type === 'overloaded_error';
          throw new ProviderError(
            overloaded ? 'server' : 'bad-response',
            data.error?.message ?? 'stream error',
          );
        }
        if (data.type === 'content_block_delta' && data.delta?.type === 'text_delta' && data.delta.text) {
          produced = true;
          yield data.delta.text;
        }
        if (data.type === 'message_stop') break;
      }
    } catch (e) {
      if (e instanceof ProviderError) throw e;
      throw errorFromFetch(e, signal);
    }
    if (!produced) throw new ProviderError('empty', 'no text');
  }

  async listModels(signal?: AbortSignal): Promise<ModelInfo[]> {
    if (!this.cfg.apiKey) throw new ProviderError('no-key', 'no Anthropic API key');
    const s = signal ?? new AbortController().signal;
    const out: ModelInfo[] = [];
    let after: string | undefined;
    do {
      let res: Response;
      try {
        const q = `limit=1000${after ? `&after_id=${encodeURIComponent(after)}` : ''}`;
        res = await this.fetch(`${this.base}/models?${q}`, { headers: this.headers(), signal: s });
      } catch (e) {
        throw errorFromFetch(e, s);
      }
      if (!res.ok) throw await errorFromResponse(res);
      const body = (await res.json()) as {
        data?: { id: string; display_name?: string }[];
        has_more?: boolean;
        last_id?: string;
      };
      for (const m of body.data ?? []) out.push({ id: m.id, label: m.display_name ?? m.id });
      after = body.has_more ? body.last_id : undefined;
    } while (after);
    return out;
  }
}
