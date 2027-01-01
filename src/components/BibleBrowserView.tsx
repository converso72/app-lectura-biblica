import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  ChevronRight,
  Search,
  X,
} from 'lucide-react';
import { BIBLE_BOOKS, BibleBookMeta } from '../utils/bibleCatalog';

export const LAST_BIBLE_POS_KEY = 'biblia365_last_bible_pos';

export interface SavedBiblePosition {
  bookId: number;
  bookName: string;
  chapter: number;
}

export function loadLastBiblePosition(): SavedBiblePosition {
  try {
    const raw = localStorage.getItem(LAST_BIBLE_POS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SavedBiblePosition>;
      if (parsed.bookId && parsed.chapter) {
        const book = BIBLE_BOOKS.find((b) => b.id === parsed.bookId);
        if (book) {
          const ch = Math.max(1, Math.min(book.chapters, Number(parsed.chapter) || 1));
          return { bookId: book.id, bookName: book.name, chapter: ch };
        }
      }
    }
  } catch {
    // ignore storage errors
  }
  return { bookId: 1, bookName: 'Génesis', chapter: 1 };
}

export function saveLastBiblePosition(bookId: number, chapter: number): void {
  const book = BIBLE_BOOKS.find((b) => b.id === bookId);
  if (!book) return;
  try {
    const payload: SavedBiblePosition = {
      bookId: book.id,
      bookName: book.name,
      chapter: Math.max(1, Math.min(book.chapters, chapter)),
    };
    localStorage.setItem(LAST_BIBLE_POS_KEY, JSON.stringify(payload));
  } catch {
    // ignore storage errors
  }
}

