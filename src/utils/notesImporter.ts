import { NotesMap } from '../types';
import { BIBLE_BOOKS } from './bibleCatalog';

export interface ParsedImportedNote {
  verseKey: string; // `${bookId}-${chapter}:${verse}`
  bookId: number;
  bookName: string;
  chapter: number;
  verse: number;
  reference: string; // e.g. "Juan 3:16"
  text: string;
  verseText?: string;
}

export interface NotesImportResult {
  notes: ParsedImportedNote[];
  skipped: number;
  format: 'json' | 'csv' | 'text';
}

function normalizeToken(s: string): string {
  return s
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\./g, '')
    .replace(/\s+/g, ' ');
}

const BOOK_ABBREVS: Record<string, number> = {
  // Old Testament
  gn: 1, gen: 1, genesis: 1,
  ex: 2, exo: 2, exod: 2, exodo: 2,
  lv: 3, lev: 3, levitico: 3,
  nm: 4, num: 4, numeros: 4,
  dt: 5, deut: 5, deuteronomio: 5,
  jos: 6, josue: 6,
  jue: 7, jueces: 7, jdg: 7,
  rt: 8, rut: 8,
  '1s': 9, '1sa': 9, '1sam': 9, '1 sam': 9, '1 samuel': 9,
  '2s': 10, '2sa': 10, '2sam': 10, '2 sam': 10, '2 samuel': 10,
  '1r': 11, '1re': 11, '1rey': 11, '1 rey': 11, '1 reyes': 11,
  '2r': 12, '2re': 12, '2rey': 12, '2 rey': 12, '2 reyes': 12,
  '1cr': 13, '1cro': 13, '1 cr': 13, '1 cro': 13, '1 cronicas': 13,
  '2cr': 14, '2cro': 14, '2 cr': 14, '2 cro': 14, '2 cronicas': 14,
  esd: 15, esdras: 15,
  neh: 16, nehemias: 16,
  est: 17, ester: 17,
  jb: 18, job: 18,
  sal: 19, sl: 19, salm: 19, salmo: 19, salmos: 19, ps: 19,
  pr: 20, prov: 20, proverbio: 20, proverbios: 20,
  ec: 21, ecl: 21, eclesiastes: 21,
  cnt: 22, cant: 22, cantares: 22, 'cantar de los cantares': 22,
  is: 23, isa: 23, isaias: 23,
  jr: 24, jer: 24, jeremias: 24,
  lm: 25, lam: 25, lamentaciones: 25,
  ez: 26, eze: 26, ezeq: 26, ezequiel: 26,
  dn: 27, dan: 27, daniel: 27,
  os: 28, ose: 28, oseas: 28,
  jl: 29, joel: 29,
  am: 30, amos: 30,
  abd: 31, abdias: 31,
  jon: 32, jonas: 32,
  miq: 33, miqueas: 33,
  nah: 34, nahum: 34,
  hab: 35, habacuc: 35,
  sof: 36, sofonias: 36,
  hag: 37, hageo: 37,
  zac: 38, zacarias: 38,
  mal: 39, malaquias: 39,
  // New Testament
  mt: 40, mat: 40, mateo: 40,
  mr: 41, mc: 41, mar: 41, marcos: 41,
  lc: 42, luc: 42, lucas: 42,
  jn: 43, jua: 43, juan: 43,
  hch: 44, hech: 44, hechos: 44,
  ro: 45, rm: 45, rom: 45, romanos: 45,
  '1co': 46, '1cor': 46, '1 co': 46, '1 cor': 46, '1 corintios': 46,
  '2co': 47, '2cor': 47, '2 co': 47, '2 cor': 47, '2 corintios': 47,
  ga: 48, gal: 48, galatas: 48,
  ef: 49, efe: 49, efesios: 49,
  flp: 50, fil: 50, filipenses: 50,
  col: 51, colosenses: 51,
  '1ts': 52, '1tes': 52, '1 ts': 52, '1 tes': 52, '1 tesalonicenses': 52,
  '2ts': 53, '2tes': 53, '2 ts': 53, '2 tes': 53, '2 tesalonicenses': 53,
  '1ti': 54, '1tim': 54, '1 ti': 54, '1 tim': 54, '1 timoteo': 54,
  '2ti': 55, '2tim': 55, '2 ti': 55, '2 tim': 55, '2 timoteo': 55,
  tit: 56, tito: 56,
  flm: 57, filemon: 57,
  heb: 58, hebreos: 58,
  stg: 59, snt: 59, sant: 59, santiago: 59,
  '1p': 60, '1pe': 60, '1ped': 60, '1 p': 60, '1 pe': 60, '1 ped': 60, '1 pedro': 60,
  '2p': 61, '2pe': 61, '2ped': 61, '2 p': 61, '2 pe': 61, '2 ped': 61, '2 pedro': 61,
  '1jn': 62, '1 jn': 62, '1 juan': 62,
  '2jn': 63, '2 jn': 63, '2 juan': 63,
  '3jn': 64, '3 jn': 64, '3 juan': 64,
  jud: 65, judas: 65,
  ap: 66, apoc: 66, apocalipsis: 66,
};

