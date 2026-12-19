import type { OutLang, ProviderId } from '../storage/settings';
import type { MediaInfo } from '../subtitles/types';

export type ExplainType =
  'slang' | 'idiom' | 'wordplay' | 'reference' | 'character' | 'grammar' | 'literal' | 'other';

export const EXPLAIN_TYPES: readonly ExplainType[] = [
  'slang',
  'idiom',
  'wordplay',
  'reference',
  'character',
  'grammar',
  'literal',
  'other',
];

export type Confidence = 'high' | 'medium' | 'low';
export type ExplainMode = 'short' | 'detailed';

export interface TranscriptLine {
  id: number;
  speaker?: string;
  text: string;
}

export interface ExplainRequest {
  media: MediaInfo;
  transcriptHash: string;
  /** Already cut to the token budget. Sound/music cues are included as context. */
  transcript: TranscriptLine[];
  target: { cueId: number; focusText?: string };
  prev: number[];
  next: number[];
  outLang: OutLang;
  mode: ExplainMode;
  onlyPast: boolean;
  /** Where the target line is in the video, so the model knows how much the viewer has seen. */
  position?: { at: number; duration: number };
}

export interface ExplainResult {
  /** The explanation; empty when the phrase is simple and its meaning says it all. */
  text: string;
  type: ExplainType;
  confidence: Confidence;
  expr?: string;
  /** Word-for-word translation, only when it differs from the meaning (idioms, slang). */
  literal?: string;
  /** What the phrase really means in this scene, as a short natural translation. */
  meaning?: string;
  /** "Tell me more": short example sentences, each "English — translation". */
  examples?: string[];
}

export interface ModelInfo {
  id: string;
  label: string;
}

export interface ProviderConfig {
  id: ProviderId;
  apiKey: string;
  model: string;
  baseUrl?: string;
}

/** FR-A1. Network calls only from the background. */
export interface Provider {
  readonly id: ProviderId;
  explain(req: ExplainRequest, signal: AbortSignal): AsyncIterable<string>;
  listModels(signal?: AbortSignal): Promise<ModelInfo[]>;
}

export type ProviderErrorCode =
  | 'no-key'
  | 'bad-key'
  | 'rate-limit'
  /** 429 for the rest of the day: this model's daily free quota is used up; another model may answer. */
  | 'day-limit'
  | 'network'
  | 'timeout'
  | 'empty'
  | 'bad-response'
  | 'server'
  | 'blocked'
  | 'no-permission'
  /** 402: the account has no credits for a paid model. */
  | 'no-credits'
  /** The model id does not exist or is not available to this key. */
  | 'bad-model'
  | 'aborted';

export class ProviderError extends Error {
  constructor(
    readonly code: ProviderErrorCode,
    message: string,
    readonly status?: number,
    /** Seconds, from Retry-After or the API's retry hint. */
    readonly retryAfter?: number,
  ) {
    super(message);
    this.name = 'ProviderError';
  }

  /** Set once text has been shown: a retry would repeat it. */
  final = false;

  get retryable(): boolean {
    return !this.final && (this.code === 'rate-limit' || this.code === 'server');
  }
}
