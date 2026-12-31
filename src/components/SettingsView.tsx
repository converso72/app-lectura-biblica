import React, { useRef, useState } from 'react';
import {
  Calendar,
  Check,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  Layers,
  Loader2,
  RotateCcw,
  Smartphone,
  Sparkles,
  Tablet,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  AIProposal,
  AIProviderId,
  AppSettings,
  BibleVersion,
  ProgressMap,
  ReadingPlan,
} from '../types';
import { AI_PROVIDERS, generateBiblePlanWithAI } from '../utils/aiPlanner';
import { formatSpanishDate, parseIsoLocal } from '../utils/datePlan';
import { isNativeAndroid } from '../utils/nativeAndroid';

interface SettingsViewProps {
  plans: ReadingPlan[];
  activePlan: ReadingPlan;
  settings: AppSettings;
  progress: ProgressMap;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onSelectPlan: (planId: string) => void;
  onAddCustomPlan: (proposal: AIProposal, activate: boolean) => void;
  onDeleteCustomPlan: (planId: string) => void;
  onResetProgress: () => void;
  onImportProgress: (progress: ProgressMap, settings?: Partial<AppSettings>) => void;
}

const QUICK_PROMPTS = [
  'Plan de 30 días leyendo los Evangelios y un Salmo cada día',
  'Plan de 90 días para leer todo el Nuevo Testamento en orden',
  'Plan de 21 días sobre sabiduría y ánimo con Proverbios, Salmos y Filipenses',
];

