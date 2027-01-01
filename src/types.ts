export type SectionKey = 'at' | 'nt' | 'psalm' | 'proverb';

export type BibleVersion = 'RV1960' | 'NTV';

export type ReaderTheme = 'paper' | 'sepia' | 'night';

export type AIProviderId = 'gemini' | 'deepseek' | 'openai' | 'groq' | 'claude';

export interface ReadingDay {
  day: number;
  sheetDate: string;
  at: string;
  atChapters: number;
  nt: string;
  ntChapters: number;
  psalm: string;
  proverb: string;
}

export interface ReadingPlan {
  id: string;
  name: string;
  description: string;
  createdAt: string;
  isBuiltIn?: boolean;
  provider?: AIProviderId;
  sectionLabels?: Partial<Record<SectionKey, string>>;
  days: ReadingDay[];
}

export interface AIProposal {
  planName: string;
  description: string;
  explanation: string;
  days: ReadingDay[];
  provider: AIProviderId;
}

/** Maps chapterKey (e.g. "nt:40-1") -> completed boolean */
export type DayChapterMap = Record<string, boolean>;

export type ProgressMap = Record<number, DayChapterMap>;

export type ProgressByPlan = Record<string, ProgressMap>;

export interface AppSettings {
  startDate: string; // YYYY-MM-DD
  version: BibleVersion;
  readerTheme: ReaderTheme;
  fontSize: number; // px, e.g. 18
  activePlanId: string;
  aiProvider: AIProviderId;
  aiKeys: Partial<Record<AIProviderId, string>>;
  showCommentary?: boolean;
}

export interface ChapterRef {
  bookId: number;
  bookName: string;
  chapter: number;
  label: string;
}

export interface DayChapterItem extends ChapterRef {
  key: string; // `${section}:${bookId}-${chapter}`
  section: SectionKey;
  indexInSection: number;
}

export interface Verse {
  pk: number;
  verse: number;
  text: string;
}

export interface ReaderTarget {
  day: number;
  section: SectionKey;
  sectionTitle: string;
  passageRef: string;
  initialChapterIndex?: number;
  freeReading?: boolean;
  initialVerse?: number;
}

export type GoogleDriveSyncStatus =
  | 'disconnected'
  | 'idle'
  | 'syncing'
  | 'synced'
  | 'error';

export interface GoogleDriveSyncState {
  connected: boolean;
  email?: string;
  displayName?: string;
  clientId: string;
  autoSync: boolean;
  lastSyncedAt?: string;
  status: GoogleDriveSyncStatus;
  error?: string | null;
}

/** Maps planId -> day -> chapterKey -> epoch ms when chapter was last toggled */
export type SyncChapterTimestamps = Record<
  string,
  Record<number, Record<string, number>>
>;

export interface SyncableSettings {
  startDate: string;
  version: BibleVersion;
  readerTheme: ReaderTheme;
  fontSize: number;
  activePlanId: string;
  aiProvider: AIProviderId;
  updatedAt?: string;
}

export type HighlightColor = 'yellow' | 'green' | 'blue' | 'pink' | 'orange';

export interface VerseHighlight {
  /** null acts as a tombstone so deletions sync across devices */
  color: HighlightColor | null;
  updatedAt: number; // epoch ms
  reference?: string; // e.g. "Juan 3:16"
}

export interface VerseNote {
  text: string;
  updatedAt: number; // epoch ms
  deleted?: boolean; // tombstone for multi-device sync
  reference?: string; // e.g. "Juan 3:16"
  verseText?: string; // snippet preview for lists/backups
}

/** Key format: `${bookId}-${chapter}:${verse}` */
export type HighlightsMap = Record<string, VerseHighlight>;
export type NotesMap = Record<string, VerseNote>;

export interface CommentaryEntry {
  id: string;
  verseKey: string;
  bookId: number;
  chapter: number;
  startVerse: number;
  endVerse: number;
  reference: string;
  title: string;
  source: string;
  text: string;
}

export interface CloudSyncPayload {
  schemaVersion: 1;
  updatedAt: string;
  deviceId: string;
  progressByPlan: ProgressByPlan;
  chapterUpdatedAt: SyncChapterTimestamps;
  customPlans: ReadingPlan[];
  settings: SyncableSettings;
  highlights?: HighlightsMap;
  notes?: NotesMap;
}
