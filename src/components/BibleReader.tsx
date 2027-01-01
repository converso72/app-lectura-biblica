import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookText,
  Check,
  ChevronLeft,
  ChevronRight,
  Eraser,
  ExternalLink,
  Highlighter,
  Image,
  Loader2,
  Maximize2,
  Minimize2,
  Minus,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Share2,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  StickyNote,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import {
  BibleVersion,
  CommentaryEntry,
  DayChapterMap,
  HighlightColor,
  HighlightsMap,
  NotesMap,
  ReaderTarget,
  ReaderTheme,
  Verse,
} from '../types';
import {
  getBibleGatewayUrl,
  getSectionChapters,
} from '../utils/bibleParser';
import { fetchChapter } from '../utils/bibleApi';
import { shareText } from '../utils/shareUtils';
import {
  getChapterCommentaries,
  getVerseStartCommentaries,
} from '../utils/commentaryLoader';
import { BIBLE_BOOKS } from '../utils/bibleCatalog';
import {
  getTtsVoices,
  isNativeTts,
  loadTtsPrefs,
  openDeviceTtsSettings,
  saveTtsPrefs,
  speakText,
  stopTts,
  TTS_RATES,
  TtsPrefs,
  TtsVoice,
} from '../utils/ttsService';
import { saveLastBiblePosition } from './BibleBrowserView';
import { VerseShareModal } from './VerseShareModal';

export const HIGHLIGHT_COLORS: {
  id: HighlightColor;
  label: string;
  swatch: string;
}[] = [
  { id: 'yellow', label: 'Amarillo fluorescente', swatch: '#fff04b' },
  { id: 'green', label: 'Verde fluorescente', swatch: '#7dff6b' },
  { id: 'blue', label: 'Azul fluorescente', swatch: '#5ce1ff' },
  { id: 'pink', label: 'Rosa fluorescente', swatch: '#ff7ed4' },
  { id: 'orange', label: 'Naranja fluorescente', swatch: '#ffb347' },
];

export function makeVerseKey(bookId: number, chapter: number, verse: number): string {
  return `${bookId}-${chapter}:${verse}`;
}

interface BibleReaderProps {
  target: ReaderTarget;
  version: BibleVersion;
  theme: ReaderTheme;
  fontSize: number;
  dayProgress: DayChapterMap;
  highlights: HighlightsMap;
  notes: NotesMap;
  showCommentary?: boolean;
  isSplitMode?: boolean;
  isExpanded?: boolean;
  onToggleExpand?: () => void;
  onClose: () => void;
  onChangeVersion: (v: BibleVersion) => void;
  onChangeTheme: (t: ReaderTheme) => void;
  onChangeFontSize: (size: number) => void;
  onToggleChapter: (day: number, chapterKey: string, forceValue?: boolean) => void;
  onSetHighlight: (verseKey: string, color: HighlightColor | null, reference?: string) => void;
  onSetNote: (verseKey: string, text: string, reference?: string, verseText?: string) => void;
  onDeleteNote: (verseKey: string) => void;
  onNavigateFreeChapter?: (bookId: number, bookName: string, chapter: number) => void;
}

