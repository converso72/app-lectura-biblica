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
}
