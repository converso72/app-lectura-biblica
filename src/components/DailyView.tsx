import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  History,
  Sparkles,
} from 'lucide-react';
import {
  BibleVersion,
  DayChapterMap,
  ReaderTarget,
  ReadingDay,
  SectionKey,
} from '../types';
import {
  formatShortDate,
  formatSpanishDate,
  getCalendarDateForPlanDay,
} from '../utils/datePlan';
import { getSectionChapters } from '../utils/bibleParser';
import {
  getDayCompletionStats,
  PendingDayGroup,
  SECTION_LABELS,
} from '../hooks/useReadingStore';

interface DailyViewProps {
  dayData: ReadingDay;
  totalDays: number;
  activePlanName: string;
  sectionLabels?: Partial<Record<SectionKey, string>>;
  todayPlanDay: number;
  startDate: string;
  version: BibleVersion;
  dayProgress?: DayChapterMap;
  pendingDays: PendingDayGroup[];
  onSelectDay: (day: number) => void;
  onToggleChapter: (day: number, chapterKey: string) => void;
  onMarkSection: (day: number, section: SectionKey, ref: string, complete: boolean) => void;
  onMarkWholeDay: (day: number, complete: boolean) => void;
  onChangeVersion: (v: BibleVersion) => void;
  onOpenReader: (target: ReaderTarget) => void;
  onOpenPendingTab: () => void;
}

interface BlockConfig {
  key: SectionKey;
  label: string;
  passage: string;
  accentClass: string;
}

