import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { MediaInfo, Track } from '../subtitles/types';
import type { ExplainType, Confidence } from '../ai/types';

export interface LibraryEntry {
  /** TZ 6.2: hash(origin + pathname + page title). */
  mediaKey: string;
  trackId: string;
  offsetMs: number;
  mediaInfo: MediaInfo;
  label: string;
  createdAt: number;
  updatedAt: number;
}

export interface TrackRecord {
  id: string;
  track: Track;
  /** FR-M3: what the user said this track is, reused when it is loaded elsewhere. */
  mediaInfo: MediaInfo;
  updatedAt: number;
}

export interface CachedExplanation {
  key: string;
  text: string;
  type: ExplainType;
  confidence: Confidence;
  expr?: string;
  literal?: string;
  meaning?: string;
  examples?: string[];
  model: string;
  createdAt: number;
  lastAccess: number;
  /** Approximate bytes, for the LRU limit. */
  size: number;
  /** 👎: never served again (FR-K3). */
  bad?: boolean;
}

/** Spaced-repetition state (SM-2 family, see core/storage/review.ts). */
export interface SrsState {
  /** Epoch ms when the phrase is next due. */
  due: number;
  /** Days until the next review after the last one. */
  interval: number;
  ease: number;
  reps: number;
  lapses: number;
  lastReview?: number;
}

export interface SavedPhrase {
  id?: number;
  phrase: string;
  cueText: string;
  explanation: string;
  /** The short translation in context (prompt v6 on); older phrases have only the explanation. */
  meaning?: string;
  literal?: string;
  examples?: string[];
  type: ExplainType;
  show: string;
  time: number;
  createdAt: number;
  /** Where the scene is: the page, with a time marker added when it is opened. */
  pageUrl?: string;
  mediaKey?: string;
  /** Set from version 2 on; the upgrade adds it to older phrases. */
  srs?: SrsState;
}

export interface Feedback {
  key: string;
  value: 'up' | 'down';
  createdAt: number;
}

interface SubtextDB extends DBSchema {
  library: { key: string; value: LibraryEntry; indexes: { byTrack: string } };
  tracks: { key: string; value: TrackRecord };
  explanations: { key: string; value: CachedExplanation; indexes: { byLastAccess: number } };
  phrases: { key: number; value: SavedPhrase; indexes: { byCreatedAt: number; byDue: number } };
  feedback: { key: string; value: Feedback };
}

export type DB = IDBPDatabase<SubtextDB>;

let dbPromise: Promise<DB> | null = null;

/** A phrase nobody has reviewed yet: due at once, so the first review can follow the episode. */
export function newSrs(createdAt: number): SrsState {
  return { due: createdAt, interval: 0, ease: 2.5, reps: 0, lapses: 0 };
}

export function getDb(name = 'subtext'): Promise<DB> {
  dbPromise ??= openDB<SubtextDB>(name, 2, {
    upgrade(db, oldVersion, _newVersion, tx) {
      if (oldVersion < 1) {
        db.createObjectStore('library', { keyPath: 'mediaKey' }).createIndex('byTrack', 'trackId');
        db.createObjectStore('tracks', { keyPath: 'id' });
        db.createObjectStore('explanations', { keyPath: 'key' }).createIndex('byLastAccess', 'lastAccess');
        db.createObjectStore('phrases', { keyPath: 'id', autoIncrement: true }).createIndex(
          'byCreatedAt',
          'createdAt',
        );
        db.createObjectStore('feedback', { keyPath: 'key' });
      }
      if (oldVersion < 2) {
        // v2: spaced repetition. Older phrases become due now.
        const phrases = tx.objectStore('phrases');
        phrases.createIndex('byDue', 'srs.due');
        // Only IDB requests are awaited, so the upgrade transaction stays active.
        void (async () => {
          let cursor = await phrases.openCursor();
          while (cursor) {
            if (!cursor.value.srs)
              await cursor.update({ ...cursor.value, srs: newSrs(cursor.value.createdAt) });
            cursor = await cursor.continue();
          }
        })();
      }
    },
  });
  return dbPromise;
}

/** Tests only: closes the connection so the database can be deleted. */
export async function resetDbForTests(): Promise<void> {
  const p = dbPromise;
  dbPromise = null;
  if (p) (await p).close();
}
