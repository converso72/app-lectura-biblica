import { Capacitor, registerPlugin } from '@capacitor/core';
import { CloudSyncPayload } from '../types';
import { mergeSyncPayloads } from './syncMerge';

export const DEFAULT_SYNC_FILENAME = 'biblia365-sync.json';
const FILE_SYNC_META_KEY = 'biblia365_file_sync_meta_v1';

interface SyncFileNativePlugin {
  getLinkedFile(): Promise<{ linked: boolean; uri?: string; name?: string }>;
  pickSyncFile(): Promise<{ uri: string; name: string }>;
  createSyncFile(options: {
    fileName: string;
    content: string;
  }): Promise<{ uri: string; name: string }>;
  readSyncFile(): Promise<{ content: string }>;
  writeSyncFile(options: { content: string }): Promise<{ ok: boolean }>;
  clearSyncFile(): Promise<{ ok: boolean }>;
}

const SyncFileNative = registerPlugin<SyncFileNativePlugin>('SyncFile');

export interface FileSyncMeta {
  autoSync: boolean;
  lastSyncedAt?: string;
  fileName?: string;
}

export function loadFileSyncMeta(): FileSyncMeta {
  try {
    const raw = localStorage.getItem(FILE_SYNC_META_KEY);
    if (!raw) return { autoSync: true };
    const parsed = JSON.parse(raw) as Partial<FileSyncMeta>;
    return {
      autoSync: parsed.autoSync !== undefined ? Boolean(parsed.autoSync) : true,
      lastSyncedAt: parsed.lastSyncedAt,
      fileName: parsed.fileName,
    };
  } catch {
    return { autoSync: true };
  }
}

export function saveFileSyncMeta(meta: FileSyncMeta): void {
  try {
    localStorage.setItem(FILE_SYNC_META_KEY, JSON.stringify(meta));
  } catch {
    // Ignore storage errors
  }
}