export const SettingsView: React.FC<SettingsViewProps> = ({
  plans,
  activePlan,
  settings,
  progress,
  onUpdateSettings,
  onSelectPlan,
  onAddCustomPlan,
  onDeleteCustomPlan,
  onResetProgress,
  onImportProgress,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // AI Builder state
  const [showKey, setShowKey] = useState(false);
  const [promptText, setPromptText] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [proposal, setProposal] = useState<AIProposal | null>(null);
  const [editablePlanName, setEditablePlanName] = useState('');

  const currentProviderMeta =
    AI_PROVIDERS.find((p) => p.id === settings.aiProvider) || AI_PROVIDERS[0];
  const currentApiKey = settings.aiKeys?.[settings.aiProvider] || '';

  const handleSetApiKey = (val: string) => {
    onUpdateSettings({
      aiKeys: {
        ...(settings.aiKeys || {}),
        [settings.aiProvider]: val,
      },
    });
  };

  const handleGeneratePlan = async () => {
    setAiLoading(true);
    setAiError(null);
    setProposal(null);
    try {
      const res = await generateBiblePlanWithAI(
        settings.aiProvider,
        currentApiKey,
        promptText
      );
      setProposal(res);
      setEditablePlanName(res.planName);
    } catch (err: unknown) {
      setAiError(
        err instanceof Error ? err.message : 'No se pudo generar el plan con la IA.'
      );
    } finally {
      setAiLoading(false);
    }
  };

  const handleApproveProposal = (activate: boolean) => {
    if (!proposal) return;
    onAddCustomPlan(
      { ...proposal, planName: editablePlanName.trim() || proposal.planName },
      activate
    );
    setProposal(null);
    setPromptText('');
    setStatusMsg(
      activate
        ? 'Plan alternativo creado y activado.'
        : 'Plan alternativo guardado en tu lista.'
    );
  };

  const handleExport = () => {
    const payload = {
      version: 2,
      exportedAt: new Date().toISOString(),
      activePlanId: activePlan.id,
      settings,
      progress,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `lectura-biblica-respaldo-${settings.startDate}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusMsg('Respaldo descargado correctamente.');
  };

  const handleImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (parsed && typeof parsed.progress === 'object') {
          onImportProgress(parsed.progress, parsed.settings);
          setStatusMsg('Progreso restaurado con éxito.');
        } else {
          setStatusMsg('El archivo no tiene el formato válido.');
        }
      } catch {
        setStatusMsg('No se pudo leer el archivo JSON.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const startDateObj = parseIsoLocal(settings.startDate);

  return (
    <div className="view-container">
      <header className="evo-header">
        <span className="day-eyebrow">CONFIGURACIÓN</span>
        <h1 className="evo-title">Planes y ajustes</h1>
      </header>

      {/* Plan Selector Card */}
      <section className="evo-card">
        <div className="setting-row-header">
          <Layers size={18} className="setting-icon" />
          <div>
            <h2 className="setting-title">Plan de lectura activo</h2>
            <p className="setting-desc">
              Cambia entre el plan principal de Julio Martínez o cualquier plan alternativo creado con IA. Cada plan conserva su propio progreso.
            </p>
          </div>
        </div>

        <div className="plans-list">
          {plans.map((p) => {
            const isActive = p.id === activePlan.id;
            return (
              <div
                key={p.id}
                className={`plan-option-card ${isActive ? 'active' : ''}`}
              >
                <button
                  type="button"
                  className="plan-option-main"
                  onClick={() => onSelectPlan(p.id)}
                >
                  <div className="plan-option-top">
                    <span className="plan-option-name">{p.name}</span>
                    <span className="plan-days-pill">{p.days.length} días</span>
                  </div>
                  <span className="plan-option-desc">{p.description}</span>
                  <div className="plan-option-badges">
                    {p.isBuiltIn ? (
                      <span className="plan-origin-tag builtin">Principal</span>
                    ) : (
                      <span className="plan-origin-tag ai">
                        IA · {p.provider?.toUpperCase()}
                      </span>
                    )}
                    {isActive && (
                      <span className="plan-active-tag">
                        <Check size={11} strokeWidth={3} /> Activo
                      </span>
                    )}
                  </div>
                </button>

                {!p.isBuiltIn && (
                  <button
                    type="button"
                    className="plan-delete-btn"
                    aria-label={`Eliminar ${p.name}`}
                    onClick={() => onDeleteCustomPlan(p.id)}
                  >
                    <Trash2 size={16} />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* AI Plan Generator Card */}
      <section className="evo-card ai-builder-card">
        <div className="setting-row-header">
          <Sparkles size={18} className="setting-icon" />
          <div>
            <h2 className="setting-title">Crear plan alternativo con IA</h2>
            <p className="setting-desc">
              Conecta tu API Key de Gemini, DeepSeek, OpenAI, Groq o Claude y pídele un plan a tu medida.
            </p>
          </div>
        </div>

        {/* Provider Pills */}
        <label className="field-label">Proveedor de IA</label>
        <div className="ai-providers-row">
          {AI_PROVIDERS.map((prov) => (
            <button
              key={prov.id}
              type="button"
              className={`ai-prov-pill ${
                settings.aiProvider === prov.id ? 'active' : ''
              }`}
              onClick={() => {
                onUpdateSettings({ aiProvider: prov.id as AIProviderId });
                setAiError(null);
              }}
            >
              {prov.name}
            </button>
          ))}
        </div>

        {/* API Key */}
        <label className="field-label" htmlFor="ai-key-input">
          API Key de {currentProviderMeta.name} ({currentProviderMeta.model})
        </label>
        <div className="api-key-wrap">
          <KeyRound size={15} className="api-key-ico" />
          <input
            id="ai-key-input"
            type={showKey ? 'text' : 'password'}
            className="api-key-input"
            placeholder={currentProviderMeta.placeholder}
            value={currentApiKey}
            onChange={(e) => handleSetApiKey(e.target.value)}
          />
          <button
            type="button"
            className="api-eye-btn"
            aria-label={showKey ? 'Ocultar clave' : 'Mostrar clave'}
            onClick={() => setShowKey((s) => !s)}
          >
            {showKey ? <EyeOff size={16} /> : <Eye size={16} />}
          </button>
        </div>

        {/* Prompt */}
        <label className="field-label" htmlFor="ai-prompt-input">
          ¿Qué plan de lectura quieres?
        </label>
        <textarea
          id="ai-prompt-input"
          className="ai-prompt-textarea"
          rows={3}
          placeholder="Ej: Créame un plan de 30 días para leer los 4 Evangelios junto con Salmos..."
          value={promptText}
          onChange={(e) => setPromptText(e.target.value)}
        />

        <div className="quick-prompts-list">
          {QUICK_PROMPTS.map((qp) => (
            <button
              key={qp}
              type="button"
              className="quick-prompt-chip"
              onClick={() => setPromptText(qp)}
            >
              {qp}
            </button>
          ))}
        </div>

        <button
          type="button"
          className="ai-generate-btn"
          disabled={aiLoading}
          onClick={handleGeneratePlan}
        >
          {aiLoading ? (
            <>
              <Loader2 size={17} className="spin" />
              <span>Diseñando tu plan con {currentProviderMeta.name}...</span>
            </>
          ) : (
            <>
              <Sparkles size={17} />
              <span>Generar propuesta con IA</span>
            </>
          )}
        </button>

        {aiError && <p className="ai-error-box">{aiError}</p>}

        {/* AI Proposal Preview & Approval */}
        {proposal && (
          <div className="ai-proposal-box">
            <div className="proposal-header">
              <span className="proposal-badge">Propuesta lista para aprobar</span>
              <span className="proposal-days">{proposal.days.length} días</span>
            </div>

            <p className="proposal-explanation">{proposal.explanation}</p>

            <label className="field-label" htmlFor="proposal-name-input">
              Nombre del plan
            </label>
            <input
              id="proposal-name-input"
              type="text"
              className="date-input"
              value={editablePlanName}
              onChange={(e) => setEditablePlanName(e.target.value)}
            />

            <div className="proposal-preview-days">
              {proposal.days.slice(0, 5).map((d) => {
                const parts = [d.at, d.nt, d.psalm, d.proverb].filter(Boolean);
                return (
                  <div key={d.day} className="proposal-day-row">
                    <strong>Día {d.day}:</strong>{' '}
                    <span>{parts.join(' · ')}</span>
                  </div>
                );
              })}
              {proposal.days.length > 5 && (
                <>
                  <div className="proposal-more">
                    ... ({proposal.days.length - 6} días intermedios) ...
                  </div>
                  {(() => {
                    const lastDay = proposal.days[proposal.days.length - 1];
                    const lastParts = [
                      lastDay.at,
                      lastDay.nt,
                      lastDay.psalm,
                      lastDay.proverb,
                    ].filter(Boolean);
                    return (
                      <div className="proposal-day-row">
                        <strong>Día {lastDay.day}:</strong>{' '}
                        <span>{lastParts.join(' · ')}</span>
                      </div>
                    );
                  })()}
                </>
              )}
            </div>

            <div className="proposal-actions">
              <button
                type="button"
                className="proposal-approve-btn"
                onClick={() => handleApproveProposal(true)}
              >
                <Check size={16} />
                <span>Aprobar y activar plan</span>
              </button>
              <div className="proposal-sub-actions">
                <button
                  type="button"
                  className="secondary-btn"
                  onClick={() => handleApproveProposal(false)}
                >
                  Solo guardar
                </button>
                <button
                  type="button"
                  className="secondary-btn"
                  onClick={() => setProposal(null)}
                >
                  Descartar
                </button>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Start Date Card */}
      <section className="evo-card">
        <div className="setting-row-header">
          <Calendar size={18} className="setting-icon" />
          <div>
            <h2 className="setting-title">Fecha de inicio</h2>
            <p className="setting-desc">
              El Día 1 de <strong>{activePlan.name}</strong> comienza el{' '}
              <strong>{formatSpanishDate(startDateObj)}</strong>.
            </p>
          </div>
        </div>
        <input
          type="date"
          className="date-input"
          value={settings.startDate}
          onChange={(e) => {
            if (e.target.value) {
              onUpdateSettings({ startDate: e.target.value });
            }
          }}
        />
      </section>

      {/* Bible Version Card */}
      <section className="evo-card">
        <h2 className="setting-title">Traducción predeterminada</h2>
        <p className="setting-desc">
          Elige la versión que prefieres al abrir los pasajes diarios.
        </p>
        <div className="version-cards-row">
          {([
            { id: 'RV1960', name: 'Reina-Valera 1960', short: 'RVR1960' },
            { id: 'NTV', name: 'Nueva Traducción Viviente', short: 'NTV' },
          ] as { id: BibleVersion; name: string; short: string }[]).map((v) => (
            <button
              key={v.id}
              type="button"
              className={`version-choice-btn ${settings.version === v.id ? 'active' : ''}`}
              onClick={() => onUpdateSettings({ version: v.id })}
            >
              <span className="vc-short">{v.short}</span>
              <span className="vc-name">{v.name}</span>
            </button>
          ))}
        </div>
      </section>

      {/* Install on Android Tip */}
      <section className="evo-card">
        <div className="setting-row-header">
          {isNativeAndroid() ? (
            <Tablet size={18} className="setting-icon" />
          ) : (
            <Smartphone size={18} className="setting-icon" />
          )}
          <div>
            {isNativeAndroid() ? (
              <>
                <h2 className="setting-title">App Android (Smartphone y Tablet)</h2>
                <p className="setting-desc">
                  Diseño adaptativo activo: barra inferior en smartphone, y panel lateral con lector en pantalla dividida y rotación libre en tablet Android.
                </p>
              </>
            ) : (
              <>
                <h2 className="setting-title">Instalar en tu smartphone o tablet Android</h2>
                <p className="setting-desc">
                  Instala el APK nativo de Android o abre esta app en <strong>Chrome</strong>, toca el menú{' '}
                  <strong>⋮</strong> y selecciona <strong>“Instalar aplicación”</strong> o{' '}
                  <strong>“Añadir a pantalla de inicio”</strong>.
                </p>
              </>
            )}
          </div>
        </div>
      </section>

      {/* Backup & Reset */}
      <section className="evo-card">
        <h2 className="setting-title">Copia de seguridad</h2>
        <p className="setting-desc">
          Tu progreso se guarda automáticamente en este dispositivo.
        </p>
        <div className="backup-actions">
          <button type="button" className="secondary-btn" onClick={handleExport}>
            <Download size={16} />
            <span>Exportar respaldo</span>
          </button>

          <button
            type="button"
            className="secondary-btn"
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload size={16} />
            <span>Importar respaldo</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json"
            style={{ display: 'none' }}
            onChange={handleImport}
          />
        </div>

        {statusMsg && <p className="status-feedback">{statusMsg}</p>}

        <div className="reset-zone">
          {!confirmReset ? (
            <button
              type="button"
              className="danger-outline-btn"
              onClick={() => setConfirmReset(true)}
            >
              <RotateCcw size={15} />
              <span>Reiniciar progreso de este plan</span>
            </button>
          ) : (
            <div className="confirm-reset-box">
              <p>¿Seguro que deseas borrar las lecturas marcadas de {activePlan.name}?</p>
              <div className="confirm-btns">
                <button
                  type="button"
                  className="secondary-btn"
                  onClick={() => setConfirmReset(false)}
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  className="danger-solid-btn"
                  onClick={() => {
                    onResetProgress();
                    setConfirmReset(false);
                    setStatusMsg('Progreso reiniciado.');
                  }}
                >
                  Sí, reiniciar
                </button>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
