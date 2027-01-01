import React, { useRef, useState } from 'react';
import {
  BookText,
  Calendar,
  Check,
  Cloud,
  CloudOff,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FilePlus2,
  FileText,
  FolderOpen,
  GitBranch,
  KeyRound,
  Layers,
  Loader2,
  RefreshCw,
  RotateCcw,
  Share2,
  Smartphone,
  Sparkles,
  StickyNote,
  Tablet,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  AIProposal,
  AIProviderId,
  AppSettings,
  BibleVersion,
  GoogleDriveSyncState,
  HighlightsMap,
  NotesMap,
  ProgressMap,
  ReadingPlan,
} from '../types';
import { AI_PROVIDERS, generateBiblePlanWithAI } from '../utils/aiPlanner';
import { formatSpanishDate, parseIsoLocal } from '../utils/datePlan';
import { isNativeAndroid } from '../utils/nativeAndroid';
import { ANDROID_OAUTH_REDIRECT_URI } from '../utils/googleDriveSync';
import { DriveFileSyncController } from '../hooks/useDriveFileSync';
import {
  NotesImportResult,
  ParsedImportedNote,
  parseNotesFileContent,
} from '../utils/notesImporter';
import { shareText } from '../utils/shareUtils';
import {
  checkForGitHubUpdate,
  CURRENT_APP_VERSION,
  GITHUB_ACTIONS_URL,
  GITHUB_REPO,
  GitHubUpdateCheckResult,
  installApkFromUrl,
  openExternalUrl,
} from '../utils/appUpdater';
import {
  buildCombinedCommentaryJson,
  JULIO_COMMENTARY_STATS,
} from '../utils/commentaryLoader';
import {
  isNativeAndroidMedia,
  shareReportFileNative,
} from '../utils/nativeMedia';

interface DriveSyncController {
  syncState: GoogleDriveSyncState;
  connect: () => Promise<void>;
  syncNow: () => Promise<void>;
  disconnect: () => void;
  updateConfig: (patch: { clientId?: string; autoSync?: boolean }) => void;
}

interface SettingsViewProps {
  plans: ReadingPlan[];
  customPlans: ReadingPlan[];
  activePlan: ReadingPlan;
  settings: AppSettings;
  progress: ProgressMap;
  highlights: HighlightsMap;
  notes: NotesMap;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onSelectPlan: (planId: string) => void;
  onAddCustomPlan: (proposal: AIProposal, activate: boolean) => void;
  onDeleteCustomPlan: (planId: string) => void;
  onResetProgress: () => void;
  onImportProgress: (
    progress: ProgressMap,
    settings?: Partial<AppSettings>,
    extra?: { highlights?: HighlightsMap; notes?: NotesMap; customPlans?: ReadingPlan[] }
  ) => void;
  onImportNotes: (notes: ParsedImportedNote[], mode: 'merge' | 'replace') => void;
  driveSync: DriveSyncController;
  fileSync: DriveFileSyncController;
}

const QUICK_PROMPTS = [
  'Plan de 30 días leyendo los Evangelios y un Salmo cada día',
  'Plan de 90 días para leer todo el Nuevo Testamento en orden',
  'Plan de 21 días sobre sabiduría y ánimo con Proverbios, Salmos y Filipenses',
];