function findBookId(rawBook: string): number | null {
  const norm = normalizeToken(rawBook);
  if (BOOK_ABBREVS[norm]) return BOOK_ABBREVS[norm];

  // Try matching official catalog names and aliases
  for (const b of BIBLE_BOOKS) {
    if (normalizeToken(b.name) === norm) return b.id;
    if (b.aliases.some((al) => normalizeToken(al) === norm)) return b.id;
  }

  return null;
}

/**
 * Parses a single Bible reference like "Juan 3:16", "1 Co 13:4-7",
 * "Salmos 23:1", or "Filemón 1:6" into its canonical book/chapter/verse.
 */
export function parseVerseReference(
  rawRef: string
): {
  bookId: number;
  bookName: string;
  chapter: number;
  verse: number;
  verseKey: string;
  reference: string;
} | null {
  const cleaned = rawRef
    .replace(/^#+\s*/, '')
    .replace(/^\*+/, '')
    .replace(/\*+$/, '')
    .replace(/^[[\](]+/, '')
    .replace(/[\]):;,.—–-]+$/, '')
    .trim();

  // Match: [optional number prefix] + book name + chapter + : or . + verse (optional range ignored after start verse)
  const match = cleaned.match(
    /^([1-3]?\s*[A-Za-zÁÉÍÓÚáéíóúñÑ.]+(?:\s+de\s+los\s+[A-Za-zÁÉÍÓÚáéíóúñÑ]+)?)\s+(\d{1,3})\s*[:.]\s*(\d{1,3})(?:\s*[-–]\s*\d{1,3})?$/
  );

  if (!match) return null;

  const bookId = findBookId(match[1]);
  if (!bookId) return null;

  const meta = BIBLE_BOOKS.find((b) => b.id === bookId);
  if (!meta) return null;

  const chapter = Math.min(Math.max(1, Number(match[2])), meta.chapters);
  const verse = Math.max(1, Number(match[3]));
  const displayBook = meta.id === 19 ? 'Salmos' : meta.name;

  return {
    bookId: meta.id,
    bookName: displayBook,
    chapter,
    verse,
    verseKey: `${meta.id}-${chapter}:${verse}`,
    reference: `${displayBook} ${chapter}:${verse}`,
  };
}

