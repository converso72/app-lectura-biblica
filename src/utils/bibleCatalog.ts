import { ReadingDay, SectionKey } from '../types';
import { parsePassageRef } from './bibleParser';

export interface BibleBookMeta {
  id: number;
  name: string;
  aliases: string[];
  chapters: number;
  testament: 'OT' | 'NT';
}

export const BIBLE_BOOKS: BibleBookMeta[] = [
  { id: 1, name: 'Génesis', aliases: ['genesis'], chapters: 50, testament: 'OT' },
  { id: 2, name: 'Éxodo', aliases: ['exodo'], chapters: 40, testament: 'OT' },
  { id: 3, name: 'Levítico', aliases: ['levitico'], chapters: 27, testament: 'OT' },
  { id: 4, name: 'Números', aliases: ['numeros'], chapters: 36, testament: 'OT' },
  { id: 5, name: 'Deuteronomio', aliases: [], chapters: 34, testament: 'OT' },
  { id: 6, name: 'Josué', aliases: ['josue'], chapters: 24, testament: 'OT' },
  { id: 7, name: 'Jueces', aliases: [], chapters: 21, testament: 'OT' },
  { id: 8, name: 'Rut', aliases: [], chapters: 4, testament: 'OT' },
  { id: 9, name: '1 Samuel', aliases: [], chapters: 31, testament: 'OT' },
  { id: 10, name: '2 Samuel', aliases: [], chapters: 24, testament: 'OT' },
  { id: 11, name: '1 Reyes', aliases: [], chapters: 22, testament: 'OT' },
  { id: 12, name: '2 Reyes', aliases: [], chapters: 25, testament: 'OT' },
  { id: 13, name: '1 Crónicas', aliases: ['1 cronicas'], chapters: 29, testament: 'OT' },
  { id: 14, name: '2 Crónicas', aliases: ['2 cronicas'], chapters: 36, testament: 'OT' },
  { id: 15, name: 'Esdras', aliases: [], chapters: 10, testament: 'OT' },
  { id: 16, name: 'Nehemías', aliases: ['nehemias'], chapters: 13, testament: 'OT' },
  { id: 17, name: 'Ester', aliases: [], chapters: 10, testament: 'OT' },
  { id: 18, name: 'Job', aliases: [], chapters: 42, testament: 'OT' },
  { id: 19, name: 'Salmo', aliases: ['salmos'], chapters: 150, testament: 'OT' },
  { id: 20, name: 'Proverbios', aliases: ['proverbio'], chapters: 31, testament: 'OT' },
  { id: 21, name: 'Eclesiastés', aliases: ['eclesiastes'], chapters: 12, testament: 'OT' },
  { id: 22, name: 'Cantares', aliases: ['cantar de los cantares'], chapters: 8, testament: 'OT' },
  { id: 23, name: 'Isaías', aliases: ['isaias'], chapters: 66, testament: 'OT' },
  { id: 24, name: 'Jeremías', aliases: ['jeremias'], chapters: 52, testament: 'OT' },
  { id: 25, name: 'Lamentaciones', aliases: [], chapters: 5, testament: 'OT' },
  { id: 26, name: 'Ezequiel', aliases: [], chapters: 48, testament: 'OT' },
  { id: 27, name: 'Daniel', aliases: [], chapters: 12, testament: 'OT' },
  { id: 28, name: 'Oseas', aliases: [], chapters: 14, testament: 'OT' },
  { id: 29, name: 'Joel', aliases: [], chapters: 3, testament: 'OT' },
  { id: 30, name: 'Amós', aliases: ['amos'], chapters: 9, testament: 'OT' },
  { id: 31, name: 'Abdías', aliases: ['abdias'], chapters: 1, testament: 'OT' },
  { id: 32, name: 'Jonás', aliases: ['jonas'], chapters: 4, testament: 'OT' },
  { id: 33, name: 'Miqueas', aliases: [], chapters: 7, testament: 'OT' },
  { id: 34, name: 'Nahúm', aliases: ['nahum'], chapters: 3, testament: 'OT' },
  { id: 35, name: 'Habacuc', aliases: [], chapters: 3, testament: 'OT' },
  { id: 36, name: 'Sofonías', aliases: ['sofonias'], chapters: 3, testament: 'OT' },
  { id: 37, name: 'Hageo', aliases: [], chapters: 2, testament: 'OT' },
  { id: 38, name: 'Zacarías', aliases: ['zacarias'], chapters: 14, testament: 'OT' },
  { id: 39, name: 'Malaquías', aliases: ['malaquias'], chapters: 4, testament: 'OT' },
  { id: 40, name: 'Mateo', aliases: [], chapters: 28, testament: 'NT' },
  { id: 41, name: 'Marcos', aliases: [], chapters: 16, testament: 'NT' },
  { id: 42, name: 'Lucas', aliases: [], chapters: 24, testament: 'NT' },
  { id: 43, name: 'Juan', aliases: [], chapters: 21, testament: 'NT' },
  { id: 44, name: 'Hechos', aliases: ['hechos de los apostoles'], chapters: 28, testament: 'NT' },
  { id: 45, name: 'Romanos', aliases: [], chapters: 16, testament: 'NT' },
  { id: 46, name: '1 Corintios', aliases: [], chapters: 16, testament: 'NT' },
  { id: 47, name: '2 Corintios', aliases: [], chapters: 13, testament: 'NT' },
  { id: 48, name: 'Gálatas', aliases: ['galatas'], chapters: 6, testament: 'NT' },
  { id: 49, name: 'Efesios', aliases: [], chapters: 6, testament: 'NT' },
  { id: 50, name: 'Filipenses', aliases: [], chapters: 4, testament: 'NT' },
  { id: 51, name: 'Colosenses', aliases: [], chapters: 4, testament: 'NT' },
  { id: 52, name: '1 Tesalonicenses', aliases: [], chapters: 5, testament: 'NT' },
  { id: 53, name: '2 Tesalonicenses', aliases: [], chapters: 3, testament: 'NT' },
  { id: 54, name: '1 Timoteo', aliases: [], chapters: 6, testament: 'NT' },
  { id: 55, name: '2 Timoteo', aliases: [], chapters: 4, testament: 'NT' },
  { id: 56, name: 'Tito', aliases: [], chapters: 3, testament: 'NT' },
  { id: 57, name: 'Filemón', aliases: ['filemon'], chapters: 1, testament: 'NT' },
  { id: 58, name: 'Hebreos', aliases: [], chapters: 13, testament: 'NT' },
  { id: 59, name: 'Santiago', aliases: [], chapters: 5, testament: 'NT' },
  { id: 60, name: '1 Pedro', aliases: [], chapters: 5, testament: 'NT' },
  { id: 61, name: '2 Pedro', aliases: [], chapters: 3, testament: 'NT' },
  { id: 62, name: '1 Juan', aliases: [], chapters: 5, testament: 'NT' },
  { id: 63, name: '2 Juan', aliases: [], chapters: 1, testament: 'NT' },
  { id: 64, name: '3 Juan', aliases: [], chapters: 1, testament: 'NT' },
  { id: 65, name: 'Judas', aliases: [], chapters: 1, testament: 'NT' },
  { id: 66, name: 'Apocalipsis', aliases: [], chapters: 22, testament: 'NT' },
];

