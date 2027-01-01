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
  return typeof w.showOpenFilePicker === 'function';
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

export function parseRemotePayload(raw: string): CloudSyncPayload | null {
  const trimmed = (raw || '').trim();
  if (!trimmed) return null;
  try {
    const parsed = JSON.parse(trimmed) as Partial<CloudSyncPayload>;
    if (parsed && typeof parsed === 'object' && 'progressByPlan' in parsed) {
      return parsed as CloudSyncPayload;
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
