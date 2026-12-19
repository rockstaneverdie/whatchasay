import type { ExplainRequest, ExplainResult, ProviderErrorCode } from '../../core/ai/types';
import { EXPLAIN_PORT, type ExplainServerMsg } from '../../core/messaging/types';

export interface DemoHandlers {
  onChunk: (text: string) => void;
  /** The quick translation, before the explanation. */
  onFields?: (f: { literal?: string; meaning?: string }) => void;
  onDone: (result: ExplainResult) => void;
  onError: (code: ProviderErrorCode | 'unknown', message: string) => void;
}

/**
 * Asks the background for an explanation through the same port a video page uses, so the demo
 * proves the whole chain (key, model, prompt, streaming). Returns a cancel function.
 */
export function explainOnce(req: ExplainRequest, h: DemoHandlers): () => void {
  const port = browser.runtime.connect({ name: EXPLAIN_PORT });
  let finished = false;
  port.onMessage.addListener((raw: unknown) => {
    const m = raw as ExplainServerMsg;
    if (m.type === 'chunk') h.onChunk(m.text);
    else if (m.type === 'fields') h.onFields?.(m);
    else if (m.type === 'done') {
      finished = true;
      h.onDone(m.result);
      port.disconnect();
    } else if (m.type === 'error') {
      finished = true;
      h.onError(m.code, m.message);
      port.disconnect();
    }
  });
  port.onDisconnect.addListener(() => {
    if (!finished) h.onError('network', 'background disconnected');
    finished = true;
  });
  port.postMessage({ type: 'start', reqId: 1, req: JSON.parse(JSON.stringify(req)) as ExplainRequest });
  return () => {
    if (finished) return;
    finished = true;
    try {
      port.postMessage({ type: 'cancel', reqId: 1 });
      port.disconnect();
    } catch {
      // Already gone.
    }
  };
}
