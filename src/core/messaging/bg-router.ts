import { connectionStatus, listModelsFor, testConnection } from '../ai/connection';
import { candidateModels, getProvider } from '../ai/catalog';
import { openRouterSignIn } from '../ai/oauth';
import { transcribeWithGemini } from '../ai/transcribe';
import { keyFor, loadSecrets } from '../storage/secrets';
import { ProviderError } from '../ai/types';
import * as cache from '../storage/cache';
import { getDb } from '../storage/idb';
import * as library from '../storage/library';
import { addPhrase } from '../storage/phrases';
import { reviewStats, savedExpressions } from '../storage/review';
import { osDownload, osLogin, osLogout, osSearch, osStatus } from '../sources/service';
import { sniffer } from '../sources/sniffer';
import { loadSettings } from '../storage/settings';
import { FrameRegistry } from './frames';
import type { BgRequest, BgResponse, BgResponses, Wire } from './types';

export const frames = new FrameRegistry();

/** The toolbar icon shows how many phrases are due for review. */
export async function updateBadge(): Promise<void> {
  try {
    const { due } = await reviewStats();
    await browser.action.setBadgeText({ text: due > 0 ? String(Math.min(due, 99)) : '' });
    await browser.action.setBadgeBackgroundColor({ color: '#ffe14a' });
    await browser.action.setBadgeTextColor?.({ color: '#0d0d0e' });
  } catch {
    // No action API in tests.
  }
}

// MV3 event pages are unloaded when idle; the registry survives in storage.session.
let framesLoaded: Promise<void> | null = null;
const framesReady = () =>
  (framesLoaded ??= (browser.storage.session?.get('frames') ?? Promise.resolve({} as Record<string, unknown>))
    .then((r) => frames.restore(r.frames))
    .catch(() => {}));
export const saveFrames = () => void browser.storage.session?.set({ frames: frames.dump() }).catch(() => {});

export interface Sender {
  tab?: { id?: number };
  frameId?: number;
}

/** Tells every frame of the tab where the active video is, so they can route hotkeys (FR-V5). */
function broadcastPlayer(tabId: number) {
  void browser.tabs
    .sendMessage(tabId, { type: 'ui/remote-state', state: frames.best(tabId) })
    .catch(() => {});
}

type Handlers = {
  [K in keyof BgResponses]: (msg: Extract<BgRequest, { type: K }>, sender: Sender) => Promise<BgResponses[K]>;
};

const maxCacheBytes = async () => (await loadSettings()).cacheMaxMB * 1024 * 1024;

