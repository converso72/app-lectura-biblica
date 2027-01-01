import React, { useMemo, useState } from 'react';
import {
  Award,
  BookMarked,
  Calendar,
  Download,
  FileSpreadsheet,
  FileText,
  Flame,
  Share2,
  X,
} from 'lucide-react';
import { ProgressByPlan, ProgressMap, ReadingDay, ReadingPlan } from '../types';
import { getDayCompletionStats } from '../hooks/useReadingStore';
import { formatShortDate, getCalendarDateForPlanDay } from '../utils/datePlan';
import {
  buildMultiPlanCsvReport,
  buildMultiPlanTextReport,
  buildProgressCsvReport,
  buildProgressTextReport,
  computePlanReportStats,
  MultiPlanReportEntry,
} from '../utils/progressReport';
import { shareText } from '../utils/shareUtils';
import {
  isNativeAndroidMedia,
  shareReportFileNative,
} from '../utils/nativeMedia';

interface EvolutionViewProps {
  plan: ReadingDay[];
  planName: string;
  progress: ProgressMap;
  allPlans?: ReadingPlan[];
  progressByPlan?: ProgressByPlan;
  activePlanId?: string;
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

function downloadTextWeb(content: string, fileName: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function hasAnyReadChapter(pMap?: ProgressMap): boolean {
  if (!pMap) return false;
  return Object.values(pMap).some((dayMap) =>
    dayMap && Object.values(dayMap).some(Boolean)
  );
}

export const EvolutionView: React.FC<EvolutionViewProps> = ({
  plan,
  planName,
  progress,
  allPlans,
  progressByPlan,
  activePlanId,
  todayPlanDay,
  startDate,
  stats,
  onJumpToDay,
}) => {
  const [showExportModal, setShowExportModal] = useState(false);
  const [includeAllDays, setIncludeAllDays] = useState(false);
  const [includeAllPlans, setIncludeAllPlans] = useState(true);
  const [exportFeedback, setExportFeedback] = useState<string | null>(null);

  const startedPlanEntries = useMemo<MultiPlanReportEntry[]>(() => {
    if (!allPlans || !progressByPlan) return [];
    const list: MultiPlanReportEntry[] = [];
    for (const p of allPlans) {
      const pMap = progressByPlan[p.id] || {};
      const isActive = p.id === activePlanId;
      if (isActive || hasAnyReadChapter(pMap)) {
        const clampedToday = Math.min(p.days.length, Math.max(1, todayPlanDay));
        list.push({
          planId: p.id,
          planName: p.name,
          plan: p.days,
          progress: pMap,
          todayPlanDay: clampedToday,
          stats: isActive
            ? stats
            : computePlanReportStats(p.days, pMap, clampedToday),
        });
      }
    }
    return list;
  }, [allPlans, progressByPlan, activePlanId, todayPlanDay, stats]);

  const exportMulti = includeAllPlans && startedPlanEntries.length > 1;

  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset =
    circumference - (Math.min(100, stats.percentYear) / 100) * circumference;

  const todaySlug = new Date().toISOString().slice(0, 10);
  const safePlanSlug = planName
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\w\d]+/g, '_')
    .toLowerCase()
    .slice(0, 28);

