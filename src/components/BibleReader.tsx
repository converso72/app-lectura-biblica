import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Loader2,
  Maximize2,
  Minimize2,
  Minus,
  Plus,
  RefreshCw,
  X,
} from 'lucide-react';
import {
  BibleVersion,
  DayChapterMap,
  ReaderTarget,
  ReaderTheme,
  Verse,
} from '../types';
import {
  getBibleGatewayUrl,
  getSectionChapters,
} from '../utils/bibleParser';
import { fetchChapter } from '../utils/bibleApi';

interface BibleReaderProps {
  target: ReaderTarget;
  version: BibleVersion;
  theme: ReaderTheme;
  fontSize: number;
  dayProgress: DayChapterMap;
  isSplitMode?: boolean;
  isExpanded?: boolean;
  onToggleExpand?: () => void;
  onClose: () => void;
  onChangeVersion: (v: BibleVersion) => void;
  onChangeTheme: (t: ReaderTheme) => void;
  onChangeFontSize: (size: number) => void;
  onToggleChapter: (day: number, chapterKey: string, forceValue?: boolean) => void;
}

export const BibleReader: React.FC<BibleReaderProps> = ({
  target,
  version,
  theme,
  fontSize,
  dayProgress,
  isSplitMode = false,
  isExpanded = false,
  onToggleExpand,
  onClose,
  onChangeVersion,
  onChangeTheme,
  onChangeFontSize,
  onToggleChapter,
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

  const currentChapter = chapters[activeIndex] || chapters[0];
  const isCurrentDone = currentChapter ? Boolean(dayProgress[currentChapter.key]) : false;

  useEffect(() => {
    setActiveIndex(target.initialChapterIndex ?? 0);
  }, [target.passageRef, target.initialChapterIndex]);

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
          scrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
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
  }, [version, currentChapter, reloadTick]);

  const handleMarkChapterAndAdvance = () => {
    if (!currentChapter) return;
    onToggleChapter(target.day, currentChapter.key, true);

    // Find next unread chapter in this section, or close if all done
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
              Día {target.day} · {target.sectionTitle}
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

        {/* Typography & Theme Controls */}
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
      <div className="reader-scroll-area" ref={scrollRef}>
        <div className="scripture-container" style={{ fontSize: `${fontSize}px` }}>
          {currentChapter && (
            <h1 className="scripture-chapter-heading">{currentChapter.label}</h1>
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
              {verses.map((v) => (
                <p key={v.pk} className="verse-paragraph">
                  <sup className="verse-num">{v.verse}</sup>
                  <span>{v.text}</span>
                </p>
              ))}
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

      {/* Bottom Action Bar */}
      <footer className="reader-footer">
        {isCurrentDone ? (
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