export const handlers: Handlers = {
  'library/get': (m) => library.getForMedia(m.mediaKey),
  'library/save': (m) => library.saveForMedia(m.mediaKey, m.track, m.mediaInfo),
  'library/update': async (m) => {
    await library.updateEntry(m.mediaKey, {
      ...(m.offsetMs !== undefined ? { offsetMs: m.offsetMs } : {}),
      ...(m.mediaInfo ? { mediaInfo: m.mediaInfo } : {}),
    });
    return null;
  },
  'library/track-info': (m) => library.getTrackMediaInfo(m.trackId),
  'phrases/add': async (m) => {
    const id = await addPhrase(m.phrase);
    void updateBadge();
    return { id };
  },
  'phrases/exprs': () => savedExpressions(),
  'audio/transcribe': async (m) => {
    const [settings, secrets] = await Promise.all([loadSettings(), loadSecrets()]);
    const apiKey = keyFor(secrets, 'gemini');
    if (!apiKey) return { ok: false, code: 'needs-gemini', message: 'a Gemini key is needed to hear speech' };
    const known = [settings.models.gemini, ...(settings.fallbackModels.gemini ?? [])].filter(
      Boolean,
    ) as string[];
    const queue = known.length ? known : candidateModels(getProvider('gemini'), ['gemini-flash-latest']);
    let last: unknown = null;
    for (const model of queue.slice(0, 3)) {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(new ProviderError('timeout', 'no answer')), 45_000);
      try {
        return {
          ok: true,
          segments: await transcribeWithGemini(apiKey, model, m.audio, m.mime, ctrl.signal),
        };
      } catch (e) {
        last = e;
        if (
          !(e instanceof ProviderError) ||
          !['server', 'rate-limit', 'day-limit', 'timeout', 'bad-model'].includes(e.code)
        )
          break;
      } finally {
        clearTimeout(timer);
      }
    }
    const err = last instanceof ProviderError ? last : null;
    return {
      ok: false,
      code: err?.code ?? 'unknown',
      message: last instanceof Error ? last.message : String(last),
    };
  },
  'review/stats': async () => {
    void updateBadge();
    return reviewStats();
  },
  feedback: async (m) => {
    // Kept locally only, for judging prompt quality; 👎 also retires the cached answer.
    await (await getDb()).put('feedback', { key: m.cacheKey, value: m.value, createdAt: Date.now() });
    if (m.value === 'down') await cache.markBad(m.cacheKey);
    return null;
  },
  // A tab on the right section; runtime.openOptionsPage() ignores sections and, in Chrome under
  // automation, opens nothing at all.
  'open-options': async (m) => {
    const hash = m.section === 'phrases' ? 'phrases' : m.section === 'review' ? 'review' : 'ai';
    await browser.tabs.create({ url: browser.runtime.getURL(`/options.html#${hash}`) });
    return null;
  },
  'provider/status': () => connectionStatus(),
  'provider/test': (m) => testConnection(m.id, { model: m.model, activate: m.activate }),
  'provider/oauth': () => openRouterSignIn(),
  'provider/models': async (m) => {
    try {
      return { ok: true, models: await listModelsFor(m.id ?? (await loadSettings()).provider) };
    } catch (e) {
      const err = e instanceof ProviderError ? e : null;
      return { ok: false, code: err?.code ?? 'unknown', message: e instanceof Error ? e.message : String(e) };
    }
  },
  'cache/stats': () => cache.cacheStats(),
  'cache/clear': async () => {
    await cache.clearCache();
    return null;
  },
  'cache/export': () => cache.exportCache(),
  'cache/import': async (m) => ({ imported: await cache.importCache(m.records, await maxCacheBytes()) }),
  'os/status': () => osStatus(),
  'os/search': (m) => osSearch(m.params),
  'os/download': (m) => osDownload(m.fileId),
  'os/login': (m) => osLogin(m.username, m.password),
  'os/logout': () => osLogout(),
  'sniff/list': async (_m, sender) => ({
    active: sniffer.active,
    groups: sender.tab?.id !== undefined ? sniffer.store.list(sender.tab.id) : [],
  }),
  'frames/state': async (m, sender) => {
    const tabId = sender.tab?.id;
    if (tabId === undefined || sender.frameId === undefined) return null;
    await framesReady();
    frames.update(tabId, sender.frameId, m.state);
    saveFrames();
    broadcastPlayer(tabId);
    return null;
  },
  // Sent once by every content script when its document starts.
  'frames/get': async (_m, sender) => {
    await framesReady();
    const tabId = sender.tab?.id;
    if (tabId === undefined) return null;
    if (sender.frameId !== undefined && frames.documentStarted(tabId, sender.frameId)) {
      saveFrames();
      broadcastPlayer(tabId);
    }
    return frames.best(tabId);
  },
  'page/top-info': async (_m, sender) => {
    const tabId = sender.tab?.id;
    if (tabId === undefined) return null;
    try {
      const info = (await browser.tabs.sendMessage(tabId, { type: 'ui/page-info' }, { frameId: 0 })) as
        import('../../utils/page').PageInfo | undefined;
      return info ?? null;
    } catch {
      return null;
    }
  },
  'hotkey/relay': async (m, sender) => {
    await framesReady();
    const tabId = sender.tab?.id;
    const target = tabId !== undefined ? frames.best(tabId) : null;
    if (tabId === undefined || !target || target.frameId === sender.frameId) return { delivered: false };
    try {
      await browser.tabs.sendMessage(tabId, { type: 'ui/hotkey', key: m.key }, { frameId: target.frameId });
      return { delivered: true };
    } catch {
      // The frame went away (navigation); forget it and tell the others.
      frames.forget(tabId, target.frameId);
      saveFrames();
      broadcastPlayer(tabId);
      return { delivered: false };
    }
  },
  'sniff/fetch': async (m, sender) => {
    const tabId = sender.tab?.id;
    const group = tabId !== undefined ? sniffer.store.list(tabId).find((g) => g.key === m.key) : undefined;
    if (tabId === undefined || !group)
      return { ok: false, code: 'bad-response', message: 'unknown subtitle group' };
    const { parts, failed } = await sniffer.fetchGroup(tabId, m.key);
    if (parts.length === 0)
      return { ok: false, code: 'network', message: `could not fetch ${failed} file(s)` };
    return { ok: true, parts, failed, format: group.format };
  },
};

export async function route<T extends BgRequest>(msg: T, sender: Sender = {}): Promise<Wire<BgResponse<T>>> {
  const handler = handlers[msg?.type as keyof Handlers] as unknown as
    ((m: T, s: Sender) => Promise<BgResponse<T>>) | undefined;
  if (!handler) return { ok: false, error: `unknown message ${String(msg?.type)}` };
  try {
    return { ok: true, value: await handler(msg, sender) };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}
