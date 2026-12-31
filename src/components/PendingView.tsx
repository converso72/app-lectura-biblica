import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Check,
  CheckCircle2,
  Clock,
  Play,
  Sparkles,
} from 'lucide-react';
import { DayChapterItem, ProgressMap, ReaderTarget, SectionKey } from '../types';
import {
  getDayCompletionStats,
  PendingDayGroup,
  SECTION_LABELS,
} from '../hooks/useReadingStore';
import { formatSpanishDate, getCalendarDateForPlanDay } from '../utils/datePlan';

interface PendingViewProps {
  pendingDays: PendingDayGroup[];
  progress: ProgressMap;
  startDate: string;
  onToggleChapter: (day: number, chapterKey: string) => void;
  onMarkWholeDay: (day: number, complete: boolean) => void;
  onOpenReader: (target: ReaderTarget) => void;
  onJumpToDay: (day: number) => void;
  onGoToday: () => void;
}

type SectionFilter = 'all' | SectionKey;

const SECTION_SHORT: Record<SectionKey, string> = {
  at: 'AT',
  nt: 'NT',
  psalm: 'Salmos',
  proverb: 'Proverbios',
};

const SECTION_TAG_CLASS: Record<SectionKey, string> = {
  at: 'tag-at',
  nt: 'tag-nt',
  psalm: 'tag-psalm',
  proverb: 'tag-proverb',
};

