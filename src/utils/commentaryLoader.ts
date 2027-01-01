import rawCommentary from '../data/julioCommentary.json';
import { CommentaryEntry, NotesMap } from '../types';

export const JULIO_COMMENTARY_ENTRIES: CommentaryEntry[] =
  rawCommentary as CommentaryEntry[];

export const JULIO_COMMENTARY_STATS = {
  totalEntries: JULIO_COMMENTARY_ENTRIES.length,
  totalBooks: new Set(JULIO_COMMENTARY_ENTRIES.map((e) => e.bookId)).size,
};

// Pre-index by `${bookId}-${chapter}` for instant O(1) lookup in BibleReader
const byChapter = new Map<string, CommentaryEntry[]>();
for (const entry of JULIO_COMMENTARY_ENTRIES) {
  const key = `${entry.bookId}-${entry.chapter}`;
  const list = byChapter.get(key);
  if (list) {
    list.push(entry);
  } else {
    byChapter.set(key, [entry]);
  }
}

export function getChapterCommentaries(
  bookId: number,
  chapter: number
): CommentaryEntry[] {
  return byChapter.get(`${bookId}-${chapter}`) || [];
}

/**
 * Returns commentary entries whose startVerse matches `verse`
 * (or optionally any commentary covering the range `startVerse..endVerse`).
 */
export function getVerseStartCommentaries(
  bookId: number,
  chapter: number,
  verse: number
): CommentaryEntry[] {
  const list = getChapterCommentaries(bookId, chapter);
  return list.filter((e) => e.startVerse === verse);
}

export function getVerseRangeCommentaries(
  bookId: number,
  chapter: number,
  verse: number
): CommentaryEntry[] {
  const list = getChapterCommentaries(bookId, chapter);
  return list.filter((e) => verse >= e.startVerse && verse <= e.endVerse);
}

/**
 * Combines the built-in Comentario Bíblico Julio Martínez with all personal
 * notes written across synced devices into a single canonical JSON export.
 */
export function buildCombinedCommentaryJson(notes: NotesMap): string {
  const personalEntries: CommentaryEntry[] = [];

  for (const [key, note] of Object.entries(notes)) {
    if (!note || note.deleted || !note.text.trim()) continue;
    const match = key.match(/^(\d+)-(\d+):(\d+)$/);
    if (!match) continue;
    const bookId = Number(match[1]);
    const chapter = Number(match[2]);
    const verse = Number(match[3]);
    personalEntries.push({
      id: `note-${key}`,
      verseKey: key,
      bookId,
      chapter,
      startVerse: verse,
      endVerse: verse,
      reference: note.reference || key,
      title: 'Nota personal',
      source: 'Notas sincronizadas',
      text: note.text.trim(),
    });
  }

  const combined = [...JULIO_COMMENTARY_ENTRIES, ...personalEntries].sort(
    (a, b) =>
      a.bookId - b.bookId ||
      a.chapter - b.chapter ||
      a.startVerse - b.startVerse
  );

  return JSON.stringify(
    {
      name: 'Comentario Bíblico Julio Martínez (Completo)',
      exportedAt: new Date().toISOString(),
      builtInCount: JULIO_COMMENTARY_ENTRIES.length,
      personalNotesCount: personalEntries.length,
      entries: combined,
    },
    null,
    2
  );
}
