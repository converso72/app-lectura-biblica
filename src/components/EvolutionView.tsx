import React from 'react';
import { Award, Flame, BookMarked, Calendar } from 'lucide-react';
import { ProgressMap, ReadingDay } from '../types';
import { getDayCompletionStats } from '../hooks/useReadingStore';
import { formatShortDate, getCalendarDateForPlanDay } from '../utils/datePlan';

interface EvolutionViewProps {
  plan: ReadingDay[];
  planName: string;
  progress: ProgressMap;
  todayPlanDay: number;
  startDate: string;
  stats: {
    totalDays: number;
    completedDays: number;
    partialDays: number;
    totalChaptersRead: number;
    totalChaptersYear: number;
    percentYear: number;
    currentStreak: number;
    bestStreak: number;
    sections: {
      at: { read: number; total: number };
      nt: { read: number; total: number };
      psalm: { read: number; total: number };
      proverb: { read: number; total: number };
    };
  };
  onJumpToDay: (day: number) => void;
}

const MONTH_LENGTHS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

export const EvolutionView: React.FC<EvolutionViewProps> = ({
  plan,
  planName,
  progress,
  todayPlanDay,
  startDate,
  stats,
  onJumpToDay,
}) => {
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset =
    circumference - (Math.min(100, stats.percentYear) / 100) * circumference;

  const months: { index: number; label: string; days: ReadingDay[] }[] = [];
  if (plan.length === 365) {
    let cursor = 0;
    MONTH_LENGTHS.forEach((len, idx) => {
      const slice = plan.slice(cursor, cursor + len);
      if (slice.length > 0) {
        const firstDate = getCalendarDateForPlanDay(startDate, slice[0].day);
        const lastDate = getCalendarDateForPlanDay(startDate, slice[slice.length - 1].day);
        months.push({
          index: idx + 1,
          label: `${formatShortDate(firstDate)} – ${formatShortDate(lastDate)}`,
          days: slice,
        });
      }
      cursor += len;
    });
  } else {
    for (let i = 0; i < plan.length; i += 30) {
      const slice = plan.slice(i, i + 30);
      const firstDate = getCalendarDateForPlanDay(startDate, slice[0].day);
      const lastDate = getCalendarDateForPlanDay(startDate, slice[slice.length - 1].day);
      months.push({
        index: months.length + 1,
        label: `${formatShortDate(firstDate)} – ${formatShortDate(lastDate)}`,
        days: slice,
      });
    }
  }

  const sectionRows = [
    {
      name: 'Antiguo Testamento',
      sub: 'Antiguo Testamento',
      read: stats.sections.at.read,
      total: stats.sections.at.total,
      barClass: 'bar-at',
    },
    {
      name: 'Nuevo Testamento',
      sub: 'Nuevo Testamento',
      read: stats.sections.nt.read,
      total: stats.sections.nt.total,
      barClass: 'bar-nt',
    },
    {
      name: 'Salmos',
      sub: 'Salmos',
      read: stats.sections.psalm.read,
      total: stats.sections.psalm.total,
      barClass: 'bar-psalm',
    },
    {
      name: 'Proverbios',
      sub: 'Proverbios',
      read: stats.sections.proverb.read,
      total: stats.sections.proverb.total,
      barClass: 'bar-proverb',
    },
  ].filter((s) => s.total > 0);

  return (
    <div className="view-container">
      <header className="evo-header">
        <span className="day-eyebrow">EVOLUCIÓN DEL PLAN</span>
        <h1 className="evo-title">{planName}</h1>
      </header>

      {/* Hero Ring Card */}
      <section className="hero-stats-card">
        <div className="ring-wrap">
          <svg width="128" height="128" viewBox="0 0 128 128">
            <circle
              cx="64"
              cy="64"
              r={radius}
              fill="none"
              stroke="var(--border-soft)"
              strokeWidth="10"
            />
            <circle
              cx="64"
              cy="64"
              r={radius}
              fill="none"
              stroke="var(--accent-green)"
              strokeWidth="10"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
              transform="rotate(-90 64 64)"
              style={{ transition: 'stroke-dashoffset 0.6s ease' }}
            />
          </svg>
          <div className="ring-center">
            <span className="ring-percent">{stats.percentYear.toFixed(1)}%</span>
            <span className="ring-days">{stats.completedDays}/{stats.totalDays} días</span>
          </div>
        </div>

        <div className="kpi-grid">
          <div className="kpi-item">
            <div className="kpi-icon streak">
              <Flame size={16} />
            </div>
            <div>
              <div className="kpi-val">{stats.currentStreak} días</div>
              <div className="kpi-lbl">Racha actual</div>
            </div>
          </div>

          <div className="kpi-item">
            <div className="kpi-icon best">
              <Award size={16} />
            </div>
            <div>
              <div className="kpi-val">{stats.bestStreak} días</div>
              <div className="kpi-lbl">Mejor racha</div>
            </div>
          </div>

          <div className="kpi-item">
            <div className="kpi-icon chapters">
              <BookMarked size={16} />
            </div>
            <div>
              <div className="kpi-val">{stats.totalChaptersRead.toLocaleString('es-ES')}</div>
              <div className="kpi-lbl">de {stats.totalChaptersYear.toLocaleString('es-ES')} cap.</div>
            </div>
          </div>

          <div className="kpi-item">
            <div className="kpi-icon today">
              <Calendar size={16} />
            </div>
            <div>
              <div className="kpi-val">Día {todayPlanDay}</div>
              <div className="kpi-lbl">Meta de hoy</div>
            </div>
          </div>
        </div>
      </section>

      {/* Section Breakdown */}
      <section className="evo-card">
        <h2 className="evo-section-title">Progreso por sección</h2>
        <div className="section-bars-list">
          {sectionRows.map((sec) => {
            const pct = Math.min(100, (sec.read / sec.total) * 100);
            return (
              <div key={sec.name} className="section-bar-row">
                <div className="section-bar-meta">
                  <div>
                    <span className="sec-name">{sec.name}</span>
                    <span className="sec-sub"> · {sec.sub}</span>
                  </div>
                  <span className="sec-nums">
                    {sec.read.toLocaleString('es-ES')} / {sec.total.toLocaleString('es-ES')}
                  </span>
                </div>
                <div className="progress-track thin">
                  <div
                    className={`progress-fill ${sec.barClass}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 365-Day Heatmap */}
      <section className="evo-card">
        <div className="heatmap-header">
          <h2 className="evo-section-title">Mapa del plan ({stats.totalDays} días)</h2>
          <div className="heatmap-legend">
            <span><i className="leg-dot empty" /> Sin leer</span>
            <span><i className="leg-dot partial" /> Parcial</span>
            <span><i className="leg-dot full" /> Completo</span>
          </div>
        </div>
        <p className="heatmap-hint">Toca cualquier día para abrir su lectura.</p>

        <div className="months-grid">
          {months.map((m) => (
            <div key={m.index} className="month-block">
              <div className="month-label">
                <span>Mes {m.index}</span>
                <span className="month-dates">{m.label}</span>
              </div>
              <div className="days-cells-grid">
                {m.days.map((d) => {
                  const { read, isComplete } = getDayCompletionStats(d, progress[d.day]);
                  const stateClass = isComplete ? 'full' : read > 0 ? 'partial' : 'empty';
                  const isToday = d.day === todayPlanDay;
                  return (
                    <button
                      key={d.day}
                      type="button"
                      title={`Día ${d.day}: ${d.at}`}
                      className={`day-cell ${stateClass} ${isToday ? 'is-today' : ''}`}
                      onClick={() => onJumpToDay(d.day)}
                    >
                      {d.day}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