export interface CatalogChapter {
  bookId: number;
  bookName: string;
  chapter: number;
}

export interface PlanTrackBlueprint {
  slot: SectionKey;
  items: string[];
  times?: number;
  fillDaily?: boolean;
  chaptersPerDay?: number;
}

export interface PlanBlueprint {
  planName: string;
  description: string;
  explanation: string;
  totalDays: number;
  tracks: PlanTrackBlueprint[];
}

function normalizeToken(s: string): string {
  return s
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function expandBookIds(ids: number[]): CatalogChapter[] {
  const out: CatalogChapter[] = [];
  for (const id of ids) {
    const book = BIBLE_BOOKS.find((b) => b.id === id);
    if (!book) continue;
    for (let ch = 1; ch <= book.chapters; ch++) {
      out.push({ bookId: book.id, bookName: book.name, chapter: ch });
    }
  }
  return out;
}

const MACRO_GROUPS: Record<string, () => number[]> = {
  ALL_BIBLE: () => BIBLE_BOOKS.map((b) => b.id),
  ALL_OT: () => BIBLE_BOOKS.filter((b) => b.testament === 'OT').map((b) => b.id),
  ALL_OT_NO_PSALM_PROV: () =>
    BIBLE_BOOKS.filter((b) => b.testament === 'OT' && b.id !== 19 && b.id !== 20).map(
      (b) => b.id
    ),
  ALL_OT_NO_PSALM: () =>
    BIBLE_BOOKS.filter((b) => b.testament === 'OT' && b.id !== 19).map((b) => b.id),
  ALL_OT_NO_PROV: () =>
    BIBLE_BOOKS.filter((b) => b.testament === 'OT' && b.id !== 20).map((b) => b.id),
  PENTATEUCH: () => [1, 2, 3, 4, 5],
  HISTORICAL_OT: () => [6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17],
  WISDOM: () => [18, 19, 20, 21, 22],
  PROPHETS: () =>
    BIBLE_BOOKS.filter((b) => b.id >= 23 && b.id <= 39).map((b) => b.id),
  MAJOR_PROPHETS: () => [23, 24, 25, 26, 27],
  MINOR_PROPHETS: () =>
    BIBLE_BOOKS.filter((b) => b.id >= 28 && b.id <= 39).map((b) => b.id),
  ALL_NT: () => BIBLE_BOOKS.filter((b) => b.testament === 'NT').map((b) => b.id),
  GOSPELS: () => [40, 41, 42, 43],
  GOSPELS_ACTS: () => [40, 41, 42, 43, 44],
  EPISTLES: () =>
    BIBLE_BOOKS.filter((b) => b.id >= 45 && b.id <= 65).map((b) => b.id),
  PAULINE: () =>
    BIBLE_BOOKS.filter((b) => b.id >= 45 && b.id <= 57).map((b) => b.id),
};

export function expandTrackItems(items: string[]): CatalogChapter[] {
  const result: CatalogChapter[] = [];

  for (const rawItem of items) {
    const trimmed = rawItem.trim();
    if (!trimmed) continue;

    // 1. Check macro group
    const upper = trimmed.toUpperCase().replace(/\s+/g, '_');
    if (MACRO_GROUPS[upper]) {
      result.push(...expandBookIds(MACRO_GROUPS[upper]()));
      continue;
    }

    // 2. Check whole book name (e.g. "Génesis", "Salmos", "1 Juan")
    const norm = normalizeToken(trimmed);
    const matchedBook = BIBLE_BOOKS.find(
      (b) =>
        normalizeToken(b.name) === norm ||
        b.aliases.some((al) => normalizeToken(al) === norm)
    );
    if (matchedBook) {
      result.push(...expandBookIds([matchedBook.id]));
      continue;
    }

    // 3. Check book range like "Génesis - Deuteronomio" or "Mateo-Juan"
    const bookRangeMatch = trimmed.match(/^([A-Za-zÁÉÍÓÚáéíóúñÑ0-9\s]+?)\s*-\s*([A-Za-zÁÉÍÓÚáéíóúñÑ0-9\s]+)$/);
    if (bookRangeMatch && !/\d+$/.test(bookRangeMatch[1].trim())) {
      const startNorm = normalizeToken(bookRangeMatch[1]);
      const endNorm = normalizeToken(bookRangeMatch[2]);
      const startBook = BIBLE_BOOKS.find(
        (b) =>
          normalizeToken(b.name) === startNorm ||
          b.aliases.some((al) => normalizeToken(al) === startNorm)
      );
      const endBook = BIBLE_BOOKS.find(
        (b) =>
          normalizeToken(b.name) === endNorm ||
          b.aliases.some((al) => normalizeToken(al) === endNorm)
      );
      if (startBook && endBook && startBook.id <= endBook.id) {
        const ids: number[] = [];
        for (let id = startBook.id; id <= endBook.id; id++) ids.push(id);
        result.push(...expandBookIds(ids));
        continue;
      }
    }

    // 4. Parse explicit chapter ref(s) like "Salmo 1-30", "Juan 14-17; Romanos 8"
    const parsed = parsePassageRef(trimmed);
    for (const p of parsed) {
      const meta = BIBLE_BOOKS.find((b) => b.id === p.bookId);
      const validCh = meta ? Math.min(Math.max(1, p.chapter), meta.chapters) : p.chapter;
      result.push({
        bookId: p.bookId,
        bookName: meta ? meta.name : p.bookName,
        chapter: validCh,
      });
    }
  }

  return result;
}

/**
 * Formats a list of chapters for a single day into clean Spanish refs,
 * e.g. "Génesis 49-50; Éxodo 1"
 */
export function formatChapterSequence(chapters: CatalogChapter[]): string {
  if (chapters.length === 0) return '';

  const groups: { bookId: number; bookName: string; start: number; end: number }[] = [];

  for (const ch of chapters) {
    const last = groups[groups.length - 1];
    if (last && last.bookId === ch.bookId && ch.chapter === last.end + 1) {
      last.end = ch.chapter;
    } else if (last && last.bookId === ch.bookId && ch.chapter === last.end) {
      // ignore duplicate adjacent chapter
    } else {
      groups.push({
        bookId: ch.bookId,
        bookName: ch.bookName,
        start: ch.chapter,
        end: ch.chapter,
      });
    }
  }

  return groups
    .map((g) =>
      g.start === g.end ? `${g.bookName} ${g.start}` : `${g.bookName} ${g.start}-${g.end}`
    )
    .join('; ');
}

/**
 * Compiles a lightweight AI blueprint into all N ReadingDays deterministically.
 */
export function compileBlueprintToDays(blueprint: PlanBlueprint): ReadingDay[] {
  const totalDays = Math.min(365, Math.max(1, Math.round(blueprint.totalDays || 30)));

  const dayBuckets: Record<SectionKey, CatalogChapter[][]> = {
    at: Array.from({ length: totalDays }, () => []),
    nt: Array.from({ length: totalDays }, () => []),
    psalm: Array.from({ length: totalDays }, () => []),
    proverb: Array.from({ length: totalDays }, () => []),
  };

  for (const track of blueprint.tracks || []) {
    const slot: SectionKey = ['at', 'nt', 'psalm', 'proverb'].includes(track.slot)
      ? track.slot
      : 'nt';
    const base = expandTrackItems(track.items || []);
    if (base.length === 0) continue;

    if (track.fillDaily) {
      const perDay = Math.max(1, Math.round(track.chaptersPerDay || 1));
      let cursor = 0;
      for (let d = 0; d < totalDays; d++) {
        for (let k = 0; k < perDay; k++) {
          dayBuckets[slot][d].push(base[cursor % base.length]);
          cursor++;
        }
      }
    } else {
      const times = Number(track.times) > 0 ? Number(track.times) : 1;
      const targetLen = Math.max(1, Math.round(base.length * times));
      const sequence: CatalogChapter[] = [];
      for (let i = 0; i < targetLen; i++) {
        sequence.push(base[i % base.length]);
      }

      const M = sequence.length;
      for (let d = 0; d < totalDays; d++) {
        const start = Math.floor((d * M) / totalDays);
        const end = Math.floor(((d + 1) * M) / totalDays);
        for (let idx = start; idx < end; idx++) {
          dayBuckets[slot][d].push(sequence[idx]);
        }
      }
    }
  }

  const days: ReadingDay[] = [];
  for (let d = 0; d < totalDays; d++) {
    const atChs = dayBuckets.at[d];
    const ntChs = dayBuckets.nt[d];
    const psalmChs = dayBuckets.psalm[d];
    const provChs = dayBuckets.proverb[d];

    days.push({
      day: d + 1,
      sheetDate: `Día ${d + 1}`,
      at: formatChapterSequence(atChs),
      atChapters: atChs.length,
      nt: formatChapterSequence(ntChs),
      ntChapters: ntChs.length,
      psalm: formatChapterSequence(psalmChs),
      proverb: formatChapterSequence(provChs),
    });
  }

  return days;
}