function normalizeSearch(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

interface ParsedSearchRef {
  book: BibleBookMeta;
  chapter: number;
  verse?: number;
}

function matchBook(rawBookQuery: string): BibleBookMeta | null {
  const q = normalizeSearch(rawBookQuery);
  if (!q) return null;

  // Exact name or alias match
  for (const b of BIBLE_BOOKS) {
    if (normalizeSearch(b.name) === q) return b;
    if (b.aliases.some((a) => normalizeSearch(a) === q)) return b;
  }

  // Starts-with match (e.g. "gen" -> Génesis, "1 cor" -> 1 Corintios, "apoc" -> Apocalipsis)
  for (const b of BIBLE_BOOKS) {
    if (normalizeSearch(b.name).startsWith(q)) return b;
    if (b.aliases.some((a) => normalizeSearch(a).startsWith(q))) return b;
  }

  // Substring match
  for (const b of BIBLE_BOOKS) {
    if (normalizeSearch(b.name).includes(q)) return b;
    if (b.aliases.some((a) => normalizeSearch(a).includes(q))) return b;
  }

  return null;
}

function parseFreeSearchRef(query: string): ParsedSearchRef | null {
  const trimmed = query.trim();
  if (!trimmed) return null;

  // Matches: "Juan 3:16", "1 Cor 13", "Salmos 23", "gen 1.5", "Apocalipsis 21"
  const m = trimmed.match(/^([1-3]?\s*[A-Za-zÁÉÍÓÚáéíóúÑñÜü.\s]+?)\s+(\d+)(?:[:.,](\d+))?$/);
  if (m) {
    const book = matchBook(m[1].replace(/\./g, ''));
    if (!book) return null;
    const rawChapter = parseInt(m[2], 10);
    const chapter = Math.max(1, Math.min(book.chapters, rawChapter || 1));
    const verse = m[3] ? Math.max(1, parseInt(m[3], 10)) : undefined;
    return { book, chapter, verse };
  }

  // Just a book name -> chapter 1
  const onlyBook = matchBook(trimmed);
  if (onlyBook) {
    return { book: onlyBook, chapter: 1 };
  }

  return null;
}

interface BibleBrowserViewProps {
  onOpenChapter: (bookId: number, bookName: string, chapter: number, verse?: number) => void;
}

export const BibleBrowserView: React.FC<BibleBrowserViewProps> = ({
  onOpenChapter,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [searchError, setSearchError] = useState<string | null>(null);
  const [testamentFilter, setTestamentFilter] = useState<'ALL' | 'OT' | 'NT'>('ALL');
  const [selectedBook, setSelectedBook] = useState<BibleBookMeta | null>(null);

  const lastPos = useMemo(() => loadLastBiblePosition(), []);

  const parsedRef = useMemo(() => parseFreeSearchRef(searchQuery), [searchQuery]);

  const filteredBooks = useMemo(() => {
    const q = normalizeSearch(searchQuery);
    const base =
      testamentFilter === 'ALL'
        ? BIBLE_BOOKS
        : BIBLE_BOOKS.filter((b) => b.testament === testamentFilter);

    if (!q) return base;
    // Strip trailing chapter/verse numbers when filtering books list
    const bookPart = q.replace(/\s+\d+(?:[:.,]\d+)?$/, '').trim();
    if (!bookPart) return base;

    return BIBLE_BOOKS.filter((b) => {
      const nameNorm = normalizeSearch(b.name);
      return (
        nameNorm.includes(bookPart) ||
        b.aliases.some((a) => normalizeSearch(a).includes(bookPart))
      );
    });
  }, [searchQuery, testamentFilter]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;

    const parsed = parseFreeSearchRef(searchQuery);
    if (!parsed) {
      setSearchError(
        'No se encontró esa referencia. Prueba por ejemplo: «Juan 3:16», «Salmos 23» o «1 Corintios 13».'
      );
      return;
    }
    setSearchError(null);
    onOpenChapter(parsed.book.id, parsed.book.name, parsed.chapter, parsed.verse);
  };

  return (
    <div className="bible-browser-view">
      <header className="evo-header">
        <span className="section-eyebrow">LECTURA LIBRE · DE CORRIDO</span>
        <h1 className="evo-title">Biblia</h1>
        <p className="bible-browser-subtitle">
          Busca cualquier referencia o navega libro por libro para leer de corrido con tus subrayados, notas y comentarios.
        </p>
      </header>

      {/* Reference Search Form */}
      <form className="bible-search-form" onSubmit={handleSearchSubmit}>
        <div className="bible-search-input-wrap">
          <Search size={17} className="bible-search-icon" />
          <input
            type="text"
            className="bible-search-input"
            placeholder="Buscar referencia (ej. Juan 3:16, Sal 23, 1 Cor 13)..."
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              if (searchError) setSearchError(null);
            }}
            aria-label="Buscar referencia bíblica"
          />
          {searchQuery && (
            <button
              type="button"
              className="bible-search-clear"
              aria-label="Limpiar búsqueda"
              onClick={() => {
                setSearchQuery('');
                setSearchError(null);
              }}
            >
              <X size={16} />
            </button>
          )}
        </div>
        <button type="submit" className="primary-btn bible-search-btn">
          Ir
        </button>
      </form>

      {searchError && <p className="bible-search-error">{searchError}</p>}

      {/* Instant Quick Jump Chip when a reference is recognized */}
      {parsedRef && searchQuery.trim() && (
        <button
          type="button"
          className="bible-quick-jump-card"
          onClick={() =>
            onOpenChapter(
              parsedRef.book.id,
              parsedRef.book.name,
              parsedRef.chapter,
              parsedRef.verse
            )
          }
        >
          <div className="bible-quick-jump-info">
            <BookOpen size={17} />
            <span>
              Abrir{' '}
              <strong>
                {parsedRef.book.name} {parsedRef.chapter}
                {parsedRef.verse ? `:${parsedRef.verse}` : ''}
              </strong>
            </span>
          </div>
          <ChevronRight size={17} />
        </button>
      )}

      {/* Continue Reading Last Chapter */}
      {!selectedBook && !searchQuery.trim() && (
        <button
          type="button"
          className="bible-continue-card"
          onClick={() =>
            onOpenChapter(lastPos.bookId, lastPos.bookName, lastPos.chapter)
          }
        >
          <div className="bible-continue-text">
            <span className="bible-continue-label">CONTINUAR LEYENDO</span>
            <strong>
              {lastPos.bookName} {lastPos.chapter}
            </strong>
          </div>
          <span className="bible-continue-cta">
            Abrir <ChevronRight size={16} />
          </span>
        </button>
      )}

      {/* Chapter Grid View for Selected Book */}
      {selectedBook ? (
        <section className="evo-card bible-chapters-card">
          <div className="bible-chapters-header">
            <button
              type="button"
              className="bible-back-books-btn"
              onClick={() => setSelectedBook(null)}
            >
              <ArrowLeft size={16} />
              <span>Libros</span>
            </button>
            <div className="bible-chapters-title">
              <h2>{selectedBook.name}</h2>
              <span>
                {selectedBook.chapters}{' '}
                {selectedBook.chapters === 1 ? 'capítulo' : 'capítulos'}
              </span>
            </div>
          </div>

          <div className="bible-chapters-grid">
            {Array.from({ length: selectedBook.chapters }, (_, idx) => {
              const ch = idx + 1;
              const isLast =
                lastPos.bookId === selectedBook.id && lastPos.chapter === ch;
              return (
                <button
                  key={ch}
                  type="button"
                  className={`bible-chapter-cell ${isLast ? 'is-last' : ''}`}
                  onClick={() =>
                    onOpenChapter(selectedBook.id, selectedBook.name, ch)
                  }
                >
                  {ch}
                </button>
              );
            })}
          </div>
        </section>
      ) : (
        <section className="evo-card bible-books-card">
          <div className="bible-filter-row" role="tablist" aria-label="Testamento">
            <button
              type="button"
              role="tab"
              aria-selected={testamentFilter === 'ALL'}
              className={`bible-filter-pill ${testamentFilter === 'ALL' ? 'active' : ''}`}
              onClick={() => setTestamentFilter('ALL')}
            >
              Todos (66)
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={testamentFilter === 'OT'}
              className={`bible-filter-pill ${testamentFilter === 'OT' ? 'active' : ''}`}
              onClick={() => setTestamentFilter('OT')}
            >
              Antiguo (39)
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={testamentFilter === 'NT'}
              className={`bible-filter-pill ${testamentFilter === 'NT' ? 'active' : ''}`}
              onClick={() => setTestamentFilter('NT')}
            >
              Nuevo (27)
            </button>
          </div>

          {filteredBooks.length === 0 ? (
            <p className="annotations-empty">
              No hay libros que coincidan con «{searchQuery}».
            </p>
          ) : (
            <div className="bible-books-grid">
              {filteredBooks.map((book) => (
                <button
                  key={book.id}
                  type="button"
                  className={`bible-book-row ${
                    book.testament === 'NT' ? 'is-nt' : 'is-ot'
                  }`}
                  onClick={() => {
                    if (book.chapters === 1) {
                      onOpenChapter(book.id, book.name, 1);
                    } else {
                      setSelectedBook(book);
                    }
                  }}
                >
                  <span className="bible-book-name">{book.name}</span>
                  <span className="bible-book-meta">
                    {book.chapters} cap.
                    <ChevronRight size={14} />
                  </span>
                </button>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
};
