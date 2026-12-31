import { BibleVersion, Verse } from '../types';

const CACHE_PREFIX = 'biblia365_ch_';

function cleanVerseText(raw: string): string {
  return raw
    .replace(/<S>\d+<\/S>/gi, '')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export async function fetchChapter(
  version: BibleVersion,
  bookId: number,
  chapter: number
): Promise<Verse[]> {
  const cacheKey = `${CACHE_PREFIX}${version}_${bookId}_${chapter}`;

  try {
    const cached = localStorage.getItem(cacheKey);
    if (cached) {
      return JSON.parse(cached) as Verse[];
    }
  } catch {
    // Ignore storage read errors
  }

  const url = `https://bolls.life/get-text/${version}/${bookId}/${chapter}/`;
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`No se pudo cargar el capítulo (${response.status})`);
  }

  const rawData = (await response.json()) as Array<{ pk: number; verse: number; text: string }>;
  if (!Array.isArray(rawData) || rawData.length === 0) {
    throw new Error('Texto no disponible para este capítulo');
  }

  const verses: Verse[] = rawData.map((v) => ({
    pk: v.pk,
    verse: v.verse,
    text: cleanVerseText(v.text),
  }));

  try {
    localStorage.setItem(cacheKey, JSON.stringify(verses));
  } catch {
    // Ignore quota exceeded errors
  }

  return verses;
}