export function isNativeAndroidFileSync(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

/* ============================================================================
 * Web File System Access API fallback (Chrome / Edge / Desktop Drive folder)
 * ============================================================================ */

interface WebFileWritable {
  write: (data: string) => Promise<void>;
  close: () => Promise<void>;
}

interface WebFileHandle {
  name: string;
  getFile: () => Promise<File>;
  createWritable: () => Promise<WebFileWritable>;
}

type WindowWithFS = Window & {
  showOpenFilePicker?: (opts?: unknown) => Promise<WebFileHandle[]>;
  showSaveFilePicker?: (opts?: unknown) => Promise<WebFileHandle>;
};

let webFileHandle: WebFileHandle | null = null;

export function supportsWebFilePicker(): boolean {
  if (typeof window === 'undefined') return false;
  const w = window as WindowWithFS;
  return typeof w.showOpenFilePicker === 'function' && typeof w.showSaveFilePicker === 'function';
}

/** True when the browser can keep a live handle to the Drive file (Android app, Chrome/Edge).
 *  Safari on iPad/iPhone cannot: it uses the manual import/export flow below. */
export function canLinkSyncFileDirectly(): boolean {
  return isNativeAndroidFileSync() || supportsWebFilePicker();
}

/* ============================================================================
 * Manual file sync (Safari iPad/iPhone, Firefox): import -> merge -> export.
 * The file lives in Google Drive; the user picks it from the Drive/Files app
 * and saves the merged copy back over it via the share sheet or download.
 * ============================================================================ */

export async function exportSyncFile(payload: CloudSyncPayload): Promise<'shared' | 'downloaded'> {
  const content = JSON.stringify(payload, null, 2);
  const file = new File([content], DEFAULT_SYNC_FILENAME, { type: 'application/json' });
  const nav = navigator as Navigator & {
    canShare?: (data: { files: File[] }) => boolean;
    share?: (data: { files: File[]; title?: string }) => Promise<void>;
  };
  if (nav.canShare && nav.share && nav.canShare({ files: [file] })) {
    await nav.share({ files: [file], title: DEFAULT_SYNC_FILENAME });
    return 'shared';
  }
  const url = URL.createObjectURL(new Blob([content], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = DEFAULT_SYNC_FILENAME;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  return 'downloaded';
}

export async function importAndMergeSyncFile(
  localPayload: CloudSyncPayload
): Promise<{ name: string; mergedPayload: CloudSyncPayload }> {
  const file = await new Promise<File>((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    // No `accept` filter: on iPad/iPhone the Files picker greys out Drive
    // JSON files whose MIME/UTI does not match, even though they are valid.
    // The content is validated after reading instead.
    input.style.display = 'none';
    input.onchange = () => {
      const f = input.files?.[0];
      input.remove();
      if (f) resolve(f);
      else reject(new Error('cancelled'));
    };
    input.oncancel = () => {
      input.remove();
      reject(new Error('cancelled'));
    };
    document.body.appendChild(input);
    input.click();
  });
  const remotePayload = parseRemotePayload(await file.text(), localPayload.settings?.activePlanId);
  if (!remotePayload) {
    throw new Error(
      `«${file.name}» no contiene datos de sincronización ni de respaldo de la app. Elige biblia365-sync.json o un respaldo exportado (lectura-biblica-respaldo-….json).`
    );
  }
  return { name: file.name, mergedPayload: mergeSyncPayloads(localPayload, remotePayload) };
}

export async function getLinkedSyncFile(): Promise<{
  linked: boolean;
  name?: string;
}> {
  if (isNativeAndroidFileSync()) {
    try {
      const res = await SyncFileNative.getLinkedFile();
      return { linked: res.linked, name: res.name };
    } catch {
      return { linked: false };
    }
  }
  return {
    linked: Boolean(webFileHandle),
    name: webFileHandle?.name,
  };
}

export async function pickExistingSyncFile(): Promise<{ name: string }> {
  if (isNativeAndroidFileSync()) {
    const res = await SyncFileNative.pickSyncFile();
    return { name: res.name };
  }

  const w = window as WindowWithFS;
  if (!w.showOpenFilePicker) {
    throw new Error(
      'Este navegador no permite vinculación directa. Usa la app Android o el botón Exportar/Importar respaldo.'
    );
  }

  const handles = await w.showOpenFilePicker({
    multiple: false,
    types: [
      {
        description: 'Archivo de sincronización Biblia 365 (JSON)',
        accept: { 'application/json': ['.json'] },
      },
    ],
  });
  webFileHandle = handles[0];
  return { name: webFileHandle.name };
}

export async function createNewSyncFile(
  initialPayload: CloudSyncPayload
): Promise<{ name: string }> {
  const content = JSON.stringify(initialPayload, null, 2);

  if (isNativeAndroidFileSync()) {
    const res = await SyncFileNative.createSyncFile({
      fileName: DEFAULT_SYNC_FILENAME,
      content,
    });
    return { name: res.name };
  }

  const w = window as WindowWithFS;
  if (!w.showSaveFilePicker) {
    throw new Error(
      'Este navegador no permite crear archivos vinculados. Usa la app Android o el botón Exportar respaldo.'
    );
  }

  const handle = await w.showSaveFilePicker({
    suggestedName: DEFAULT_SYNC_FILENAME,
    types: [
      {
        description: 'Archivo de sincronización Biblia 365 (JSON)',
        accept: { 'application/json': ['.json'] },
      },
    ],
  });
  const writable = await handle.createWritable();
  await writable.write(content);
  await writable.close();
  webFileHandle = handle;
  return { name: handle.name };
}

async function readRawSyncFile(): Promise<string> {
  if (isNativeAndroidFileSync()) {
    const res = await SyncFileNative.readSyncFile();
    return res.content;
  }
  if (!webFileHandle) {
    throw new Error('No hay ningún archivo vinculado.');
  }
  const file = await webFileHandle.getFile();
  return file.text();
}

async function writeRawSyncFile(content: string): Promise<void> {
  if (isNativeAndroidFileSync()) {
    await SyncFileNative.writeSyncFile({ content });
    return;
  }
  if (!webFileHandle) {
    throw new Error('No hay ningún archivo vinculado.');
  }
  const writable = await webFileHandle.createWritable();
  await writable.write(content);
  await writable.close();
}

export async function unlinkSyncFile(): Promise<void> {
  if (isNativeAndroidFileSync()) {
    await SyncFileNative.clearSyncFile();
  }
  webFileHandle = null;
}

export function parseRemotePayload(
  raw: string,
  fallbackPlanId?: string
): CloudSyncPayload | null {
  const trimmed = (raw || '').replace(/^\uFEFF/, '').trim();
  if (!trimmed) return null;
  try {
    const parsed = JSON.parse(trimmed) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return null;
    // Wrapped payloads some exporters produce
    const inner = (parsed.payload || parsed.data || parsed.sync) as
      | Record<string, unknown>
      | undefined;
    const obj =
      inner && typeof inner === 'object' && ('progressByPlan' in inner || 'progress' in inner)
        ? inner
        : parsed;

    // 1) Sync file (biblia365-sync.json), created on Android or web
    if (obj.progressByPlan && typeof obj.progressByPlan === 'object') {
      return obj as unknown as CloudSyncPayload;
    }

    // 2) Backup export (lectura-biblica-respaldo-….json, version 3):
    //    { version, exportedAt, activePlanId, settings, progress, highlights, notes, customPlans }
    if (obj.progress && typeof obj.progress === 'object') {
      const settings = (obj.settings || {}) as Record<string, unknown>;
      const planId =
        (typeof obj.activePlanId === 'string' && obj.activePlanId) ||
        (typeof settings.activePlanId === 'string' && settings.activePlanId) ||
        fallbackPlanId ||
        'julio-martinez';
      return {
        schemaVersion: 1,
        updatedAt:
          (typeof obj.exportedAt === 'string' && obj.exportedAt) ||
          new Date().toISOString(),
        deviceId: 'backup-import',
        progressByPlan: { [planId]: obj.progress as CloudSyncPayload['progressByPlan'][string] },
        chapterUpdatedAt: {},
        customPlans: Array.isArray(obj.customPlans)
          ? (obj.customPlans as CloudSyncPayload['customPlans'])
          : [],
        settings: {
          startDate: (settings.startDate as string) || new Date().toISOString().slice(0, 10),
          version: (settings.version as CloudSyncPayload['settings']['version']) || 'RV1960',
          readerTheme: (settings.readerTheme as CloudSyncPayload['settings']['readerTheme']) || 'paper',
          fontSize: (settings.fontSize as number) || 18,
          activePlanId: planId,
          aiProvider: (settings.aiProvider as CloudSyncPayload['settings']['aiProvider']) || 'gemini',
          updatedAt:
            (typeof obj.exportedAt === 'string' && obj.exportedAt) || undefined,
        },
        highlights: (obj.highlights || {}) as CloudSyncPayload['highlights'],
        notes: (obj.notes || {}) as CloudSyncPayload['notes'],
      };
    }
    return null;
  } catch {
    return null;
  }
}

export async function performFileSync(localPayload: CloudSyncPayload): Promise<{
  mergedPayload: CloudSyncPayload;
  syncedAt: string;
}> {
  let remotePayload: CloudSyncPayload | null = null;
  try {
    const raw = await readRawSyncFile();
    remotePayload = parseRemotePayload(raw);
  } catch {
    // If file is brand new / empty, write local payload directly
    remotePayload = null;
  }

  const mergedPayload = remotePayload
    ? mergeSyncPayloads(localPayload, remotePayload)
    : localPayload;

  await writeRawSyncFile(JSON.stringify(mergedPayload, null, 2));

  const syncedAt = new Date().toISOString();
  const meta = loadFileSyncMeta();
  saveFileSyncMeta({ ...meta, lastSyncedAt: syncedAt });

  return { mergedPayload, syncedAt };
}
