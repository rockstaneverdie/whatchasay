import type { ConnectionStatus, TestResult } from '../ai/connection';
import type { ExplainMode, ExplainRequest, ExplainResult, ModelInfo, ProviderErrorCode } from '../ai/types';
import type { PlayerState, RoutedKey } from '../player/key-router';
import type { OsDownload, OsResult, OsSearchParams } from '../sources/opensubtitles';
import type { SniffedSummary } from '../sources/sniff';
import type { CachedExplanation, LibraryEntry, SavedPhrase } from '../storage/idb';
import type { SubtitleFormat } from '../subtitles/parse';
import type { MediaInfo, Track } from '../subtitles/types';

/** content/popup/options → background, via runtime.sendMessage. */
export type BgRequest =
  | { type: 'library/get'; mediaKey: string }
  | { type: 'library/save'; mediaKey: string; track: Track; mediaInfo: MediaInfo }
  | { type: 'library/update'; mediaKey: string; offsetMs?: number; mediaInfo?: MediaInfo }
  | { type: 'library/track-info'; trackId: string }
  | { type: 'phrases/add'; phrase: Omit<SavedPhrase, 'id' | 'createdAt' | 'srs'> }
  | { type: 'phrases/exprs' }
  | { type: 'review/stats' }
  /** Subtitle sync by sound: a recorded clip of what is playing, transcribed by Gemini. */
  | { type: 'audio/transcribe'; audio: string; mime: string }
  | { type: 'feedback'; cacheKey: string; value: 'up' | 'down' }
  | { type: 'open-options'; section?: 'settings' | 'phrases' | 'review' }
  | { type: 'provider/status' }
  | { type: 'provider/models'; id?: string }
  | { type: 'provider/test'; id: string; model?: string; activate?: boolean }
  | { type: 'provider/oauth'; id: 'openrouter' }
  | { type: 'cache/stats' }
  | { type: 'cache/clear' }
  | { type: 'cache/export' }
  | { type: 'cache/import'; records: unknown }
  | { type: 'os/status' }
  | { type: 'os/search'; params: OsSearchParams }
  | { type: 'os/download'; fileId: number }
  | { type: 'os/login'; username: string; password: string }
  | { type: 'os/logout' }
  | { type: 'sniff/list' }
  | { type: 'sniff/fetch'; key: string }
  | { type: 'frames/state'; state: PlayerState }
  | { type: 'frames/get' }
  /** A player in an embedded frame asks what the tab's main page says about the film. */
  | { type: 'page/top-info' }
  | { type: 'hotkey/relay'; key: RoutedKey };

/** The frame of a tab that owns the active video, as other frames see it (FR-V5). */
export type RemotePlayer = PlayerState & { frameId: number };

/** Errors of source calls come back as data (codes match the AI provider errors). */
export type SourceFailure = {
  ok: false;
  code: ProviderErrorCode | 'unknown';
  message: string;
  retryAfter?: number;
};

export interface BgResponses {
  'library/get': { entry: LibraryEntry; track: Track } | null;
  'library/save': LibraryEntry;
  'library/update': null;
  'library/track-info': MediaInfo | null;
  'phrases/add': { id: number };
  /** Normalised saved expressions, for marking them in subtitles. */
  'phrases/exprs': string[];
  'review/stats': { total: number; due: number };
  'audio/transcribe':
    | { ok: true; segments: import('../ai/transcribe').HeardSegment[] }
    | { ok: false; code: ProviderErrorCode | 'unknown' | 'needs-gemini'; message: string };
  feedback: null;
  'open-options': null;
  'provider/status': ConnectionStatus;
  /** Errors come back as data so the options page can show the right message. */
  'provider/models':
    { ok: true; models: ModelInfo[] } | { ok: false; code: ProviderErrorCode | 'unknown'; message: string };
  'provider/test': TestResult;
  /** Sign-in that returns a key; the key is stored by the background and never sent back. */
  'provider/oauth': { ok: true } | { ok: false; code: 'cancelled' | 'failed'; message: string };
  'cache/stats': { entries: number; bytes: number };
  'cache/clear': null;
  'cache/export': CachedExplanation[];
  'cache/import': { imported: number };
  'os/status': { configured: boolean; loggedIn: boolean; user?: string };
  'os/search': { ok: true; results: OsResult[] } | SourceFailure;
  'os/download': ({ ok: true } & OsDownload) | SourceFailure;
  'os/login': { ok: true; user: string; allowedDownloads?: number } | SourceFailure;
  'os/logout': null;
  /** Subtitle files the page of the sender's tab loaded (FR-S8); `active` is false without the permission. */
  'sniff/list': { active: boolean; groups: SniffedSummary[] };
  'sniff/fetch': { ok: true; parts: string[]; failed: number; format: SubtitleFormat } | SourceFailure;
  'frames/state': null;
  'frames/get': RemotePlayer | null;
  'page/top-info': import('../../utils/page').PageInfo | null;
  'hotkey/relay': { delivered: boolean };
}

export type BgResponse<T extends BgRequest> = BgResponses[T['type']];

/** Wire wrapper so errors cross the boundary as data. */
export type Wire<T> = { ok: true; value: T } | { ok: false; error: string };

/** Messages are plain data. Svelte state proxies cannot be structured-cloned, so they are unwrapped here. */
function plain<T>(msg: T): T {
  try {
    return structuredClone(msg);
  } catch {
    return JSON.parse(JSON.stringify(msg)) as T;
  }
}

export async function sendBg<T extends BgRequest>(msg: T): Promise<BgResponse<T>> {
  const res = (await browser.runtime.sendMessage(plain(msg))) as Wire<BgResponse<T>> | undefined;
  if (!res) throw new Error(`[whatchasay] no response to ${msg.type}`);
  if (!res.ok) throw new Error(res.error);
  return res.value;
}

/** Explain port (TZ 6.7). */
export const EXPLAIN_PORT = 'subtext-explain';

export type ExplainClientMsg =
  { type: 'start'; reqId: number; req: ExplainRequest; force?: boolean } | { type: 'cancel'; reqId: number };

export type ExplainServerMsg =
  | { type: 'meta'; reqId: number; cacheKey: string; cached: boolean; model: string }
  | { type: 'chunk'; reqId: number; text: string }
  /** The quick translation (word for word, and the meaning here), before the explanation streams. */
  | { type: 'fields'; reqId: number; literal?: string; meaning?: string }
  | { type: 'done'; reqId: number; result: ExplainResult; cacheKey: string }
  | { type: 'retrying'; reqId: number; attempt: number; delayMs: number }
  | {
      type: 'error';
      reqId: number;
      code: ProviderErrorCode | 'unknown';
      message: string;
      retryAfter?: number;
    };

/** popup → content script of the active tab (all frames). */
export type TabRequest =
  | { type: 'ui/status' }
  | { type: 'ui/toggle-panel' }
  | { type: 'ui/load-file'; name: string; bytes: number[] }
  /** FR-V5: a hotkey pressed while the focus was in another frame of the tab. */
  | { type: 'ui/hotkey'; key: RoutedKey }
  /** FR-V5: broadcast to every frame when the frame with the video changes state. */
  | { type: 'ui/remote-state'; state: RemotePlayer | null }
  /** Sent to the top frame only: its title and description, for a player in an embedded frame. */
  | { type: 'ui/page-info' };

export interface TabStatus {
  hasVideo: boolean;
  trackLabel?: string;
  cues?: number;
  panelVisible: boolean;
  /** FR-V6: a player hides its <video> in a closed shadow root, so nothing can be shown. */
  closedPlayer?: boolean;
}

export type { ExplainMode };