function parseJsonNotes(content: string): NotesImportResult | null {
  const trimmed = content.trim();
  if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return null;
  }

  const out: ParsedImportedNote[] = [];
  let skipped = 0;

  const pushEntry = (refRaw: unknown, textRaw: unknown, verseTextRaw?: unknown) => {
    const text = typeof textRaw === 'string' ? textRaw.trim() : '';
    if (!text) {
      skipped++;
      return;
    }
    const refStr = typeof refRaw === 'string' ? refRaw : '';
    const ref = parseVerseReference(refStr);
    if (!ref) {
      skipped++;
      return;
    }
    out.push({
      ...ref,
      text,
      verseText: typeof verseTextRaw === 'string' ? verseTextRaw.trim() : undefined,
    });
  };

  if (Array.isArray(parsed)) {
    for (const item of parsed) {
      if (item && typeof item === 'object') {
        const obj = item as Record<string, unknown>;
        pushEntry(
          obj.reference ?? obj.ref ?? obj.pasaje ?? obj.cita ?? obj.versiculo,
          obj.text ?? obj.note ?? obj.nota ?? obj.comentario ?? obj.contenido,
          obj.verseText ?? obj.textoVersiculo
        );
      }
    }
    return { notes: out, skipped, format: 'json' };
  }

  if (parsed && typeof parsed === 'object') {
    const root = parsed as Record<string, unknown>;

    // Case 1: { notes: { "43-3:16": { text, reference, verseText, deleted } } }
    if (root.notes && typeof root.notes === 'object' && !Array.isArray(root.notes)) {
      for (const [k, val] of Object.entries(root.notes as Record<string, unknown>)) {
        if (!val || typeof val !== 'object') {
          skipped++;
          continue;
        }
        const entry = val as Record<string, unknown>;
        if (entry.deleted) continue;
        const text = typeof entry.text === 'string' ? entry.text.trim() : '';
        if (!text) {
          skipped++;
          continue;
        }
        const refMatch = k.match(/^(\d+)-(\d+):(\d+)$/);
        if (refMatch) {
          const bookId = Number(refMatch[1]);
          const chapter = Number(refMatch[2]);
          const verse = Number(refMatch[3]);
          const meta = BIBLE_BOOKS.find((b) => b.id === bookId);
          const bookName = meta ? (meta.id === 19 ? 'Salmos' : meta.name) : `Libro ${bookId}`;
          out.push({
            verseKey: k,
            bookId,
            bookName,
            chapter,
            verse,
            reference:
              typeof entry.reference === 'string'
                ? entry.reference
                : `${bookName} ${chapter}:${verse}`,
            text,
            verseText:
              typeof entry.verseText === 'string' ? entry.verseText : undefined,
          });
        } else {
          pushEntry(entry.reference, text, entry.verseText);
        }
      }
      return { notes: out, skipped, format: 'json' };
    }

    // Case 2: { items: [...] } or { notas: [...] }
    const arr = Array.isArray(root.items)
      ? root.items
      : Array.isArray(root.notas)
      ? root.notas
      : null;
    if (arr) {
      for (const item of arr) {
        if (item && typeof item === 'object') {
          const obj = item as Record<string, unknown>;
          pushEntry(
            obj.reference ?? obj.ref ?? obj.pasaje ?? obj.cita,
            obj.text ?? obj.note ?? obj.nota ?? obj.comentario,
            obj.verseText ?? obj.textoVersiculo
          );
        }
      }
      return { notes: out, skipped, format: 'json' };
    }
  }

  return null;
}

function splitCsvLine(line: string, delimiter: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function parseCsvNotes(content: string): NotesImportResult {
  const lines = content
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length === 0) return { notes: [], skipped: 0, format: 'csv' };

  const header = lines[0];
  const delimiter = header.includes('\t')
    ? '\t'
    : header.includes(';')
    ? ';'
    : ',';

  const firstCols = splitCsvLine(header, delimiter).map(normalizeToken);
  const looksLikeHeader =
    firstCols.some((c) => /ref|pasaje|cita|versiculo|verse/.test(c)) &&
    firstCols.some((c) => /nota|note|text|coment/.test(c));

  const startIdx = looksLikeHeader ? 1 : 0;
  const out: ParsedImportedNote[] = [];
  let skipped = 0;

  for (let i = startIdx; i < lines.length; i++) {
    const cols = splitCsvLine(lines[i], delimiter);
    if (cols.length < 2) {
      skipped++;
      continue;
    }
    const ref = parseVerseReference(cols[0]);
    const text = (cols[1] || '').trim();
    if (!ref || !text) {
      skipped++;
      continue;
    }
    out.push({
      ...ref,
      text,
      verseText: cols[2]?.trim() || undefined,
    });
  }

  return { notes: out, skipped, format: 'csv' };
}