export const DailyView: React.FC<DailyViewProps> = ({
  dayData,
  totalDays,
  activePlanName,
  sectionLabels,
  todayPlanDay,
  startDate,
  version,
  dayProgress = {},
  pendingDays,
  onSelectDay,
  onToggleChapter,
  onMarkSection,
  onMarkWholeDay,
  onChangeVersion,
  onOpenReader,
  onOpenPendingTab,
}) => {
  const [showPending, setShowPending] = useState(true);

  const labelFor = (key: SectionKey) =>
    sectionLabels?.[key] || SECTION_LABELS[key];

  const calendarDate = getCalendarDateForPlanDay(startDate, dayData.day);
  const { read: readChapters, total: totalDayChapters, isComplete: allDone } =
    useMemo(() => getDayCompletionStats(dayData, dayProgress), [dayData, dayProgress]);
  const isToday = dayData.day === todayPlanDay;

  const totalPendingChapters = useMemo(
    () => pendingDays.reduce((acc, g) => acc + g.pendingChapters.length, 0),
    [pendingDays]
  );

  const blocks: BlockConfig[] = [
    {
      key: 'at' as SectionKey,
      label: labelFor('at'),
      passage: dayData.at,
      accentClass: 'tag-at',
    },
    {
      key: 'nt' as SectionKey,
      label: labelFor('nt'),
      passage: dayData.nt,
      accentClass: 'tag-nt',
    },
    {
      key: 'psalm' as SectionKey,
      label: labelFor('psalm'),
      passage: dayData.psalm,
      accentClass: 'tag-psalm',
    },
    {
      key: 'proverb' as SectionKey,
      label: labelFor('proverb'),
      passage: dayData.proverb,
      accentClass: 'tag-proverb',
    },
  ].filter((b) => b.passage.trim().length > 0);

  return (
    <div className="view-container">
      {/* Top Bar */}
      <header className="daily-header">
        <div className="header-top-row">
          <div className="day-badge-group">
            <span className="day-eyebrow">DÍA {dayData.day} DE {totalDays}</span>
            {!isToday && (
              <button
                type="button"
                className="today-pill-btn"
                onClick={() => onSelectDay(todayPlanDay)}
              >
                Ir a hoy
              </button>
            )}
          </div>

          <div className="version-segmented" role="group" aria-label="Versión bíblica">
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

        <div className="date-nav-row">
          <button
            type="button"
            className="icon-circle-btn"
            aria-label="Día anterior"
            disabled={dayData.day <= 1}
            onClick={() => onSelectDay(Math.max(1, dayData.day - 1))}
          >
            <ChevronLeft size={20} />
          </button>

          <div className="date-title-center">
            <h1 className="date-heading">{formatSpanishDate(calendarDate)}</h1>
            <p className="date-sub">
              {activePlanName} · {totalDayChapters} {totalDayChapters === 1 ? 'capítulo' : 'capítulos'}
            </p>
          </div>

          <button
            type="button"
            className="icon-circle-btn"
            aria-label="Día siguiente"
            disabled={dayData.day >= totalDays}
            onClick={() => onSelectDay(Math.min(totalDays, dayData.day + 1))}
          >
            <ChevronRight size={20} />
          </button>
        </div>

        {/* Daily Progress Bar */}
        <div className="daily-progress-wrap">
          <div className="daily-progress-meta">
            <span>
              {readChapters} de {totalDayChapters} capítulos leídos
            </span>
            <span>
              {totalDayChapters > 0 ? Math.round((readChapters / totalDayChapters) * 100) : 0}%
            </span>
          </div>
          <div className="progress-track">
            <div
              className={`progress-fill ${allDone ? 'complete' : ''}`}
              style={{
                width: `${totalDayChapters > 0 ? (readChapters / totalDayChapters) * 100 : 0}%`,
              }}
            />
          </div>
        </div>
      </header>

      {/* Pending Catch-Up Card (only shown on Today when there are unread chapters from earlier days) */}
      {isToday && totalPendingChapters > 0 && (
        <section className="pending-recovery-card">
          <button
            type="button"
            className="pending-header-btn"
            onClick={() => setShowPending((s) => !s)}
          >
            <div className="pending-title-row">
              <div className="pending-icon-wrap">
                <History size={16} />
              </div>
              <div className="pending-text-col">
                <strong>Lecturas por recuperar ({totalPendingChapters} cap.)</strong>
                <span>Capítulos pendientes de días anteriores</span>
              </div>
            </div>
            {showPending ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
          </button>

          <button
            type="button"
            className="pending-open-tab-btn"
            onClick={onOpenPendingTab}
          >
            Ver todos en Pendientes →
          </button>

          {showPending && (
            <div className="pending-groups-list">
              {pendingDays.map(({ dayData: pDay, pendingChapters }) => {
                const pDate = getCalendarDateForPlanDay(startDate, pDay.day);
                return (
                  <div key={pDay.day} className="pending-day-group">
                    <div className="pending-day-meta">
                      <button
                        type="button"
                        className="pending-day-link"
                        onClick={() => onSelectDay(pDay.day)}
                      >
                        Día {pDay.day} ({formatShortDate(pDate)})
                      </button>
                      <button
                        type="button"
                        className="pending-mark-day-btn"
                        onClick={() => onMarkWholeDay(pDay.day, true)}
                      >
                        Marcar día
                      </button>
                    </div>
                    <div className="chapter-chips-grid">
                      {pendingChapters.map((ch) => (
                        <div key={ch.key} className="chapter-chip pending-chip">
                          <button
                            type="button"
                            className="chip-check"
                            aria-label={`Marcar ${ch.label} como leído`}
                            onClick={() => onToggleChapter(pDay.day, ch.key)}
                          >
                            <Check size={12} strokeWidth={3} />
                          </button>
                          <button
                            type="button"
                            className="chip-label"
                            onClick={() =>
                              onOpenReader({
                                day: pDay.day,
                                section: ch.section,
                                sectionTitle: SECTION_LABELS[ch.section],
                                passageRef: pDay[ch.section],
                                initialChapterIndex: ch.indexInSection,
                              })
                            }
                          >
                            {ch.label}
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Completion Banner */}
      {allDone && (
        <div className="completion-banner">
          <div className="completion-icon">
            <Sparkles size={18} />
          </div>
          <div>
            <strong>¡Lectura del día completada!</strong>
            <p>Has terminado los {totalDayChapters} capítulos de hoy.</p>
          </div>
        </div>
      )}

      {/* Reading Cards */}
      <div className="reading-cards-list">
        {blocks.map((block) => {
          const chapters = getSectionChapters(block.key, block.passage);
          const readInSection = chapters.filter((ch) => Boolean(dayProgress[ch.key])).length;
          const sectionDone = chapters.length > 0 && readInSection === chapters.length;
          const firstUnreadIdx = chapters.findIndex((ch) => !dayProgress[ch.key]);

          return (
            <article
              key={block.key}
              className={`reading-card-v2 ${sectionDone ? 'is-checked' : ''}`}
            >
              <div className="card-v2-header">
                <div className="reading-card-top">
                  <span className={`section-tag ${block.accentClass}`}>
                    {block.label}
                  </span>
                  <span className="chapter-count">
                    {readInSection}/{chapters.length}{' '}
                    {chapters.length === 1 ? 'cap.' : 'cap.'}
                  </span>
                </div>

                <button
                  type="button"
                  className={`check-circle small ${sectionDone ? 'checked' : ''}`}
                  aria-label={
                    sectionDone
                      ? `Desmarcar ${block.passage}`
                      : `Marcar todo ${block.passage} como leído`
                  }
                  onClick={() =>
                    onMarkSection(dayData.day, block.key, block.passage, !sectionDone)
                  }
                >
                  {sectionDone && <Check size={16} strokeWidth={2.75} />}
                </button>
              </div>

              <div className="card-v2-title-row">
                <h2 className="passage-title">{block.passage}</h2>
                <button
                  type="button"
                  className="read-inline-btn"
                  onClick={() =>
                    onOpenReader({
                      day: dayData.day,
                      section: block.key,
                      sectionTitle: block.label,
                      passageRef: block.passage,
                      initialChapterIndex: firstUnreadIdx >= 0 ? firstUnreadIdx : 0,
                    })
                  }
                >
                  <BookOpen size={14} />
                  <span>Leer</span>
                </button>
              </div>

              {/* Individual Chapters */}
              <div className="chapter-chips-grid">
                {chapters.map((ch, idx) => {
                  const isChDone = Boolean(dayProgress[ch.key]);
                  return (
                    <div
                      key={ch.key}
                      className={`chapter-chip ${isChDone ? 'done' : ''}`}
                    >
                      <button
                        type="button"
                        className={`chip-check ${isChDone ? 'checked' : ''}`}
                        aria-label={
                          isChDone
                            ? `Desmarcar ${ch.label}`
                            : `Marcar ${ch.label} como leído`
                        }
                        onClick={() => onToggleChapter(dayData.day, ch.key)}
                      >
                        {isChDone && <Check size={12} strokeWidth={3} />}
                      </button>
                      <button
                        type="button"
                        className="chip-label"
                        onClick={() =>
                          onOpenReader({
                            day: dayData.day,
                            section: block.key,
                            sectionTitle: block.label,
                            passageRef: block.passage,
                            initialChapterIndex: idx,
                          })
                        }
                      >
                        {ch.label}
                      </button>
                    </div>
                  );
                })}
              </div>
            </article>
          );
        })}
      </div>

      {/* Quick Toggle Whole Day */}
      <div className="daily-footer-action">
        <button
          type="button"
          className={`whole-day-btn ${allDone ? 'is-done' : ''}`}
          onClick={() => onMarkWholeDay(dayData.day, !allDone)}
        >
          <Check size={17} />
          <span>{allDone ? 'Desmarcar todo el día' : 'Marcar todo el día como leído'}</span>
        </button>
      </div>
    </div>
  );
};