export const PendingView: React.FC<PendingViewProps> = ({
  pendingDays,
  progress,
  startDate,
  onToggleChapter,
  onMarkWholeDay,
  onOpenReader,
  onJumpToDay,
  onGoToday,
}) => {
  const [filter, setFilter] = useState<SectionFilter>('all');

  const totalPending = useMemo(
    () => pendingDays.reduce((acc, g) => acc + g.pendingChapters.length, 0),
    [pendingDays]
  );

  const filteredGroups = useMemo(() => {
    if (filter === 'all') return pendingDays;
    return pendingDays
      .map((g) => ({
        ...g,
        pendingChapters: g.pendingChapters.filter((ch) => ch.section === filter),
      }))
      .filter((g) => g.pendingChapters.length > 0);
  }, [pendingDays, filter]);

  // First unread chapter overall (for quick "Continuar recuperando" button)
  const firstPending = useMemo(() => {
    const firstGroup = filteredGroups[0] || pendingDays[0];
    if (!firstGroup || firstGroup.pendingChapters.length === 0) return null;
    return {
      dayData: firstGroup.dayData,
      chapter: firstGroup.pendingChapters[0],
    };
  }, [filteredGroups, pendingDays]);

  return (
    <div className="view-container">
      <header className="evo-header">
        <span className="day-eyebrow">RECUPERAR LECTURAS</span>
        <h1 className="evo-title">Capítulos pendientes</h1>
      </header>

      {totalPending === 0 ? (
        <section className="caught-up-card">
          <div className="caught-up-icon">
            <CheckCircle2 size={34} />
          </div>
          <h2>¡Estás completamente al día!</h2>
          <p>
            No tienes ningún capítulo pendiente de días anteriores. Sigue disfrutando tu lectura diaria con calma.
          </p>
          <button type="button" className="caught-up-btn" onClick={onGoToday}>
            <Sparkles size={16} />
            <span>Ir a la lectura de hoy</span>
          </button>
        </section>
      ) : (
        <>
          {/* Serene Summary Hero */}
          <section className="pending-hero-card">
            <div className="pending-hero-top">
              <div className="pending-hero-stat">
                <div className="pending-hero-icon">
                  <Clock size={20} />
                </div>
                <div>
                  <div className="pending-hero-num">
                    {totalPending} {totalPending === 1 ? 'capítulo' : 'capítulos'}
                  </div>
                  <div className="pending-hero-sub">
                    en {pendingDays.length}{' '}
                    {pendingDays.length === 1 ? 'día incompleto' : 'días incompletos'}
                  </div>
                </div>
              </div>
            </div>

            {firstPending && (
              <button
                type="button"
                className="catchup-primary-btn"
                onClick={() =>
                  onOpenReader({
                    day: firstPending.dayData.day,
                    section: firstPending.chapter.section,
                    sectionTitle: SECTION_LABELS[firstPending.chapter.section],
                    passageRef: firstPending.dayData[firstPending.chapter.section],
                    initialChapterIndex: firstPending.chapter.indexInSection,
                  })
                }
              >
                <Play size={16} fill="currentColor" />
                <span>
                  Leer siguiente: {firstPending.chapter.label} (Día {firstPending.dayData.day})
                </span>
              </button>
            )}
          </section>

          {/* Section Filter Pills */}
          <div className="filter-pills-row" role="group" aria-label="Filtrar por sección">
            {(['all', 'at', 'nt', 'psalm', 'proverb'] as SectionFilter[]).map((key) => (
              <button
                key={key}
                type="button"
                className={`filter-pill ${filter === key ? 'active' : ''}`}
                onClick={() => setFilter(key)}
              >
                {key === 'all' ? 'Todos' : SECTION_SHORT[key]}
              </button>
            ))}
          </div>

          {/* Incomplete Day Cards */}
          {filteredGroups.length === 0 ? (
            <div className="pending-empty-filter">
              <p>No hay capítulos pendientes en esta sección.</p>
            </div>
          ) : (
            <div className="pending-timeline">
              {filteredGroups.map(({ dayData, pendingChapters }) => {
                const calDate = getCalendarDateForPlanDay(startDate, dayData.day);
                const { read, total } = getDayCompletionStats(
                  dayData,
                  progress[dayData.day]
                );
                const pct = total > 0 ? (read / total) * 100 : 0;

                // Group pending chapters of this day by section for visual clarity
                const bySection = (['at', 'nt', 'psalm', 'proverb'] as SectionKey[])
                  .map((sec) => ({
                    section: sec,
                    items: pendingChapters.filter((c) => c.section === sec),
                  }))
                  .filter((g) => g.items.length > 0);

                return (
                  <article key={dayData.day} className="pending-day-card">
                    <div className="pdc-header">
                      <div>
                        <div className="pdc-day-row">
                          <span className="pdc-day-badge">Día {dayData.day}</span>
                          <span className="pdc-date">{formatSpanishDate(calDate)}</span>
                        </div>
                        <span className="pdc-progress-text">
                          {read} de {total} capítulos leídos · faltan {total - read}
                        </span>
                      </div>

                      <div className="pdc-actions">
                        <button
                          type="button"
                          className="pdc-btn-ghost"
                          onClick={() => onJumpToDay(dayData.day)}
                        >
                          Ver día
                        </button>
                        <button
                          type="button"
                          className="pdc-btn-complete"
                          onClick={() => onMarkWholeDay(dayData.day, true)}
                        >
                          <Check size={13} />
                          <span>Completar</span>
                        </button>
                      </div>
                    </div>

                    <div className="progress-track thin">
                      <div className="progress-fill" style={{ width: `${pct}%` }} />
                    </div>

                    <div className="pdc-sections-list">
                      {bySection.map(({ section, items }) => (
                        <div key={section} className="pdc-section-block">
                          <span className={`section-tag ${SECTION_TAG_CLASS[section]}`}>
                            {SECTION_LABELS[section]}
                          </span>
                          <div className="chapter-chips-grid">
                            {items.map((ch: DayChapterItem) => (
                              <div key={ch.key} className="chapter-chip pending-soft-chip">
                                <button
                                  type="button"
                                  className="chip-check"
                                  aria-label={`Marcar ${ch.label} como leído`}
                                  onClick={() => onToggleChapter(dayData.day, ch.key)}
                                >
                                  <Check size={12} strokeWidth={3} />
                                </button>
                                <button
                                  type="button"
                                  className="chip-label"
                                  onClick={() =>
                                    onOpenReader({
                                      day: dayData.day,
                                      section: ch.section,
                                      sectionTitle: SECTION_LABELS[ch.section],
                                      passageRef: dayData[ch.section],
                                      initialChapterIndex: ch.indexInSection,
                                    })
                                  }
                                >
                                  <BookOpen size={11} className="chip-book-ico" />
                                  <span>{ch.label}</span>
                                </button>
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
};