/**
 * Parses free-form TXT / Markdown files containing Bible references and notes.
 * Supports patterns like:
 *   Juan 3:16 - Dios mostró su amor...
 *   **Romanos 8:28**: Todo obra para bien...
 *   ## Salmos 23:1
 *   El Señor es mi pastor y nada me faltará.
 */
function parseTextNotes(content: string): NotesImportResult {
  const lines = content.split(/\r?\n/);
  const out: ParsedImportedNote[] = [];
  let skipped = 0;

  let currentRef: ReturnType<typeof parseVerseReference> = null;
  let buffer: string[] = [];

  const flush = () => {
    if (!currentRef) return;
    const text = buffer.join('\n').trim();
    if (text) {
      out.push({ ...currentRef, text });
    } else {
      skipped++;
    }
    currentRef = null;
    buffer = [];
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();

    if (!line) {
      if (currentRef && buffer.length > 0 && buffer[buffer.length - 1] !== '') {
        buffer.push('');
      }
      continue;
    }

    // Inline format: "Juan 3:16 - Texto de la nota" or "Juan 3:16: Texto de la nota"
    const inlineMatch = line.match(
      /^(?:#+\s*)?(?:\*{1,2})?([1-3]?\s*[A-Za-zÁÉÍÓÚáéíóúñÑ.]+\s+\d{1,3}\s*[:.]\s*\d{1,3}(?:\s*[-–]\s*\d{1,3})?)(?:\*{1,2})?\s*[:—–-]\s+(.+)$/
    );
    if (inlineMatch) {
      const parsed = parseVerseReference(inlineMatch[1]);
      if (parsed) {
        flush();
        currentRef = parsed;
        buffer.push(inlineMatch[2].trim());
        continue;
      }
    }

    // Standalone reference heading line: "## Juan 3:16" or "Salmos 23:1"
    const standalone = parseVerseReference(line);
    if (standalone) {
      flush();
      currentRef = standalone;
      continue;
    }

    // Body line of the active note
    if (currentRef) {
      buffer.push(line);
    }
  }

  flush();

  return { notes: out, skipped, format: 'text' };
}

/**
 * Automatically detects and parses JSON, CSV/TSV, or free-form TXT/Markdown
 * files containing Bible references and annotations.
 */
export function parseNotesFileContent(
  content: string,
  fileName?: string
): NotesImportResult {
  const lower = (fileName || '').toLowerCase();

  if (lower.endsWith('.json') || content.trim().startsWith('{') || content.trim().startsWith('[')) {
    const jsonRes = parseJsonNotes(content);
    if (jsonRes) return jsonRes;
  }

  if (lower.endsWith('.csv') || lower.endsWith('.tsv')) {
    return parseCsvNotes(content);
  }

  return parseTextNotes(content);
}

/**
 * Merges parsed imported notes into the existing NotesMap.
 * mode = 'merge': appends imported text if a different note already exists on the same verse.
 * mode = 'replace': replaces existing note on conflicting verses.
 */
export function mergeImportedNotes(
  existing: NotesMap,
  imported: ParsedImportedNote[],
  mode: 'merge' | 'replace'
): NotesMap {
  const next: NotesMap = { ...existing };
  const baseTs = Date.now();

  imported.forEach((item, idx) => {
    const ts = baseTs + idx;
    const prev = next[item.verseKey];
    const hasPrev = Boolean(prev && !prev.deleted && prev.text.trim());

    if (!hasPrev || mode === 'replace') {
      next[item.verseKey] = {
        text: item.text,
        deleted: false,
        updatedAt: ts,
        reference: item.reference,
        verseText: item.verseText || prev?.verseText,
      };
    } else if (prev.text.trim() !== item.text.trim()) {
      // Avoid duplicating identical notes; otherwise append cleanly
      if (!prev.text.includes(item.text)) {
        next[item.verseKey] = {
          text: `${prev.text.trim()}\n\n${item.text}`,
          deleted: false,
          updatedAt: ts,
          reference: item.reference || prev.reference,
          verseText: item.verseText || prev.verseText,
        };
      }
    }
  });

  return next;
}
