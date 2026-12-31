import { BibleVersion, ChapterRef, DayChapterItem, ReadingDay, SectionKey } from '../types';

const BOOK_NAME_TO_ID: Record<string, number> = {
  'génesis': 1, 'genesis': 1,
  'éxodo': 2, 'exodo': 2,
  'levítico': 3, 'levitico': 3,
  'números': 4, 'numeros': 4,
  'deuteronomio': 5,
  'josué': 6, 'josue': 6,
  'jueces': 7,
  'rut': 8,
  '1 samuel': 9,
  '2 samuel': 10,
  '1 reyes': 11,
  '2 reyes': 12,
  '1 crónicas': 13, '1 cronicas': 13,
  '2 crónicas': 14, '2 cronicas': 14,
  'esdras': 15,
  'nehemías': 16, 'nehemias': 16,
  'ester': 17,
  'job': 18,
  'salmo': 19, 'salmos': 19,
  'proverbios': 20,
  'eclesiastés': 21, 'eclesiastes': 21,
  'cantares': 22,
  'isaías': 23, 'isaias': 23,
  'jeremías': 24, 'jeremias': 24,
  'lamentaciones': 25,
  'ezequiel': 26,
  'daniel': 27,
  'oseas': 28,
  'joel': 29,
  'amós': 30, 'amos': 30,
  'abdías': 31, 'abdias': 31,
  'jonás': 32, 'jonas': 32,
  'miqueas': 33,
  'nahúm': 34, 'nahum': 34,
  'habacuc': 35,
  'sofonías': 36, 'sofonias': 36,
  'hageo': 37,
  'zacarías': 38, 'zacarias': 38,
  'malaquías': 39, 'malaquias': 39,
  'mateo': 40,
  'marcos': 41,
  'lucas': 42,
  'juan': 43,
  'hechos': 44,
  'romanos': 45,
  '1 corintios': 46,
  '2 corintios': 47,
  'gálatas': 48, 'galatas': 48,
  'efesios': 49,
  'filipenses': 50,
  'colosenses': 51,
  '1 tesalonicenses': 52,
  '2 tesalonicenses': 53,
  '1 timoteo': 54,
  '2 timoteo': 55,
  'tito': 56,
  'filemón': 57, 'filemon': 57,
  'hebreos': 58,
  'santiago': 59,
  '1 pedro': 60,
  '2 pedro': 61,
  '1 juan': 62,
  '2 juan': 63,
  '3 juan': 64,
  'judas': 65,
  'apocalipsis': 66,
};

/**
 * Parses a passage reference like "Génesis 49-50; Éxodo 1" into individual chapters.
 */
export function parsePassageRef(ref: string): ChapterRef[] {
  const chapters: ChapterRef[] = [];
  const parts = ref.split(';').map((p) => p.trim()).filter(Boolean);

  for (const part of parts) {
    const match = part.match(/^(.+?)\s+(\d+)(?:-(\d+))?$/);
    if (!match) continue;

    const rawBook = match[1].trim();
    const startChap = parseInt(match[2], 10);
    const endChap = match[3] ? parseInt(match[3], 10) : startChap;
    const bookId = BOOK_NAME_TO_ID[rawBook.toLowerCase()];

    if (!bookId) continue;

    const displayBook = rawBook === 'Salmo' ? 'Salmos' : rawBook;
    for (let ch = startChap; ch <= endChap; ch++) {
      chapters.push({
        bookId,
        bookName: displayBook,
        chapter: ch,
        label: `${displayBook} ${ch}`,
      });
    }
  }

  return chapters;
}

export function makeChapterKey(section: SectionKey, bookId: number, chapter: number): string {
  return `${section}:${bookId}-${chapter}`;
}

export function getSectionChapters(section: SectionKey, ref: string): DayChapterItem[] {
  return parsePassageRef(ref).map((ch, idx) => ({
    ...ch,
    key: makeChapterKey(section, ch.bookId, ch.chapter),
    section,
    indexInSection: idx,
  }));
}

export function getAllDayChapters(dayData: ReadingDay): DayChapterItem[] {
  return [
    ...getSectionChapters('at', dayData.at),
    ...getSectionChapters('nt', dayData.nt),
    ...getSectionChapters('psalm', dayData.psalm),
    ...getSectionChapters('proverb', dayData.proverb),
  ];
}

export function getBibleGatewayUrl(ref: string, version: BibleVersion): string {
  const bgVersion = version === 'RV1960' ? 'RVR1960' : 'NTV';
  return `https://www.biblegateway.com/passage/?search=${encodeURIComponent(ref)}&version=${bgVersion}`;
}
