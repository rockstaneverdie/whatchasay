import type { BgResponses } from '../core/messaging/types';
import type { OsResult, OsSearchParams } from '../core/sources/opensubtitles';
import type { SubtitleEncoding } from '../core/subtitles/decode';
import type { MediaInfo } from '../core/subtitles/types';
import type { ExplainTarget } from './state.svelte';

/** What the UI may ask the content-script controller to do. */
export interface OverlayActions {
  /** Opens the file chooser; must be called from a user gesture. */
  pickFile(): void;
  loadFile(file: File): void;
  setEncoding(enc: SubtitleEncoding | 'auto'): void;
  seekToCue(index: number): void;
  togglePanel(): void;
  setCompact(mode: 'auto' | 'on' | 'off'): void;
  setLayout(layout: 'bottom' | 'side'): void;
  setPanelWidth(pct: number, persist: boolean): void;
  saveMediaInfo(info: MediaInfo): void;
  selectVideo(index: number): void;
  importPageTrack(index: number): void;
  nudgeOffset(deltaMs: number): void;
  /** Records a few seconds of the sound and aligns the subtitles to the speech (Gemini). */
  syncByAudio(): void;
  openSettings(): void;
  /** FR-V10: fullscreen on the player container so the subtitles stay visible. User gesture only. */
  toggleFullscreen(): void;
  dismissToast(): void;

  /** M4: OpenSubtitles search dialog and page-loaded subtitle files. */
  openSearch(): void;
  osSearch(params: OsSearchParams): Promise<BgResponses['os/search']>;
  osLoad(result: OsResult): Promise<void>;
  refreshSniffed(): void;
  importSniffed(key: string): void;

  explain(target: ExplainTarget): void;
  closeCard(resume: boolean): void;
  explainMore(): void;
  refreshCard(): void;
  repeatCue(index: number): void;
  saveCard(): void;
  copyCard(): void;
  rateCard(value: 'up' | 'down'): void;
  retryCard(): void;
}
