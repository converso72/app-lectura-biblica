import { useCallback, useEffect, useRef, useState } from 'react';
import { App as CapApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { CloudSyncPayload } from '../types';
import {
  createNewSyncFile,
  getLinkedSyncFile,
  loadFileSyncMeta,
  performFileSync,
  pickExistingSyncFile,
  saveFileSyncMeta,
  unlinkSyncFile,
} from '../utils/driveFileSync';

export type FileSyncStatus = 'disconnected' | 'idle' | 'syncing' | 'synced' | 'error';

export interface DriveFileSyncState {
  linked: boolean;
  fileName?: string;
  autoSync: boolean;
  lastSyncedAt?: string;
  status: FileSyncStatus;
  error?: string | null;
}

export interface DriveFileSyncController {
  state: DriveFileSyncState;
  pickFile: () => Promise<void>;
  createFile: () => Promise<void>;
  syncNow: () => Promise<void>;
  unlink: () => Promise<void>;
  setAutoSync: (enabled: boolean) => void;
}

interface UseDriveFileSyncParams {
  localChangeTick: number;
  getSyncPayload: () => CloudSyncPayload;
  applySyncPayload: (payload: CloudSyncPayload) => void;
}

export function useDriveFileSync({
  localChangeTick,
  getSyncPayload,
  applySyncPayload,
}: UseDriveFileSyncParams): DriveFileSyncController {
  const [state, setState] = useState<DriveFileSyncState>(() => {
    const meta = loadFileSyncMeta();
    return {
      linked: false,
      fileName: meta.fileName,
      autoSync: meta.autoSync,
      lastSyncedAt: meta.lastSyncedAt,
      status: 'disconnected',
      error: null,
    };
  });

  const isSyncingRef = useRef(false);
  const getPayloadRef = useRef(getSyncPayload);
  const applyPayloadRef = useRef(applySyncPayload);
  getPayloadRef.current = getSyncPayload;
  applyPayloadRef.current = applySyncPayload;

  const runSync = useCallback(async () => {
    if (isSyncingRef.current) return;
    isSyncingRef.current = true;
    setState((prev) => ({ ...prev, status: 'syncing', error: null }));
    try {
      const result = await performFileSync(getPayloadRef.current());
      applyPayloadRef.current(result.mergedPayload);
      setState((prev) => ({
        ...prev,
        linked: true,
        lastSyncedAt: result.syncedAt,
        status: 'synced',
        error: null,
      }));
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : 'No se pudo sincronizar con el archivo seleccionado.';
      setState((prev) => ({ ...prev, status: 'error', error: msg }));
    } finally {
      isSyncingRef.current = false;
    }
  }, []);

  // Check if a sync file is already persistently linked (Android SAF)
  useEffect(() => {
    let active = true;
    getLinkedSyncFile()
      .then((res) => {
        if (!active) return;
        if (res.linked) {
          setState((prev) => ({
            ...prev,
            linked: true,
            fileName: res.name || prev.fileName || 'biblia365-sync.json',
            status: 'idle',
          }));
          const meta = loadFileSyncMeta();
          if (meta.autoSync) {
            void runSync();
          }
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [runSync]);

  const pickFile = useCallback(async () => {
    setState((prev) => ({ ...prev, error: null }));
    try {
      const res = await pickExistingSyncFile();
      const meta = loadFileSyncMeta();
      saveFileSyncMeta({ ...meta, fileName: res.name });
      setState((prev) => ({
        ...prev,
        linked: true,
        fileName: res.name,
        status: 'idle',
        error: null,
      }));
      await runSync();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : '';
      if (!/cancel/i.test(msg)) {
        setState((prev) => ({
          ...prev,
          status: prev.linked ? 'error' : 'disconnected',
          error: msg || 'No se pudo seleccionar el archivo.',
        }));
      }
    }
  }, [runSync]);

  const createFile = useCallback(async () => {
    setState((prev) => ({ ...prev, error: null }));
    try {
      const res = await createNewSyncFile(getPayloadRef.current());
      const now = new Date().toISOString();
      const meta = loadFileSyncMeta();
      saveFileSyncMeta({ ...meta, fileName: res.name, lastSyncedAt: now });
      setState((prev) => ({
        ...prev,
        linked: true,
        fileName: res.name,
        lastSyncedAt: now,
        status: 'synced',
        error: null,
      }));
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : '';
      if (!/cancel/i.test(msg)) {
        setState((prev) => ({
          ...prev,
          status: prev.linked ? 'error' : 'disconnected',
          error: msg || 'No se pudo crear el archivo.',
        }));
      }
    }
  }, []);

  const syncNow = useCallback(async () => {
    await runSync();
  }, [runSync]);

  const unlink = useCallback(async () => {
    await unlinkSyncFile();
    const meta = loadFileSyncMeta();
    saveFileSyncMeta({ autoSync: meta.autoSync, lastSyncedAt: meta.lastSyncedAt });
    setState((prev) => ({
      ...prev,
      linked: false,
      fileName: undefined,
      status: 'disconnected',
      error: null,
    }));
  }, []);

  const setAutoSync = useCallback((enabled: boolean) => {
    const meta = loadFileSyncMeta();
    saveFileSyncMeta({ ...meta, autoSync: enabled });
    setState((prev) => ({ ...prev, autoSync: enabled }));
  }, []);

  // Auto-write merged progress 3s after local edits
  useEffect(() => {
    if (localChangeTick === 0) return;
    if (!state.linked || !state.autoSync) return;

    const timer = window.setTimeout(() => {
      void runSync();
    }, 3000);

    return () => window.clearTimeout(timer);
  }, [localChangeTick, state.linked, state.autoSync, runSync]);

  // Auto-pull & merge whenever the user returns to the app
  useEffect(() => {
    if (!state.linked || !state.autoSync) return;

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void runSync();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    let removeAppState: (() => Promise<void>) | null = null;
    if (Capacitor.isNativePlatform()) {
      CapApp.addListener('appStateChange', ({ isActive }) => {
        if (isActive) {
          void runSync();
        }
      })
        .then((h) => {
          removeAppState = () => h.remove();
        })
        .catch(() => {});
    }

    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      if (removeAppState) void removeAppState();
    };
  }, [state.linked, state.autoSync, runSync]);

  return {
    state,
    pickFile,
    createFile,
    syncNow,
    unlink,
    setAutoSync,
  };
}