export const BibleReader: React.FC<BibleReaderProps> = ({
  target,
  version,
  theme,
  fontSize,
  dayProgress,
  highlights,
  notes,
  showCommentary = true,
  isSplitMode = false,
  isExpanded = false,
  onToggleExpand,
  onClose,
  onChangeVersion,
  onChangeTheme,
  onChangeFontSize,
  onToggleChapter,
  onSetHighlight,
  onSetNote,
  onDeleteNote,
  onNavigateFreeChapter,
}) => {
  const chapters = useMemo(
    () => getSectionChapters(target.section, target.passageRef),
    [target.section, target.passageRef]
  );

  const [activeIndex, setActiveIndex] = useState(target.initialChapterIndex ?? 0);
  const [verses, setVerses] = useState<Verse[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);
  const scrollRef = useRef<HTMLDivElement>(null);

  // Selected verse for highlighter toolbar
  const [selectedVerse, setSelectedVerse] = useState<Verse | null>(null);
  // Active note editor verse
  const [noteModalVerse, setNoteModalVerse] = useState<Verse | null>(null);
  const [noteDraft, setNoteDraft] = useState('');
  // Chapter annotations summary drawer
  const [showChapterAnnotations, setShowChapterAnnotations] = useState(false);
  // Verse image card share modal
  const [shareImageVerse, setShareImageVerse] = useState<Verse | null>(null);
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);
  // Built-in Julio Martínez commentary modal
  const [activeCommentary, setActiveCommentary] = useState<{
    verse: Verse | null;
    entries: CommentaryEntry[];
  } | null>(null);

  const currentChapter = chapters[activeIndex] || chapters[0];
  const isCurrentDone = currentChapter ? Boolean(dayProgress[currentChapter.key]) : false;

  const chapterCommentaries = useMemo(
    () =>
      currentChapter && showCommentary
        ? getChapterCommentaries(currentChapter.bookId, currentChapter.chapter)
        : [],
    [currentChapter, showCommentary]
  );

  useEffect(() => {
    setActiveIndex(target.initialChapterIndex ?? 0);
  }, [target.passageRef, target.initialChapterIndex]);

  useEffect(() => {
    setSelectedVerse(null);
    setNoteModalVerse(null);
    setShowChapterAnnotations(false);
    setShareImageVerse(null);
    setShareFeedback(null);
    setActiveCommentary(null);
  }, [currentChapter?.key]);

  const isFreeReading = Boolean(target.freeReading);
  const [flashVerse, setFlashVerse] = useState<number | null>(null);

  // Audio / Text-to-Speech (TTS) state
  const [ttsPrefs, setTtsPrefs] = useState<TtsPrefs>(() => loadTtsPrefs());
  const [ttsVoices, setTtsVoices] = useState<TtsVoice[]>([]);
  const [ttsActive, setTtsActive] = useState(false);
  const [ttsPlaying, setTtsPlaying] = useState(false);
  const [ttsVerseIdx, setTtsVerseIdx] = useState<number | null>(null);
  const [showTtsSettings, setShowTtsSettings] = useState(false);
  const [ttsError, setTtsError] = useState<string | null>(null);
  const ttsCancelRef = useRef<(() => void) | null>(null);
  const autoResumeTtsRef = useRef(false);
  const ttsStateRef = useRef({
    verses,
    ttsPrefs,
    isFreeReading,
    activeIndex,
    chaptersLen: chapters.length,
    adjacentNext: null as { bookId: number; bookName: string; chapter: number } | null,
    onNavigateFreeChapter,
  });

  const stopTtsPlayback = (closeBar = false) => {
    ttsCancelRef.current?.();
    ttsCancelRef.current = null;
    autoResumeTtsRef.current = false;
    void stopTts();
    setTtsPlaying(false);
    if (closeBar) {
      setTtsActive(false);
      setTtsVerseIdx(null);
      setShowTtsSettings(false);
      setTtsError(null);
    }
  };

  const updateTtsPrefs = (patch: Partial<TtsPrefs>) => {
    setTtsPrefs((prev) => {
      const next = { ...prev, ...patch };
      saveTtsPrefs(next);
      return next;
    });
  };

  const playVerseAt = (
    idx: number,
    overridePrefs?: TtsPrefs
  ) => {
    const st = ttsStateRef.current;
    if (idx < 0 || idx >= st.verses.length) {
      setTtsPlaying(false);
      return;
    }
    const verseObj = st.verses[idx];
    const prefsToUse = overridePrefs || st.ttsPrefs;

    ttsCancelRef.current?.();
    ttsCancelRef.current = null;
    setTtsActive(true);
    setTtsPlaying(true);
    setTtsVerseIdx(idx);
    setTtsError(null);

    const el = document.getElementById(`reader-v-${verseObj.verse}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }

    const prefix = idx === 0 && currentChapter ? `${currentChapter.label}. ` : '';
    const cancel = speakText(`${prefix}${verseObj.text}`, {
      rate: prefsToUse.rate,
      voiceId: prefsToUse.voiceId || undefined,
      onDone: () => {
        const latest = ttsStateRef.current;
        if (idx + 1 < latest.verses.length) {
          playVerseAt(idx + 1, prefsToUse);
        } else if (latest.ttsPrefs.autoNextChapter) {
          if (latest.isFreeReading && latest.adjacentNext && latest.onNavigateFreeChapter) {
            autoResumeTtsRef.current = true;
            latest.onNavigateFreeChapter(
              latest.adjacentNext.bookId,
              latest.adjacentNext.bookName,
              latest.adjacentNext.chapter
            );
          } else if (!latest.isFreeReading && latest.activeIndex < latest.chaptersLen - 1) {
            autoResumeTtsRef.current = true;
            setActiveIndex((i) => Math.min(latest.chaptersLen - 1, i + 1));
          } else {
            setTtsPlaying(false);
          }
        } else {
          setTtsPlaying(false);
        }
      },
      onError: (msg) => {
        setTtsPlaying(false);
        setTtsError(msg);
      },
    });
    ttsCancelRef.current = cancel;
  };

  const handleToggleListenButton = () => {
    if (ttsActive && ttsPlaying) {
      stopTtsPlayback(false);
    } else if (ttsActive && ttsVerseIdx !== null && ttsVerseIdx < verses.length) {
      playVerseAt(ttsVerseIdx);
    } else if (verses.length > 0) {
      playVerseAt(0);
    }
  };

  const handleCycleTtsRate = () => {
    const idx = TTS_RATES.indexOf(ttsPrefs.rate as (typeof TTS_RATES)[number]);
    const nextRate = TTS_RATES[(idx + 1) % TTS_RATES.length];
    const nextPrefs = { ...ttsPrefs, rate: nextRate };
    updateTtsPrefs({ rate: nextRate });
    if (ttsPlaying && ttsVerseIdx !== null) {
      playVerseAt(ttsVerseIdx, nextPrefs);
    }
  };

  useEffect(() => {
    void getTtsVoices().then(setTtsVoices);
  }, []);

  useEffect(() => {
    return () => {
      ttsCancelRef.current?.();
      ttsCancelRef.current = null;
      void stopTts();
    };
  }, []);

  const adjacentFreeChapters = useMemo(() => {
    if (!isFreeReading || !currentChapter) {
      return { prev: null, next: null };
    }
    const bookIdx = BIBLE_BOOKS.findIndex((b) => b.id === currentChapter.bookId);
    if (bookIdx < 0) return { prev: null, next: null };
    const book = BIBLE_BOOKS[bookIdx];

    let prev: { bookId: number; bookName: string; chapter: number } | null = null;
    if (currentChapter.chapter > 1) {
      prev = { bookId: book.id, bookName: book.name, chapter: currentChapter.chapter - 1 };
    } else if (bookIdx > 0) {
      const prevBook = BIBLE_BOOKS[bookIdx - 1];
      prev = { bookId: prevBook.id, bookName: prevBook.name, chapter: prevBook.chapters };
    }

    let next: { bookId: number; bookName: string; chapter: number } | null = null;
    if (currentChapter.chapter < book.chapters) {
      next = { bookId: book.id, bookName: book.name, chapter: currentChapter.chapter + 1 };
    } else if (bookIdx < BIBLE_BOOKS.length - 1) {
      const nextBook = BIBLE_BOOKS[bookIdx + 1];
      next = { bookId: nextBook.id, bookName: nextBook.name, chapter: 1 };
    }

    return { prev, next };
  }, [isFreeReading, currentChapter]);

  ttsStateRef.current = {
    verses,
    ttsPrefs,
    isFreeReading,
    activeIndex,
    chaptersLen: chapters.length,
    adjacentNext: adjacentFreeChapters.next,
    onNavigateFreeChapter,
  };

  useEffect(() => {
    if (!loading && !error && verses.length > 0 && autoResumeTtsRef.current) {
      autoResumeTtsRef.current = false;
      const timer = setTimeout(() => {
        playVerseAt(0);
      }, 250);
      return () => clearTimeout(timer);
    }
  }, [loading, error, verses, currentChapter?.key]);

  useEffect(() => {
    if (!autoResumeTtsRef.current) {
      ttsCancelRef.current?.();
      ttsCancelRef.current = null;
      void stopTts();
      setTtsPlaying(false);
      setTtsVerseIdx(null);
    }
  }, [currentChapter?.key]);

  useEffect(() => {
    if (isFreeReading && currentChapter) {
      saveLastBiblePosition(currentChapter.bookId, currentChapter.chapter);
    }
  }, [isFreeReading, currentChapter?.bookId, currentChapter?.chapter]);

  useEffect(() => {
    if (!currentChapter) return;
    let cancelled = false;

    setLoading(true);
    setError(null);

    fetchChapter(version, currentChapter.bookId, currentChapter.chapter)
      .then((data) => {
        if (!cancelled) {
          setVerses(data);
          setLoading(false);
          if (target.initialVerse) {
            const vNum = target.initialVerse;
            setFlashVerse(vNum);
            setTimeout(() => {
              const el = document.getElementById(`reader-v-${vNum}`);
              if (el) {
                el.scrollIntoView({ behavior: 'smooth', block: 'center' });
              }
            }, 120);
            setTimeout(() => setFlashVerse(null), 2600);
          } else {
            scrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
          }
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : 'Error de conexión al cargar el texto.'
          );
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [version, currentChapter, reloadTick, target.initialVerse]);

  const chapterAnnotations = useMemo(() => {
    if (!currentChapter) return [];
    const prefix = `${currentChapter.bookId}-${currentChapter.chapter}:`;
    const items: {
      verseNum: number;
      verseKey: string;
      highlight: HighlightColor | null;
      noteText: string | null;
      verseText: string;
    }[] = [];

    const keys = new Set<string>([
      ...Object.keys(highlights).filter((k) => k.startsWith(prefix)),
      ...Object.keys(notes).filter((k) => k.startsWith(prefix)),
    ]);

    for (const k of keys) {
      const hl = highlights[k]?.color || null;
      const n = notes[k];
      const noteText = n && !n.deleted && n.text.trim() ? n.text : null;
      if (!hl && !noteText) continue;
      const verseNum = Number(k.slice(prefix.length));
      const matchedVerse = verses.find((v) => v.verse === verseNum);
      items.push({
        verseNum,
        verseKey: k,
        highlight: hl,
        noteText,
        verseText: matchedVerse?.text || n?.verseText || '',
      });
    }

    return items.sort((a, b) => a.verseNum - b.verseNum);
  }, [currentChapter, highlights, notes, verses]);

  const selectedVerseKey =
    currentChapter && selectedVerse
      ? makeVerseKey(currentChapter.bookId, currentChapter.chapter, selectedVerse.verse)
      : null;
  const selectedHighlight = selectedVerseKey
    ? highlights[selectedVerseKey]?.color || null
    : null;
  const selectedNote = selectedVerseKey ? notes[selectedVerseKey] : undefined;
  const hasSelectedNote = Boolean(
    selectedNote && !selectedNote.deleted && selectedNote.text.trim()
  );

  const openNoteEditor = (v: Verse) => {
    if (!currentChapter) return;
    const vKey = makeVerseKey(currentChapter.bookId, currentChapter.chapter, v.verse);
    const existing = notes[vKey];
    setNoteDraft(existing && !existing.deleted ? existing.text : '');
    setNoteModalVerse(v);
  };

  const handleSaveNote = () => {
    if (!currentChapter || !noteModalVerse) return;
    const vKey = makeVerseKey(
      currentChapter.bookId,
      currentChapter.chapter,
      noteModalVerse.verse
    );
    const ref = `${currentChapter.label}:${noteModalVerse.verse}`;
    onSetNote(vKey, noteDraft, ref, noteModalVerse.text.slice(0, 180));
    setNoteModalVerse(null);
  };

  const handleDeleteNote = () => {
    if (!currentChapter || !noteModalVerse) return;
    const vKey = makeVerseKey(
      currentChapter.bookId,
      currentChapter.chapter,
      noteModalVerse.verse
    );
    onDeleteNote(vKey);
    setNoteModalVerse(null);
  };

  const handleShareNote = async (ref: string, text: string, verseQuote?: string) => {
    const body = [
      verseQuote ? `“${verseQuote.trim()}”\n— ${ref} (${version === 'RV1960' ? 'RVR1960' : 'NTV'})` : ref,
      '',
      `Nota: ${text.trim()}`,
    ].join('\n');
    try {
      const res = await shareText(ref, body);
      setShareFeedback(res === 'copied' ? 'Nota copiada al portapapeles.' : 'Nota lista para compartir.');
      setTimeout(() => setShareFeedback(null), 2600);
    } catch {
      setShareFeedback('No se pudo compartir la nota.');
    }
  };

  const handleMarkChapterAndAdvance = () => {
    if (!currentChapter) return;
    onToggleChapter(target.day, currentChapter.key, true);

    const nextUnreadIdx = chapters.findIndex(
      (ch, idx) => idx > activeIndex && !dayProgress[ch.key]
    );
    if (nextUnreadIdx !== -1) {
      setActiveIndex(nextUnreadIdx);
    } else if (activeIndex < chapters.length - 1) {
      setActiveIndex(activeIndex + 1);
    } else {
      onClose();
    }
  };

  return (
    <div
      className={`reader-overlay theme-${theme} ${
        isSplitMode ? 'split-pane' : ''
      }`}
    >
      {/* Reader Header */}
      <header className="reader-header">
        <div className="reader-header-top">
          <button
            type="button"
            className="reader-icon-btn"
            onClick={onClose}
            aria-label={isSplitMode ? 'Cerrar lector' : 'Volver'}
          >
            {isSplitMode ? <X size={19} /> : <ArrowLeft size={20} />}
          </button>

          <div className="reader-title-block">
            <span className="reader-section-label">
              {isFreeReading
                ? 'Lectura libre · Biblia'
                : `Día ${target.day} · ${target.sectionTitle}`}
            </span>
            <h2 className="reader-passage-name">{target.passageRef}</h2>
          </div>

          <div className="reader-header-actions">
            {onToggleExpand && (
              <button
                type="button"
                className="reader-icon-btn tablet-expand-btn"
                onClick={onToggleExpand}
                aria-label={
                  isExpanded
                    ? 'Volver a vista dividida'
                    : 'Expandir lector a pantalla completa'
                }
                title={isExpanded ? 'Vista dividida' : 'Pantalla completa'}
              >
                {isExpanded ? <Minimize2 size={17} /> : <Maximize2 size={17} />}
              </button>
            )}

            <div className="version-segmented compact">
              <button
                type="button"
                className={`seg-btn ${version === 'RV1960' ? 'active' : ''}`}
                onClick={() => onChangeVersion('RV1960')}
              >
                RVR60
              </button>
              <button
                type="button"
                className={`seg-btn ${version === 'NTV' ? 'active' : ''}`}
                onClick={() => onChangeVersion('NTV')}
              >
                NTV
              </button>
            </div>
          </div>
        </div>

        {/* Typography, Annotations & Theme Controls */}
        <div className="reader-controls-bar">
          <div className="font-controls">
            <button
              type="button"
              className="ctrl-btn"
              aria-label="Reducir letra"
              onClick={() => onChangeFontSize(Math.max(14, fontSize - 2))}
            >
              <Minus size={14} />
              <span>A</span>
            </button>
            <span className="font-size-val">{fontSize}</span>
            <button
              type="button"
              className="ctrl-btn"
              aria-label="Aumentar letra"
              onClick={() => onChangeFontSize(Math.min(28, fontSize + 2))}
            >
              <Plus size={14} />
              <span>A</span>
            </button>
          </div>

          <button
            type="button"
            className={`reader-annotations-btn reader-listen-btn ${
              ttsActive && ttsPlaying ? 'is-active' : ''
            }`}
            aria-label={ttsActive && ttsPlaying ? 'Pausar lectura en voz alta' : 'Escuchar capítulo'}
            onClick={handleToggleListenButton}
            disabled={loading || Boolean(error) || verses.length === 0}
          >
            {ttsActive && ttsPlaying ? <Pause size={14} /> : <Volume2 size={14} />}
            <span>{ttsActive && ttsPlaying ? 'Pausar' : 'Escuchar'}</span>
          </button>

          <button
            type="button"
            className={`reader-annotations-btn ${
              chapterAnnotations.length + chapterCommentaries.length > 0 ? 'has-items' : ''
            }`}
            onClick={() => setShowChapterAnnotations((v) => !v)}
          >
            <Highlighter size={14} />
            <span>
              Notas
              {chapterAnnotations.length + chapterCommentaries.length > 0
                ? ` (${chapterAnnotations.length + chapterCommentaries.length})`
                : ''}
            </span>
          </button>

          <div className="theme-dots" role="group" aria-label="Tema de lectura">
            <button
              type="button"
              className={`theme-dot dot-paper ${theme === 'paper' ? 'active' : ''}`}
              aria-label="Tema papel"
              onClick={() => onChangeTheme('paper')}
            />
            <button
              type="button"
              className={`theme-dot dot-sepia ${theme === 'sepia' ? 'active' : ''}`}
              aria-label="Tema sepia"
              onClick={() => onChangeTheme('sepia')}
            />
            <button
              type="button"
              className={`theme-dot dot-night ${theme === 'night' ? 'active' : ''}`}
              aria-label="Tema noche"
              onClick={() => onChangeTheme('night')}
            />
          </div>
        </div>

        {/* Chapter Pills */}
        {chapters.length > 1 && (
          <div className="chapter-pills-scroll">
            {chapters.map((ch, idx) => {
              const chDone = Boolean(dayProgress[ch.key]);
              return (
                <button
                  key={ch.key}
                  type="button"
                  className={`chapter-pill ${idx === activeIndex ? 'active' : ''} ${
                    chDone ? 'done' : ''
                  }`}
                  onClick={() => setActiveIndex(idx)}
                >
                  {chDone && <Check size={11} strokeWidth={3} />}
                  <span>{ch.label}</span>
                </button>
              );
            })}
          </div>
        )}
      </header>

      {/* Scripture Body */}
      <div
        className={`reader-scroll-area ${selectedVerse ? 'has-toolbar' : ''}`}
        ref={scrollRef}
      >
        <div className="scripture-container" style={{ fontSize: `${fontSize}px` }}>
          {currentChapter && (
            <>
              <h1 className="scripture-chapter-heading">{currentChapter.label}</h1>
              {!loading && !error && (
                <p className="reader-hl-hint">
                  Toca cualquier versículo para subrayarlo o añadir una nota.
                </p>
              )}
            </>
          )}

          {loading ? (
            <div className="reader-state-box">
              <Loader2 className="spin" size={28} />
              <p>
                Cargando {currentChapter?.label} ({version === 'RV1960' ? 'RVR60' : 'NTV'})...
              </p>
            </div>
          ) : error ? (
            <div className="reader-state-box error">
              <p>{error}</p>
              <div className="reader-error-actions">
                <button
                  type="button"
                  className="retry-btn"
                  onClick={() => setReloadTick((t) => t + 1)}
                >
                  <RefreshCw size={15} />
                  <span>Reintentar</span>
                </button>
                <a
                  href={getBibleGatewayUrl(
                    currentChapter?.label || target.passageRef,
                    version
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="external-link-btn"
                >
                  <span>Abrir en BibleGateway</span>
                  <ExternalLink size={14} />
                </a>
              </div>
            </div>
          ) : (
            <div className="verses-flow">
              {verses.map((v) => {
                const vKey = currentChapter
                  ? makeVerseKey(currentChapter.bookId, currentChapter.chapter, v.verse)
                  : `${v.verse}`;
                const hlColor = highlights[vKey]?.color || null;
                const vNote = notes[vKey];
                const hasNote = Boolean(vNote && !vNote.deleted && vNote.text.trim());
                const vCommentaries =
                  currentChapter && showCommentary
                    ? getVerseStartCommentaries(
                        currentChapter.bookId,
                        currentChapter.chapter,
                        v.verse
                      )
                    : [];
                const isSelected = selectedVerse?.verse === v.verse;
                const isFlashed = flashVerse === v.verse;
                const isSpeaking =
                  ttsActive &&
                  ttsVerseIdx !== null &&
                  verses[ttsVerseIdx]?.verse === v.verse;

                return (
                  <p
                    id={`reader-v-${v.verse}`}
                    key={v.pk}
                    className={`verse-paragraph verse-interactive ${
                      isSelected ? 'is-selected' : ''
                    } ${isFlashed ? 'is-flash-target' : ''} ${
                      isSpeaking ? 'is-speaking' : ''
                    }`}
                    onClick={() =>
                      setSelectedVerse((prev) =>
                        prev?.verse === v.verse ? null : v
                      )
                    }
                  >
                    <span
                      className={`verse-mark ${hlColor ? `hl-${hlColor}` : ''}`}
                    >
                      <sup className="verse-num">{v.verse}</sup>
                      <span>{v.text}</span>
                    </span>
                    {vCommentaries.length > 0 && (
                      <button
                        type="button"
                        className="verse-commentary-badge"
                        title={
                          vCommentaries[0].title ||
                          `Comentario Julio Martínez (${vCommentaries[0].reference})`
                        }
                        aria-label={`Abrir comentario de Julio Martínez del versículo ${v.verse}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          setActiveCommentary({ verse: v, entries: vCommentaries });
                        }}
                      >
                        <BookText size={12} />
                      </button>
                    )}
                    {hasNote && (
                      <button
                        type="button"
                        className="verse-note-badge"
                        title={vNote.text}
                        aria-label={`Ver nota del versículo ${v.verse}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          openNoteEditor(v);
                        }}
                      >
                        <StickyNote size={12} />
                      </button>
                    )}
                  </p>
                );
              })}
            </div>
          )}

          {/* Next/Prev Chapter inside scroll */}
          {!loading && !error && chapters.length > 1 && (
            <div className="chapter-pager">
              <button
                type="button"
                className="pager-btn"
                disabled={activeIndex === 0}
                onClick={() => setActiveIndex((i) => Math.max(0, i - 1))}
              >
                <ChevronLeft size={16} />
                <span>Anterior</span>
              </button>
              <span className="pager-counter">
                {activeIndex + 1} / {chapters.length}
              </span>
              <button
                type="button"
                className="pager-btn"
                disabled={activeIndex >= chapters.length - 1}
                onClick={() =>
                  setActiveIndex((i) => Math.min(chapters.length - 1, i + 1))
                }
              >
                <span>Siguiente</span>
                <ChevronRight size={16} />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Floating Fluorescent Highlighter & Annotation Toolbar */}
      {selectedVerse && currentChapter && selectedVerseKey && (
        <div className="hl-toolbar" role="toolbar" aria-label="Subrayador y anotaciones">
          <div className="hl-toolbar-top">
            <span className="hl-toolbar-ref">
              {currentChapter.label}:{selectedVerse.verse}
            </span>
            <button
              type="button"
              className="hl-close-btn"
              aria-label="Cerrar barra de subrayado"
              onClick={() => setSelectedVerse(null)}
            >
              <X size={16} />
            </button>
          </div>

          <div className="hl-toolbar-actions">
            <div className="hl-swatches-row">
              {HIGHLIGHT_COLORS.map((c) => {
                const isActive = selectedHighlight === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    className={`hl-swatch ${isActive ? 'active' : ''}`}
                    style={{ backgroundColor: c.swatch }}
                    aria-label={c.label}
                    title={c.label}
                    onClick={() =>
                      onSetHighlight(
                        selectedVerseKey,
                        isActive ? null : c.id,
                        `${currentChapter.label}:${selectedVerse.verse}`
                      )
                    }
                  >
                    {isActive && <Check size={14} strokeWidth={3} color="#1c1917" />}
                  </button>
                );
              })}

              {selectedHighlight && (
                <button
                  type="button"
                  className="hl-erase-btn"
                  aria-label="Quitar subrayado"
                  title="Quitar subrayado"
                  onClick={() =>
                    onSetHighlight(
                      selectedVerseKey,
                      null,
                      `${currentChapter.label}:${selectedVerse.verse}`
                    )
                  }
                >
                  <Eraser size={15} />
                </button>
              )}
            </div>

            <div className="hl-right-btns">
              <button
                type="button"
                className="hl-share-img-btn"
                title="Compartir versículo con imagen celestial"
                onClick={() => setShareImageVerse(selectedVerse)}
              >
                <Image size={15} />
                <span>Imagen</span>
              </button>

              <button
                type="button"
                className={`hl-note-btn ${hasSelectedNote ? 'has-note' : ''}`}
                onClick={() => openNoteEditor(selectedVerse)}
              >
                <StickyNote size={15} />
                <span>{hasSelectedNote ? 'Editar nota' : 'Añadir nota'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Chapter Highlights & Notes Drawer */}
      {showChapterAnnotations && currentChapter && (
        <div
          className="reader-modal-backdrop"
          onClick={() => setShowChapterAnnotations(false)}
        >
          <div
            className="reader-modal-sheet"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="reader-modal-header">
              <div>
                <span className="reader-section-label">
                  {chapterCommentaries.length > 0
                    ? 'NOTAS, SUBRAYADOS Y COMENTARIOS'
                    : 'SUBRAYADOS Y NOTAS'}
                </span>
                <h3 className="reader-modal-title">{currentChapter.label}</h3>
              </div>
              <button
                type="button"
                className="reader-icon-btn"
                aria-label="Cerrar"
                onClick={() => setShowChapterAnnotations(false)}
              >
                <X size={18} />
              </button>
            </div>

            {chapterAnnotations.length === 0 && chapterCommentaries.length === 0 ? (
              <p className="annotations-empty">
                Aún no tienes subrayados ni notas en este capítulo. Toca cualquier versículo para añadirlos.
              </p>
            ) : (
              <div className="annotations-list">
                {chapterCommentaries.length > 0 && (
                  <>
                    <div className="annotations-group-label">
                      <BookText size={13} />
                      <span>
                        Comentario Julio Martínez ({chapterCommentaries.length})
                      </span>
                    </div>
                    {chapterCommentaries.map((entry) => {
                      const matchedVerse = verses.find(
                        (v) => v.verse === entry.startVerse
                      );
                      const previewText = entry.text
                        .replace(/\s+/g, ' ')
                        .trim()
                        .slice(0, 150);
                      return (
                        <button
                          key={entry.id}
                          type="button"
                          className="annotation-item annotation-commentary-preview"
                          onClick={() => {
                            setShowChapterAnnotations(false);
                            setActiveCommentary({
                              verse: matchedVerse || null,
                              entries: [entry],
                            });
                          }}
                        >
                          <div className="annotation-item-top">
                            <span className="annotation-ref">
                              {entry.reference}
                            </span>
                            <span className="annotation-open-hint">
                              Leer nota →
                            </span>
                          </div>
                          {entry.title && (
                            <p className="annotation-commentary-title">
                              {entry.title}
                            </p>
                          )}
                          <p className="annotation-commentary-snippet">
                            {previewText}
                            {entry.text.trim().length > 150 ? '…' : ''}
                          </p>
                        </button>
                      );
                    })}
                  </>
                )}

                {chapterAnnotations.length > 0 && chapterCommentaries.length > 0 && (
                  <div className="annotations-group-label">
                    <StickyNote size={13} />
                    <span>
                      Mis subrayados y notas ({chapterAnnotations.length})
                    </span>
                  </div>
                )}

                {chapterAnnotations.map((item) => {
                  const matchedVerse = verses.find((v) => v.verse === item.verseNum);
                  return (
                    <div key={item.verseKey} className="annotation-item">
                      <div className="annotation-item-top">
                        <span className="annotation-ref">
                          {currentChapter.label}:{item.verseNum}
                        </span>
                        <div className="annotation-item-actions">
                          {item.highlight && (
                            <span
                              className="annotation-color-dot"
                              style={{
                                backgroundColor:
                                  HIGHLIGHT_COLORS.find((c) => c.id === item.highlight)
                                    ?.swatch || '#fff04b',
                              }}
                              title="Versículo subrayado"
                            />
                          )}
                          {item.noteText && (
                            <button
                              type="button"
                              className="annotation-del-btn"
                              aria-label="Compartir nota"
                              title="Compartir nota"
                              onClick={() =>
                                void handleShareNote(
                                  `${currentChapter.label}:${item.verseNum}`,
                                  item.noteText || '',
                                  item.verseText
                                )
                              }
                            >
                              <Share2 size={14} />
                            </button>
                          )}
                          {matchedVerse && (
                            <button
                              type="button"
                              className="annotation-edit-btn"
                              onClick={() => {
                                setShowChapterAnnotations(false);
                                openNoteEditor(matchedVerse);
                              }}
                            >
                              {item.noteText ? 'Editar nota' : '+ Nota'}
                            </button>
                          )}
                          {item.highlight && (
                            <button
                              type="button"
                              className="annotation-del-btn"
                              aria-label="Quitar subrayado"
                              onClick={() =>
                                onSetHighlight(
                                  item.verseKey,
                                  null,
                                  `${currentChapter.label}:${item.verseNum}`
                                )
                              }
                            >
                              <Eraser size={14} />
                            </button>
                          )}
                        </div>
                      </div>

                      {item.verseText && (
                        <p className="annotation-verse-preview">
                          <span
                            className={`verse-mark ${
                              item.highlight ? `hl-${item.highlight}` : ''
                            }`}
                          >
                            {item.verseText}
                          </span>
                        </p>
                      )}

                      {item.noteText && (
                        <div className="annotation-note-body">
                          <StickyNote size={13} />
                          <span>{item.noteText}</span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Verse Note Editor Modal */}
      {noteModalVerse && currentChapter && (
        <div
          className="reader-modal-backdrop"
          onClick={() => setNoteModalVerse(null)}
        >
          <div
            className="reader-modal-sheet"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="reader-modal-header">
              <div>
                <span className="reader-section-label">ANOTACIÓN</span>
                <h3 className="reader-modal-title">
                  {currentChapter.label}:{noteModalVerse.verse}
                </h3>
              </div>
              <button
                type="button"
                className="reader-icon-btn"
                aria-label="Cerrar"
                onClick={() => setNoteModalVerse(null)}
              >
                <X size={18} />
              </button>
            </div>

            <p className="note-verse-quote">“{noteModalVerse.text}”</p>

            <textarea
              className="note-textarea"
              rows={5}
              autoFocus
              placeholder="Escribe tu reflexión, estudio o anotación sobre este versículo..."
              value={noteDraft}
              onChange={(e) => setNoteDraft(e.target.value)}
            />

            {shareFeedback && <p className="status-feedback">{shareFeedback}</p>}

            <div className="note-modal-actions">
              <div className="note-modal-left">
                {(() => {
                  const vKey = makeVerseKey(
                    currentChapter.bookId,
                    currentChapter.chapter,
                    noteModalVerse.verse
                  );
                  const exists = Boolean(
                    notes[vKey] && !notes[vKey].deleted && notes[vKey].text.trim()
                  );
                  return exists ? (
                    <>
                      <button
                        type="button"
                        className="note-delete-btn"
                        onClick={handleDeleteNote}
                      >
                        <Trash2 size={15} />
                        <span>Eliminar</span>
                      </button>
                      <button
                        type="button"
                        className="note-cancel-btn"
                        onClick={() =>
                          void handleShareNote(
                            `${currentChapter.label}:${noteModalVerse.verse}`,
                            noteDraft || notes[vKey].text,
                            noteModalVerse.text
                          )
                        }
                      >
                        <Share2 size={14} />
                      </button>
                    </>
                  ) : null;
                })()}
              </div>

              <div className="note-modal-right">
                <button
                  type="button"
                  className="note-cancel-btn"
                  onClick={() => setNoteModalVerse(null)}
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  className="note-save-btn"
                  onClick={handleSaveNote}
                >
                  <Check size={15} />
                  <span>Guardar nota</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Celestial Verse Image Share Modal */}
      {shareImageVerse && currentChapter && (
        <VerseShareModal
          reference={`${currentChapter.label}:${shareImageVerse.verse}`}
          verseText={shareImageVerse.text}
          version={version}
          noteText={(() => {
            const vKey = makeVerseKey(
              currentChapter.bookId,
              currentChapter.chapter,
              shareImageVerse.verse
            );
            const n = notes[vKey];
            return n && !n.deleted && n.text.trim() ? n.text : undefined;
          })()}
          onClose={() => setShareImageVerse(null)}
        />
      )}

      {/* Built-in Comentario Bíblico Julio Martínez Modal */}
      {activeCommentary && currentChapter && (
        <div
          className="reader-modal-backdrop"
          onClick={() => setActiveCommentary(null)}
        >
          <div
            className="reader-modal-sheet commentary-modal-sheet"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="reader-modal-header">
              <div>
                <span className="reader-section-label">
                  COMENTARIO BÍBLICO JULIO MARTÍNEZ
                </span>
                <h3 className="reader-modal-title">
                  {activeCommentary.entries[0]?.reference ||
                    `${currentChapter.label}:${activeCommentary.verse?.verse || ''}`}
                </h3>
              </div>
              <button
                type="button"
                className="reader-icon-btn"
                aria-label="Cerrar"
                onClick={() => setActiveCommentary(null)}
              >
                <X size={18} />
              </button>
            </div>

            <div className="commentary-entries-scroll">
              {activeCommentary.entries.map((entry) => (
                <article key={entry.id} className="commentary-entry-card">
                  <div className="commentary-entry-meta">
                    <span className="commentary-source-pill">{entry.source}</span>
                    <span className="commentary-ref-pill">{entry.reference}</span>
                  </div>

                  {entry.title && (
                    <h4 className="commentary-entry-title">{entry.title}</h4>
                  )}

                  <div className="commentary-entry-body">
                    {entry.text.split(/\n{2,}/).map((para, idx) => (
                      <p key={idx}>{para}</p>
                    ))}
                  </div>

                  <div className="commentary-entry-actions">
                    <button
                      type="button"
                      className="note-cancel-btn"
                      onClick={() =>
                        void handleShareNote(
                          `${entry.title ? `${entry.title} · ` : ''}${entry.reference}`,
                          entry.text
                        )
                      }
                    >
                      <Share2 size={14} />
                      <span>Compartir</span>
                    </button>
                    {activeCommentary.verse && (
                      <button
                        type="button"
                        className="note-save-btn"
                        onClick={() => {
                          const v = activeCommentary.verse;
                          setActiveCommentary(null);
                          if (v) openNoteEditor(v);
                        }}
                      >
                        <StickyNote size={14} />
                        <span>Mi nota personal</span>
                      </button>
                    )}
                  </div>
                </article>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Docked Audio (TTS) Player Bar */}
      {ttsActive && currentChapter && (
        <div className="tts-player-bar" role="region" aria-label="Reproductor de voz">
          <div className="tts-player-main">
            <div className="tts-player-ref">
              <Volume2 size={14} />
              <span>
                {currentChapter.label}
                {ttsVerseIdx !== null && verses[ttsVerseIdx]
                  ? `:${verses[ttsVerseIdx].verse}`
                  : ''}
              </span>
            </div>

            <div className="tts-player-controls">
              <button
                type="button"
                className="tts-ctrl-btn"
                aria-label="Versículo anterior"
                disabled={ttsVerseIdx === null || ttsVerseIdx <= 0}
                onClick={() => {
                  if (ttsVerseIdx !== null && ttsVerseIdx > 0) {
                    playVerseAt(ttsVerseIdx - 1);
                  }
                }}
              >
                <SkipBack size={15} />
              </button>

              <button
                type="button"
                className="tts-ctrl-btn tts-play-btn"
                aria-label={ttsPlaying ? 'Pausar' : 'Reanudar'}
                onClick={handleToggleListenButton}
              >
                {ttsPlaying ? <Pause size={16} /> : <Play size={16} />}
              </button>

              <button
                type="button"
                className="tts-ctrl-btn"
                aria-label="Siguiente versículo"
                disabled={ttsVerseIdx === null || ttsVerseIdx >= verses.length - 1}
                onClick={() => {
                  if (ttsVerseIdx !== null && ttsVerseIdx < verses.length - 1) {
                    playVerseAt(ttsVerseIdx + 1);
                  }
                }}
              >
                <SkipForward size={15} />
              </button>

              <button
                type="button"
                className="tts-rate-btn"
                aria-label="Cambiar velocidad de lectura"
                onClick={handleCycleTtsRate}
              >
                {ttsPrefs.rate}×
              </button>

              <button
                type="button"
                className={`tts-ctrl-btn ${showTtsSettings ? 'active' : ''}`}
                aria-label="Ajustes de voz"
                onClick={() => setShowTtsSettings((v) => !v)}
              >
                <SlidersHorizontal size={15} />
              </button>

              <button
                type="button"
                className="tts-ctrl-btn"
                aria-label="Cerrar reproductor de voz"
                onClick={() => stopTtsPlayback(true)}
              >
                <X size={16} />
              </button>
            </div>
          </div>

          {ttsError && <p className="tts-error-msg">{ttsError}</p>}

          {showTtsSettings && (
            <div className="tts-settings-panel">
              {ttsVoices.length > 0 && (
                <label className="tts-voice-row">
                  <span>Voz</span>
                  <select
                    value={ttsPrefs.voiceId}
                    onChange={(e) => {
                      const voiceId = e.target.value;
                      const nextPrefs = { ...ttsPrefs, voiceId };
                      updateTtsPrefs({ voiceId });
                      if (ttsPlaying && ttsVerseIdx !== null) {
                        playVerseAt(ttsVerseIdx, nextPrefs);
                      }
                    }}
                  >
                    <option value="">Voz predeterminada del dispositivo</option>
                    {ttsVoices.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              <label className="tts-auto-row">
                <input
                  type="checkbox"
                  checked={ttsPrefs.autoNextChapter}
                  onChange={(e) =>
                    updateTtsPrefs({ autoNextChapter: e.target.checked })
                  }
                />
                <span>Pasar automáticamente al siguiente capítulo</span>
              </label>

              {isNativeTts() && (
                <button
                  type="button"
                  className="tts-android-settings-btn"
                  onClick={() => void openDeviceTtsSettings()}
                >
                  Abrir ajustes de voz de Android
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Bottom Action Bar */}
      <footer className="reader-footer">
        {isFreeReading ? (
          <div className="reader-footer-split">
            <button
              type="button"
              className="reader-unmark-btn"
              disabled={!adjacentFreeChapters.prev}
              onClick={() => {
                if (adjacentFreeChapters.prev && onNavigateFreeChapter) {
                  onNavigateFreeChapter(
                    adjacentFreeChapters.prev.bookId,
                    adjacentFreeChapters.prev.bookName,
                    adjacentFreeChapters.prev.chapter
                  );
                }
              }}
            >
              <ChevronLeft size={16} />
              <span>
                {adjacentFreeChapters.prev
                  ? `${adjacentFreeChapters.prev.bookName} ${adjacentFreeChapters.prev.chapter}`
                  : 'Inicio'}
              </span>
            </button>
            <button
              type="button"
              className="reader-complete-btn"
              disabled={!adjacentFreeChapters.next}
              onClick={() => {
                if (adjacentFreeChapters.next && onNavigateFreeChapter) {
                  onNavigateFreeChapter(
                    adjacentFreeChapters.next.bookId,
                    adjacentFreeChapters.next.bookName,
                    adjacentFreeChapters.next.chapter
                  );
                }
              }}
            >
              <span>
                {adjacentFreeChapters.next
                  ? `${adjacentFreeChapters.next.bookName} ${adjacentFreeChapters.next.chapter}`
                  : 'Fin'}
              </span>
              <ChevronRight size={16} />
            </button>
          </div>
        ) : isCurrentDone ? (
          <div className="reader-footer-split">
            <button
              type="button"
              className="reader-unmark-btn"
              onClick={() =>
                currentChapter && onToggleChapter(target.day, currentChapter.key, false)
              }
            >
              Desmarcar
            </button>
            <button
              type="button"
              className="reader-complete-btn already-done"
              onClick={handleMarkChapterAndAdvance}
            >
              <Check size={18} />
              <span>
                {activeIndex < chapters.length - 1
                  ? `${currentChapter?.label} leído · Siguiente`
                  : `${currentChapter?.label} leído · Volver`}
              </span>
            </button>
          </div>
        ) : (
          <button
            type="button"
            className="reader-complete-btn"
            onClick={handleMarkChapterAndAdvance}
          >
            <Check size={18} />
            <span>
              {activeIndex < chapters.length - 1
                ? `Marcar ${currentChapter?.label} leído y seguir`
                : `Marcar ${currentChapter?.label} como leído`}
            </span>
          </button>
        )}
      </footer>
    </div>
  );
};