export const SettingsView: React.FC<SettingsViewProps> = ({
  plans,
  customPlans,
  activePlan,
  settings,
  progress,
  highlights,
  notes,
  onUpdateSettings,
  onSelectPlan,
  onAddCustomPlan,
  onDeleteCustomPlan,
  onResetProgress,
  onImportProgress,
  onImportNotes,
  driveSync,
  fileSync,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const notesFileInputRef = useRef<HTMLInputElement>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [showDriveSetup, setShowDriveSetup] = useState(false);
  const [showAdvancedOAuth, setShowAdvancedOAuth] = useState(false);
  const [notesImportPreview, setNotesImportPreview] =
    useState<NotesImportResult | null>(null);
  const [notesImportMode, setNotesImportMode] = useState<'merge' | 'replace'>('merge');
  const [notesPasteText, setNotesPasteText] = useState('');
  const [notesStatusMsg, setNotesStatusMsg] = useState<string | null>(null);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [installingUpdate, setInstallingUpdate] = useState(false);
  const [updateResult, setUpdateResult] =
    useState<GitHubUpdateCheckResult | null>(null);
  const [updateMsg, setUpdateMsg] = useState<string | null>(null);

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

  const activeHighlightsCount = Object.values(highlights).filter(
    (h) => h && h.color !== null
  ).length;
  const activeNotesCount = Object.values(notes).filter(
    (n) => n && !n.deleted && n.text.trim().length > 0
  ).length;

  const handleExport = () => {
    const payload = {
      version: 3,
      exportedAt: new Date().toISOString(),
      activePlanId: activePlan.id,
      settings,
      progress,
      highlights,
      notes,
      customPlans,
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
    setStatusMsg('Respaldo descargado (incluye progreso, subrayados y notas).');
  };

  const handleImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result).replace(/^\uFEFF/, ''));
        const progressFromSync =
          parsed && typeof parsed.progressByPlan === 'object'
            ? parsed.progressByPlan[
                parsed.settings?.activePlanId || activePlan.id
              ] || parsed.progressByPlan[activePlan.id]
            : undefined;
        const progress =
          parsed && typeof parsed.progress === 'object'
            ? parsed.progress
            : progressFromSync;
        if (progress && typeof progress === 'object') {
          onImportProgress(progress, parsed.settings, {
            highlights: parsed.highlights,
            notes: parsed.notes,
            customPlans: parsed.customPlans,
          });
          setStatusMsg('Respaldo restaurado (progreso, subrayados y notas).');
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
              Elige entre Julio Martínez, La Biblia en un año (Clásico), Robert Roberts, Robert Murray M’Cheyne, el Plan Cronológico o cualquier plan creado con IA. Cada plan conserva su propio progreso.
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

      {/* Google Drive Multi-Device Sync (File Picker — Zero Google Cloud setup) */}
      <section className="evo-card gdrive-sync-card">
        <div className="setting-row-header">
          {fileSync.state.linked || driveSync.syncState.connected ? (
            <Cloud size={18} className="setting-icon" />
          ) : (
            <CloudOff size={18} className="setting-icon" />
          )}
          <div>
            <h2 className="setting-title">Sincronización con Google Drive</h2>
            <p className="setting-desc">
              Elige o crea el archivo <strong>biblia365-sync.json</strong> directamente en tu app de <strong>Google Drive</strong> (sin configurar Google Cloud ni claves API). Al elegir ese mismo archivo en tu smartphone y tablet, tus lecturas se fusionan y sincronizan automáticamente.
            </p>
          </div>
        </div>

        <div className="gdrive-status-row">
          <span
            className={`gdrive-status-badge ${
              fileSync.state.status === 'error'
                ? 'is-error'
                : fileSync.state.linked
                ? 'is-connected'
                : ''
            }`}
          >
            {fileSync.state.status === 'syncing'
              ? 'Sincronizando…'
              : fileSync.state.linked
              ? `Vinculado · ${fileSync.state.fileName || 'biblia365-sync.json'}`
              : 'Sin archivo vinculado'}
          </span>
          {fileSync.state.lastSyncedAt && (
            <span className="gdrive-last-sync">
              Última:{' '}
              {new Date(fileSync.state.lastSyncedAt).toLocaleString('es-ES', {
                day: '2-digit',
                month: 'short',
                hour: '2-digit',
                minute: '2-digit',
              })}
            </span>
          )}
        </div>

        {fileSync.state.error && (
          <p className="ai-error-box">{fileSync.state.error}</p>
        )}
        {fileSync.state.notice && (
          <p className="status-feedback">{fileSync.state.notice}</p>
        )}

        {fileSync.state.manualMode && !fileSync.state.linked ? (
          <div className="gdrive-file-actions">
            <p className="gdrive-tip-note">
              En <strong>iPad/iPhone (Safari)</strong> el navegador no permite vincular el archivo de Drive de forma automática, así que la sincronización se hace en dos pasos con el mismo archivo <strong>biblia365-sync.json</strong> guardado en tu Google Drive:
            </p>
            <button
              type="button"
              className="proposal-approve-btn"
              onClick={() => void fileSync.pickFile()}
            >
              <FolderOpen size={16} />
              <span>1 · Importar archivo de Drive y fusionar</span>
            </button>
            <button
              type="button"
              className={fileSync.state.hasPendingExport ? 'proposal-approve-btn' : 'secondary-btn'}
              onClick={() => void fileSync.exportFile()}
            >
              <FilePlus2 size={16} />
              <span>
                {fileSync.state.hasPendingExport
                  ? '2 · Guardar archivo fusionado en Drive'
                  : 'Crear / exportar archivo para Drive'}
              </span>
            </button>
            <p className="gdrive-tip-note">
              Si es tu primer dispositivo, exporta el archivo y guárdalo en Google Drive. En los demás, impórtalo desde Drive (se fusiona con lo que tengas aquí) y después guarda el archivo fusionado sustituyendo el anterior.
            </p>
          </div>
        ) : !fileSync.state.linked ? (
          <div className="gdrive-file-actions">
            <button
              type="button"
              className="proposal-approve-btn"
              onClick={() => void fileSync.pickFile()}
            >
              <FolderOpen size={16} />
              <span>Elegir archivo en Google Drive</span>
            </button>
            <button
              type="button"
              className="secondary-btn"
              onClick={() => void fileSync.createFile()}
            >
              <FilePlus2 size={16} />
              <span>Crear archivo nuevo en Google Drive</span>
            </button>
            <p className="gdrive-tip-note">
              En tu primer dispositivo pulsa <strong>Crear archivo nuevo</strong> y guárdalo en una carpeta de Google Drive. En los demás dispositivos pulsa <strong>Elegir archivo</strong> y selecciona ese mismo archivo.
            </p>
          </div>
        ) : (
          <>
            <label className="gdrive-toggle-row">
              <input
                type="checkbox"
                checked={fileSync.state.autoSync}
                onChange={(e) => fileSync.setAutoSync(e.target.checked)}
              />
              <span>Sincronizar automáticamente al marcar capítulos o abrir la app</span>
            </label>

            <div className="backup-actions">
              <button
                type="button"
                className="secondary-btn"
                disabled={fileSync.state.status === 'syncing'}
                onClick={() => void fileSync.syncNow()}
              >
                <RefreshCw
                  size={15}
                  className={fileSync.state.status === 'syncing' ? 'spin' : ''}
                />
                <span>Sincronizar ahora</span>
              </button>
              <button
                type="button"
                className="secondary-btn"
                onClick={() => void fileSync.unlink()}
              >
                <CloudOff size={15} />
                <span>Desvincular</span>
              </button>
            </div>
          </>
        )}

        {/* Optional Advanced OAuth API Section (collapsed by default) */}
        <div className="gdrive-advanced-divider">
          <button
            type="button"
            className="gdrive-help-toggle"
            onClick={() => setShowAdvancedOAuth((v) => !v)}
          >
            {showAdvancedOAuth
              ? 'Ocultar opción avanzada (Google Cloud OAuth)'
              : 'Opción avanzada: API de Google Drive (Google Cloud OAuth)'}
          </button>
        </div>

        {showAdvancedOAuth && (
          <div className="gdrive-advanced-box">
            <div className="gdrive-status-row">
              <span
                className={`gdrive-status-badge ${
                  driveSync.syncState.status === 'error'
                    ? 'is-error'
                    : driveSync.syncState.connected
                    ? 'is-connected'
                    : ''
                }`}
              >
                {driveSync.syncState.status === 'syncing'
                  ? 'Sincronizando…'
                  : driveSync.syncState.connected
                  ? `Conectado${driveSync.syncState.email ? ` · ${driveSync.syncState.email}` : ''}`
                  : 'Sin conectar'}
              </span>
            </div>

            <label className="field-label" htmlFor="gdrive-client-id">
              Google OAuth Client ID
            </label>
            <input
              id="gdrive-client-id"
              type="text"
              className="date-input"
              placeholder="1234567890-xxxx.apps.googleusercontent.com"
              value={driveSync.syncState.clientId}
              onChange={(e) => driveSync.updateConfig({ clientId: e.target.value })}
            />

            <label className="gdrive-toggle-row">
              <input
                type="checkbox"
                checked={driveSync.syncState.autoSync}
                onChange={(e) => driveSync.updateConfig({ autoSync: e.target.checked })}
              />
              <span>Auto-sincronizar vía API</span>
            </label>

            {driveSync.syncState.error && (
              <p className="ai-error-box">{driveSync.syncState.error}</p>
            )}

            <div className="backup-actions">
              {!driveSync.syncState.connected ? (
                <button
                  type="button"
                  className="secondary-btn"
                  disabled={driveSync.syncState.status === 'syncing'}
                  onClick={() => void driveSync.connect()}
                >
                  {driveSync.syncState.status === 'syncing' ? (
                    <Loader2 size={16} className="spin" />
                  ) : (
                    <Cloud size={16} />
                  )}
                  <span>Conectar con OAuth</span>
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    className="secondary-btn"
                    disabled={driveSync.syncState.status === 'syncing'}
                    onClick={() => void driveSync.syncNow()}
                  >
                    <RefreshCw
                      size={15}
                      className={driveSync.syncState.status === 'syncing' ? 'spin' : ''}
                    />
                    <span>Sincronizar ahora</span>
                  </button>
                  <button
                    type="button"
                    className="secondary-btn"
                    onClick={() => driveSync.disconnect()}
                  >
                    <CloudOff size={15} />
                    <span>Desconectar</span>
                  </button>
                </>
              )}
            </div>

            <button
              type="button"
              className="gdrive-help-toggle"
              onClick={() => setShowDriveSetup((v) => !v)}
            >
              {showDriveSetup
                ? 'Ocultar guía OAuth'
                : '¿Cómo obtener el Client ID gratis?'}
            </button>

            {showDriveSetup && (
              <div className="gdrive-help-box">
                <ol>
                  <li>
                    En <strong>Google Cloud Console</strong> crea un proyecto y activa{' '}
                    <strong>Google Drive API</strong>.
                  </li>
                  <li>
                    En <strong>Pantalla de consentimiento OAuth</strong> añade tu correo
                    como usuario de prueba y el permiso <code>drive.appdata</code>.
                  </li>
                  <li>
                    En <strong>Credenciales → Crear ID de cliente OAuth</strong>:
                    <ul>
                      <li>
                        Para <strong>Web/PWA</strong>: tipo <em>Aplicación web</em>.
                      </li>
                      <li>
                        Para <strong>Android</strong>: URI de redirección{' '}
                        <code>{ANDROID_OAUTH_REDIRECT_URI}</code>.
                      </li>
                    </ul>
                  </li>
                </ol>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Built-in Comentario Bíblico Julio Martínez */}
      <section className="evo-card gdrive-sync-card">
        <div className="setting-row-header">
          <BookText size={18} className="setting-icon" />
          <div>
            <h2 className="setting-title">Comentario Bíblico Julio Martínez</h2>
            <p className="setting-desc">
              Ya viene <strong>integrado dentro de la app</strong> (sin descargas externas) desde <em>Devocionales 1–4</em>:{' '}
              <strong>{JULIO_COMMENTARY_STATS.totalEntries}</strong> comentarios en{' '}
              <strong>{JULIO_COMMENTARY_STATS.totalBooks}</strong> libros. Las notas personales que escribas en tu móvil o tablet se sincronizan junto con él mediante Google Drive.
            </p>
          </div>
        </div>

        <label className="gdrive-toggle-row">
          <input
            type="checkbox"
            checked={settings.showCommentary === false}
            onChange={(e) => onUpdateSettings({ showCommentary: !e.target.checked })}
          />
          <span>Ocultar comentario Julio Martínez (ver solo mis notas personales)</span>
        </label>

        <button
          type="button"
          className="secondary-btn"
          onClick={async () => {
            const json = buildCombinedCommentaryJson(notes);
            const fileName = `comentario_julio_martinez_completo_${settings.startDate}.json`;
            try {
              if (isNativeAndroidMedia()) {
                await shareReportFileNative(
                  json,
                  fileName,
                  'application/json',
                  'Comentario Bíblico Julio Martínez (Completo)'
                );
                setNotesStatusMsg('Elige dónde guardar o compartir el comentario JSON.');
              } else {
                const blob = new Blob([json], { type: 'application/json' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = fileName;
                a.click();
                setTimeout(() => URL.revokeObjectURL(url), 1000);
                setNotesStatusMsg('Comentario completo descargado (.json).');
              }
            } catch {
              setNotesStatusMsg('No se pudo exportar el comentario combinado.');
            }
          }}
        >
          <Download size={15} />
          <span>Exportar comentario + mis notas (.json)</span>
        </button>
      </section>

      {/* Bulk Notes Import & Export/Share */}
      <section className="evo-card gdrive-sync-card">
        <div className="setting-row-header">
          <StickyNote size={18} className="setting-icon" />
          <div>
            <h2 className="setting-title">Notas bíblicas (importar y compartir)</h2>
            <p className="setting-desc">
              Importa masivamente notas desde archivos <strong>.txt</strong>, <strong>.md</strong>, <strong>.csv</strong> o <strong>.json</strong> que contengan referencias bíblicas (ej. <code>Juan 3:16 - Tu nota</code> o <code>## Salmos 23:1</code>) o pega el texto aquí. Todas las notas se sincronizan con Google Drive y se incluyen en la copia de seguridad.
            </p>
          </div>
        </div>

        <div className="backup-actions">
          <button
            type="button"
            className="secondary-btn"
            onClick={() => notesFileInputRef.current?.click()}
          >
            <FileText size={16} />
            <span>Importar archivo</span>
          </button>
          <input
            ref={notesFileInputRef}
            type="file"
            accept=".txt,.md,.csv,.tsv,.json,text/plain,text/csv,application/json"
            style={{ display: 'none' }}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              const reader = new FileReader();
              reader.onload = () => {
                const parsed = parseNotesFileContent(String(reader.result || ''), file.name);
                setNotesImportPreview(parsed);
                setNotesStatusMsg(
                  parsed.notes.length > 0
                    ? `Se detectaron ${parsed.notes.length} notas en ${file.name} (formato ${parsed.format.toUpperCase()}).`
                    : 'No se encontraron referencias bíblicas válidas en ese archivo.'
                );
              };
              reader.readAsText(file, 'utf-8');
              e.target.value = '';
            }}
          />

          <button
            type="button"
            className="secondary-btn"
            disabled={activeNotesCount === 0}
            onClick={async () => {
              const lines = Object.entries(notes)
                .filter(([, n]) => n && !n.deleted && n.text.trim())
                .sort(([a], [b]) => a.localeCompare(b))
                .map(([k, n]) => `• ${n.reference || k}\n${n.text.trim()}`);
              if (lines.length === 0) return;
              const res = await shareText(
                'Mis notas bíblicas · Biblia 365',
                `Mis notas bíblicas (${lines.length})\n\n${lines.join('\n\n')}`
              );
              setNotesStatusMsg(
                res === 'copied'
                  ? 'Todas tus notas fueron copiadas al portapapeles.'
                  : 'Listas para compartir.'
              );
            }}
          >
            <Share2 size={16} />
            <span>Compartir todas ({activeNotesCount})</span>
          </button>
        </div>

        <textarea
          className="note-textarea import-paste-area"
          rows={3}
          placeholder={`Ejemplo:\nJuan 3:16 - Dios mostró su amor enviando a su Hijo.\nRomanos 8:28 - Todas las cosas obran para bien.`}
          value={notesPasteText}
          onChange={(e) => setNotesPasteText(e.target.value)}
        />

        {notesPasteText.trim() && (
          <button
            type="button"
            className="secondary-btn"
            onClick={() => {
              const parsed = parseNotesFileContent(notesPasteText, 'notas.txt');
              setNotesImportPreview(parsed);
              setNotesStatusMsg(
                parsed.notes.length > 0
                  ? `Se detectaron ${parsed.notes.length} notas listas para importar.`
                  : 'No se detectaron referencias válidas en el texto pegado.'
              );
            }}
          >
            <Check size={15} />
            <span>Analizar texto pegado</span>
          </button>
        )}

        {notesImportPreview && notesImportPreview.notes.length > 0 && (
          <div className="gdrive-advanced-box">
            <div className="gdrive-status-row">
              <strong>
                Vista previa: {notesImportPreview.notes.length} notas
                {notesImportPreview.skipped > 0
                  ? ` (${notesImportPreview.skipped} líneas omitidas)`
                  : ''}
              </strong>
            </div>

            <div className="notes-preview-list">
              {notesImportPreview.notes.slice(0, 5).map((n, i) => (
                <div key={`${n.verseKey}-${i}`} className="notes-preview-item">
                  <strong>{n.reference}</strong>: {n.text.slice(0, 90)}
                  {n.text.length > 90 ? '…' : ''}
                </div>
              ))}
              {notesImportPreview.notes.length > 5 && (
                <div className="proposal-more">
                  … y {notesImportPreview.notes.length - 5} notas más.
                </div>
              )}
            </div>

            <div className="version-segmented compact">
              <button
                type="button"
                className={`seg-btn ${notesImportMode === 'merge' ? 'active' : ''}`}
                onClick={() => setNotesImportMode('merge')}
              >
                Combinar (no borra)
              </button>
              <button
                type="button"
                className={`seg-btn ${notesImportMode === 'replace' ? 'active' : ''}`}
                onClick={() => setNotesImportMode('replace')}
              >
                Reemplazar iguales
              </button>
            </div>

            <div className="backup-actions">
              <button
                type="button"
                className="proposal-approve-btn"
                onClick={() => {
                  onImportNotes(notesImportPreview.notes, notesImportMode);
                  setNotesStatusMsg(
                    `¡Importadas ${notesImportPreview.notes.length} notas correctamente!`
                  );
                  setNotesImportPreview(null);
                  setNotesPasteText('');
                }}
              >
                <Check size={16} />
                <span>Confirmar importación</span>
              </button>
              <button
                type="button"
                className="secondary-btn"
                onClick={() => setNotesImportPreview(null)}
              >
                Cancelar
              </button>
            </div>
          </div>
        )}

        {notesStatusMsg && <p className="status-feedback">{notesStatusMsg}</p>}
      </section>

      {/* GitHub Self-Update Card */}
      <section className="evo-card gdrive-sync-card">
        <div className="setting-row-header">
          <GitBranch size={18} className="setting-icon" />
          <div>
            <h2 className="setting-title">Actualizaciones desde GitHub</h2>
            <p className="setting-desc">
              Conecta con <strong>{GITHUB_REPO}</strong> para comprobar si hay una nueva versión e instalarla directamente en tu Android.
            </p>
          </div>
        </div>

        <div className="gdrive-status-row">
          <span className="gdrive-status-badge is-connected">
            Versión instalada: v{updateResult?.currentVersion || CURRENT_APP_VERSION}
          </span>
        </div>

        <div className="backup-actions">
          <button
            type="button"
            className="proposal-approve-btn"
            disabled={checkingUpdate || installingUpdate}
            onClick={async () => {
              setCheckingUpdate(true);
              setUpdateMsg(null);
              try {
                const res = await checkForGitHubUpdate();
                setUpdateResult(res);
                if (res.hasReleaseUpdate && res.apkDownloadUrl) {
                  setUpdateMsg(
                    `¡Nueva versión disponible: ${res.latestVersion}! Pulsa "Descargar e instalar".`
                  );
                } else if (res.latestVersion) {
                  setUpdateMsg(
                    `Tienes instalada la última versión (${res.latestVersion}).`
                  );
                } else {
                  setUpdateMsg(
                    res.latestCommitMessage
                      ? `Última compilación en GitHub: "${res.latestCommitMessage}".`
                      : 'Conectado a GitHub. No se encontró una release más reciente.'
                  );
                }
              } catch {
                setUpdateMsg('No se pudo conectar con GitHub. Revisa tu conexión.');
              } finally {
                setCheckingUpdate(false);
              }
            }}
          >
            <RefreshCw size={16} className={checkingUpdate ? 'spin' : ''} />
            <span>
              {checkingUpdate ? 'Comprobando…' : 'Buscar actualización en GitHub'}
            </span>
          </button>

          <button
            type="button"
            className="secondary-btn"
            onClick={() =>
              void openExternalUrl(updateResult?.latestRunUrl || GITHUB_ACTIONS_URL)
            }
          >
            <ExternalLink size={15} />
            <span>Abrir GitHub</span>
          </button>
        </div>

        {updateResult?.apkDownloadUrl && (
          <div className="gdrive-advanced-box">
            <strong>
              {updateResult.releaseTitle || updateResult.latestVersion || 'Release disponible'}
            </strong>
            {updateResult.releaseNotes && (
              <p className="gdrive-tip-note" style={{ whiteSpace: 'pre-line' }}>
                {updateResult.releaseNotes.slice(0, 320)}
              </p>
            )}
            <button
              type="button"
              className="proposal-approve-btn"
              disabled={installingUpdate}
              onClick={async () => {
                if (!updateResult.apkDownloadUrl) return;
                setInstallingUpdate(true);
                setUpdateMsg('Descargando APK desde GitHub…');
                try {
                  await installApkFromUrl(updateResult.apkDownloadUrl);
                  setUpdateMsg('Abriendo instalador de Android…');
                } catch (err: unknown) {
                  const msg = err instanceof Error ? err.message : '';
                  setUpdateMsg(msg || 'No se pudo descargar el APK.');
                } finally {
                  setInstallingUpdate(false);
                }
              }}
            >
              {installingUpdate ? (
                <Loader2 size={16} className="spin" />
              ) : (
                <Download size={16} />
              )}
              <span>
                {installingUpdate
                  ? 'Descargando APK…'
                  : updateResult.hasReleaseUpdate
                  ? 'Descargar e instalar nueva versión'
                  : 'Reinstalar última release APK'}
              </span>
            </button>
          </div>
        )}

        {updateMsg && <p className="status-feedback">{updateMsg}</p>}
      </section>

      {/* Backup & Reset */}
      <section className="evo-card">
        <h2 className="setting-title">Copia de seguridad</h2>
        <p className="setting-desc">
          Tu progreso, <strong>{activeHighlightsCount}</strong> versículos subrayados, <strong>{activeNotesCount}</strong> anotaciones y tus planes se guardan automáticamente en este dispositivo y se incluyen al exportar o sincronizar con Google Drive.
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