  const handleExportTxt = async () => {
    const content = exportMulti
      ? buildMultiPlanTextReport({
          entries: startedPlanEntries,
          startDate,
          includeAllDays,
        })
      : buildProgressTextReport({
          plan,
          planName,
          progress,
          todayPlanDay,
          startDate,
          stats,
          includeAllDays,
        });
    const fileName = exportMulti
      ? `informe_todos_los_planes_${todaySlug}.txt`
      : `informe_${safePlanSlug}_${todaySlug}.txt`;

    try {
      if (isNativeAndroidMedia()) {
        await shareReportFileNative(
          content,
          fileName,
          'text/plain',
          exportMulti
            ? `Informe multiplan (${startedPlanEntries.length} planes)`
            : `Informe de lectura · ${planName}`
        );
        setExportFeedback('Elige dónde guardar o enviar tu informe (.txt).');
      } else {
        downloadTextWeb(content, fileName, 'text/plain;charset=utf-8');
        setExportFeedback('Informe descargado (.txt).');
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : '';
      setExportFeedback(msg || 'No se pudo exportar el informe.');
    }
  };

  const handleExportCsv = async () => {
    const content = exportMulti
      ? buildMultiPlanCsvReport({
          entries: startedPlanEntries,
          startDate,
        })
      : buildProgressCsvReport({
          plan,
          progress,
          startDate,
        });
    const fileName = exportMulti
      ? `informe_todos_los_planes_${todaySlug}.csv`
      : `informe_${safePlanSlug}_${todaySlug}.csv`;

    try {
      if (isNativeAndroidMedia()) {
        await shareReportFileNative(
          content,
          fileName,
          'text/csv',
          exportMulti
            ? `Informe CSV multiplan (${startedPlanEntries.length} planes)`
            : `Informe CSV · ${planName}`
        );
        setExportFeedback('Elige dónde guardar o enviar tu tabla (.csv).');
      } else {
        downloadTextWeb(content, fileName, 'text/csv;charset=utf-8');
        setExportFeedback('Tabla CSV descargada (lista para Excel / Sheets).');
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : '';
      setExportFeedback(msg || 'No se pudo exportar el CSV.');
    }
  };

  const handleShareTextSummary = async () => {
    const content = exportMulti
      ? buildMultiPlanTextReport({
          entries: startedPlanEntries,
          startDate,
          includeAllDays,
        })
      : buildProgressTextReport({
          plan,
          planName,
          progress,
          todayPlanDay,
          startDate,
          stats,
          includeAllDays,
        });
    try {
      const res = await shareText(
        exportMulti
          ? `Progreso · ${startedPlanEntries.length} planes`
          : `Progreso · ${planName}`,
        content
      );
      setExportFeedback(
        res === 'copied'
          ? 'Informe copiado al portapapeles.'
          : 'Informe listo para compartir.'
      );
    } catch {
      setExportFeedback('No se pudo compartir el informe.');
    }
  };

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
      <header className="evo-header evo-header-with-action">
        <div>
          <span className="day-eyebrow">EVOLUCIÓN DEL PLAN</span>
          <h1 className="evo-title">{planName}</h1>
        </div>

        <button
          type="button"
          className="evo-export-btn"
          onClick={() => {
            setExportFeedback(null);
            setShowExportModal(true);
          }}
        >
          <Download size={15} />
          <span>Exportar informe</span>
        </button>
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

      {/* Export Reading Progress Report Modal */}
      {showExportModal && (
        <div
          className="reader-modal-backdrop"
          onClick={() => setShowExportModal(false)}
        >
          <div
            className="reader-modal-sheet"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="reader-modal-header">
              <div>
                <span className="reader-section-label">EXPORTAR INFORME</span>
                <h3 className="reader-modal-title">{planName}</h3>
              </div>
              <button
                type="button"
                className="reader-icon-btn"
                aria-label="Cerrar"
                onClick={() => setShowExportModal(false)}
              >
                <X size={18} />
              </button>
            </div>

            <p className="setting-desc" style={{ margin: 0 }}>
              Genera un informe detallado con tu avance general, racha, resumen por sección y el estado día a día de lo que has leído y lo que te falta.
            </p>

            {startedPlanEntries.length > 1 && (
              <label className="gdrive-toggle-row">
                <input
                  type="checkbox"
                  checked={includeAllPlans}
                  onChange={(e) => setIncludeAllPlans(e.target.checked)}
                />
                <span>
                  Incluir todos los planes en curso ({startedPlanEntries.length} planes)
                </span>
              </label>
            )}

            <label className="gdrive-toggle-row">
              <input
                type="checkbox"
                checked={includeAllDays}
                onChange={(e) => setIncludeAllDays(e.target.checked)}
              />
              <span>
                Incluir también los días futuros (plan completo de {stats.totalDays} días)
              </span>
            </label>

            <div className="gdrive-file-actions">
              <button
                type="button"
                className="proposal-approve-btn"
                onClick={() => void handleShareTextSummary()}
              >
                <Share2 size={16} />
                <span>Compartir resumen (texto / WhatsApp)</span>
              </button>

              <button
                type="button"
                className="secondary-btn"
                onClick={() => void handleExportTxt()}
              >
                <FileText size={16} />
                <span>Exportar informe (.txt)</span>
              </button>

              <button
                type="button"
                className="secondary-btn"
                onClick={() => void handleExportCsv()}
              >
                <FileSpreadsheet size={16} />
                <span>Exportar tabla Excel / Sheets (.csv)</span>
              </button>
            </div>

            {exportFeedback && <p className="status-feedback">{exportFeedback}</p>}
          </div>
        </div>
      )}
    </div>
  );
};
