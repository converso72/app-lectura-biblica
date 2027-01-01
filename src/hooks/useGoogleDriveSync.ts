import { useCallback, useEffect, useRef, useState } from 'react';
import { App as CapApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { CloudSyncPayload, GoogleDriveSyncState } from '../types';
import {
  clearDriveSession,
  handleAndroidOAuthRedirect,
  isTokenValid,
  loadDriveConfig,
  loadDriveToken,
  performGoogleDriveSync,
  saveDriveConfig,
} from '../utils/googleDriveSync';

interface UseGoogleDriveSyncParams {
  localChangeTick: number;
  getSyncPayload: () => CloudSyncPayload;
  applySyncPayload: (payload: CloudSyncPayload) => void;
}

export function useGoogleDriveSync({
  localChangeTick,
  getSyncPayload,
  applySyncPayload,
}: UseGoogleDriveSyncParams) {
  const [syncState, setSyncState] = useState<GoogleDriveSyncState>(() => {
    const cfg = loadDriveConfig();
    const token = loadDriveToken();
    const hasSession = isTokenValid(token) || Boolean(token?.refreshToken);
    return {
      connected: hasSession,
      email: cfg.email,
      displayName: cfg.displayName,
      clientId: cfg.clientId,
      autoSync: cfg.autoSync,
      lastSyncedAt: cfg.lastSyncedAt,
      status: hasSession ? 'idle' : 'disconnected',
      error: null,
    };
  });

  const isSyncingRef = useRef(false);
  const getPayloadRef = useRef(getSyncPayload);
  const applyPayloadRef = useRef(applySyncPayload);
  getPayloadRef.current = getSyncPayload;
  applyPayloadRef.current = applySyncPayload;

  const runSync = useCallback(async (interactive: boolean) => {
    if (isSyncingRef.current) return;
    isSyncingRef.current = true;

    setSyncState((prev) => ({ ...prev, status: 'syncing', error: null }));
    try {
      const result = await performGoogleDriveSync(getPayloadRef.current(), {
        interactive,
      });
      applyPayloadRef.current(result.mergedPayload);
      setSyncState((prev) => ({
        ...prev,
        connected: true,
        email: result.email || prev.email,
        displayName: result.displayName || prev.displayName,
        lastSyncedAt: result.syncedAt,
        status: 'synced',
        error: null,
      }));
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error al sincronizar con Google Drive.';
      if (msg === 'OAUTH_REDIRECT_STARTED') {
        // Waiting for system browser to redirect back to the app
        setSyncState((prev) => ({ ...prev, status: 'idle', error: null }));
      } else {
        setSyncState((prev) => ({
          ...prev,
          status: 'error',
          error: msg,
        }));
      }
    } finally {
      isSyncingRef.current = false;
    }
  }, []);

  const connect = useCallback(async () => {
    await runSync(true);
  }, [runSync]);

  const syncNow = useCallback(async () => {
    await runSync(false);
  }, [runSync]);

  const disconnect = useCallback(() => {
    clearDriveSession();
    setSyncState((prev) => ({
      ...prev,
      connected: false,
      email: undefined,
      displayName: undefined,
      status: 'disconnected',
      error: null,
    }));
  }, []);

  const updateConfig = useCallback(
    (patch: { clientId?: string; autoSync?: boolean }) => {
      const current = loadDriveConfig();
      const next = {
        ...current,
        ...(patch.clientId !== undefined ? { clientId: patch.clientId.trim() } : {}),
        ...(patch.autoSync !== undefined ? { autoSync: patch.autoSync } : {}),
      };
      saveDriveConfig(next);
      setSyncState((prev) => ({
        ...prev,
        clientId: next.clientId,
        autoSync: next.autoSync,
        error: null,
      }));
    },
    []
  );

  // Listen for Android OAuth custom scheme redirect (com.converso72.lecturabiblica:/oauth2redirect)
  useEffect(() => {
    if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'android') {
      return;
    }

    let removeListener: (() => Promise<void>) | null = null;
    let disposed = false;

    CapApp.addListener('appUrlOpen', async ({ url }) => {
      if (!url.startsWith('com.converso72.lecturabiblica:')) return;
      try {
        setSyncState((prev) => ({ ...prev, status: 'syncing', error: null }));
        const token = await handleAndroidOAuthRedirect(url);
        if (token) {
          await runSync(false);
        }
      } catch (err: unknown) {
        const msg =
          err instanceof Error
            ? err.message
            : 'No se pudo completar el inicio de sesión con Google.';
        setSyncState((prev) => ({ ...prev, status: 'error', error: msg }));
      }
    })
      .then((h) => {
        if (disposed) void h.remove();
        else removeListener = () => h.remove();
      })
      .catch(() => {});

    return () => {
      disposed = true;
      if (removeListener) void removeListener();
    };
  }, [runSync]);

  // Auto-sync when local changes occur (debounced 3s)
  useEffect(() => {
    if (localChangeTick === 0) return;
    if (!syncState.connected || !syncState.autoSync) return;

    const timer = window.setTimeout(() => {
      void runSync(false);
    }, 3000);

    return () => window.clearTimeout(timer);
  }, [localChangeTick, syncState.connected, syncState.autoSync, runSync]);

  // Auto-sync when returning to the app from background (multi-device freshness)
  useEffect(() => {
    if (!syncState.connected || !syncState.autoSync) return;

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void runSync(false);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    let removeAppState: (() => Promise<void>) | null = null;
    if (Capacitor.isNativePlatform()) {
      CapApp.addListener('appStateChange', ({ isActive }) => {
        if (isActive) {
          void runSync(false);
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
  }, [syncState.connected, syncState.autoSync, runSync]);

  return {
    syncState,
    connect,
    syncNow,
    disconnect,
    updateConfig,
  };
}
