import { Capacitor } from '@capacitor/core';
import { CloudSyncPayload } from '../types';
import { mergeSyncPayloads } from './syncMerge';

const DEVICE_ID_KEY = 'biblia365_device_id_v1';
const GDRIVE_CONFIG_KEY = 'biblia365_gdrive_config_v1';
const GDRIVE_TOKEN_KEY = 'biblia365_gdrive_token_v1';
const PKCE_VERIFIER_KEY = 'biblia365_pkce_verifier_v1';

const SYNC_FILENAME = 'biblia365-sync.json';
const DRIVE_SCOPE =
  'https://www.googleapis.com/auth/drive.appdata https://www.googleapis.com/auth/userinfo.email https://www.googleapis.com/auth/userinfo.profile';

export const ANDROID_OAUTH_REDIRECT_URI =
  'com.converso72.lecturabiblica:/oauth2redirect';

export interface StoredDriveConfig {
  clientId: string;
  autoSync: boolean;
  lastSyncedAt?: string;
  email?: string;
  displayName?: string;
  fileId?: string;
}

export interface StoredDriveToken {
  accessToken: string;
  refreshToken?: string;
  expiresAt: number; // epoch ms
}

interface GisTokenResponse {
  access_token?: string;
  expires_in?: number;
  error?: string;
  error_description?: string;
}

interface GisTokenClient {
  requestAccessToken: (overrideConfig?: { prompt?: string }) => void;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: {
          initTokenClient: (config: {
            client_id: string;
            scope: string;
            callback: (resp: GisTokenResponse) => void;
          }) => GisTokenClient;
        };
      };
    };
  }
}

export function getOrCreateDeviceId(): string {
  try {
    const existing = localStorage.getItem(DEVICE_ID_KEY);
    if (existing) return existing;
    const id = `dev-${Math.random().toString(36).slice(2, 10)}-${Date.now().toString(36)}`;
    localStorage.setItem(DEVICE_ID_KEY, id);
    return id;
  } catch {
    return `dev-${Date.now()}`;
  }
}

export function getDefaultGoogleClientId(): string {
  const envVal = import.meta.env.VITE_GOOGLE_CLIENT_ID;
  return typeof envVal === 'string' ? envVal.trim() : '';
}

export function loadDriveConfig(): StoredDriveConfig {
  const fallback: StoredDriveConfig = {
    clientId: getDefaultGoogleClientId(),
    autoSync: true,
  };
  try {
    const raw = localStorage.getItem(GDRIVE_CONFIG_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<StoredDriveConfig>;
    return {
      clientId: (parsed.clientId || fallback.clientId || '').trim(),
      autoSync: parsed.autoSync !== undefined ? Boolean(parsed.autoSync) : true,
      lastSyncedAt: parsed.lastSyncedAt,
      email: parsed.email,
      displayName: parsed.displayName,
      fileId: parsed.fileId,
    };
  } catch {
    return fallback;
  }
}

export function saveDriveConfig(config: StoredDriveConfig): void {
  try {
    localStorage.setItem(GDRIVE_CONFIG_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage errors
  }
}

export function loadDriveToken(): StoredDriveToken | null {
  try {
    const raw = localStorage.getItem(GDRIVE_TOKEN_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as StoredDriveToken;
  } catch {
    return null;
  }
}

export function saveDriveToken(token: StoredDriveToken | null): void {
  try {
    if (!token) {
      localStorage.removeItem(GDRIVE_TOKEN_KEY);
    } else {
      localStorage.setItem(GDRIVE_TOKEN_KEY, JSON.stringify(token));
    }
  } catch {
    // Ignore storage errors
  }
}

export function isTokenValid(token: StoredDriveToken | null): boolean {
  if (!token?.accessToken) return false;
  return Date.now() < token.expiresAt - 60_000;
}

export function clearDriveSession(): void {
  saveDriveToken(null);
  const cfg = loadDriveConfig();
  saveDriveConfig({
    clientId: cfg.clientId,
    autoSync: cfg.autoSync,
    lastSyncedAt: cfg.lastSyncedAt,
  });
}

function isNativeAndroid(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

/* ============================================================================
 * Web / PWA: Google Identity Services (GIS)
 * ============================================================================ */

let gisLoadingPromise: Promise<void> | null = null;

function loadGisScript(): Promise<void> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Entorno sin navegador.'));
  }
  if (window.google?.accounts?.oauth2) {
    return Promise.resolve();
  }
  if (gisLoadingPromise) return gisLoadingPromise;

  gisLoadingPromise = new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => {
      gisLoadingPromise = null;
      reject(
        new Error(
          'No se pudo cargar Google Identity Services. Verifica tu conexión a internet.'
        )
      );
    };
    document.head.appendChild(script);
  });

  return gisLoadingPromise;
}

async function requestWebAccessToken(
  clientId: string,
  interactive: boolean
): Promise<StoredDriveToken> {
  await loadGisScript();
  const oauth2 = window.google?.accounts?.oauth2;
  if (!oauth2) {
    throw new Error('Google Identity Services no está disponible.');
  }

  return new Promise<StoredDriveToken>((resolve, reject) => {
    const tokenClient = oauth2.initTokenClient({
      client_id: clientId,
      scope: DRIVE_SCOPE,
      callback: (resp: GisTokenResponse) => {
        if (resp.error || !resp.access_token) {
          reject(
            new Error(
              resp.error_description ||
                resp.error ||
                'No se concedió acceso a Google Drive.'
            )
          );
          return;
        }
        const expiresIn = typeof resp.expires_in === 'number' ? resp.expires_in : 3600;
        const token: StoredDriveToken = {
          accessToken: resp.access_token,
          expiresAt: Date.now() + expiresIn * 1000,
        };
        saveDriveToken(token);
        resolve(token);
      },
    });

    tokenClient.requestAccessToken({ prompt: interactive ? 'select_account' : '' });
  });
}

/* ============================================================================
 * Native Android: OAuth 2.0 PKCE via system browser + custom scheme redirect
 * ============================================================================ */

function base64UrlEncode(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function generatePkcePair(): Promise<{ verifier: string; challenge: string }> {
  const randomBytes = new Uint8Array(32);
  crypto.getRandomValues(randomBytes);
  const verifier = base64UrlEncode(randomBytes.buffer);
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(verifier)
  );
  return { verifier, challenge: base64UrlEncode(digest) };
}

export async function startAndroidGoogleSignIn(clientId: string): Promise<void> {
  const { verifier, challenge } = await generatePkcePair();
  try {
    localStorage.setItem(PKCE_VERIFIER_KEY, verifier);
  } catch {
    // Ignore storage errors
  }

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: ANDROID_OAUTH_REDIRECT_URI,
    response_type: 'code',
    scope: DRIVE_SCOPE,
    code_challenge: challenge,
    code_challenge_method: 'S256',
    access_type: 'offline',
    prompt: 'select_account consent',
  });

  const authUrl = `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
  window.open(authUrl, '_system');
}

export async function handleAndroidOAuthRedirect(
  url: string
): Promise<StoredDriveToken | null> {
  if (!url.startsWith('com.converso72.lecturabiblica:')) return null;

  const parsed = new URL(url);
  const error = parsed.searchParams.get('error');
  if (error) {
    throw new Error(`Autorización de Google cancelada: ${error}`);
  }

  // Support implicit hash token if returned
  if (parsed.hash) {
    const hashParams = new URLSearchParams(parsed.hash.slice(1));
    const implicitToken = hashParams.get('access_token');
    if (implicitToken) {
      const expiresIn = Number(hashParams.get('expires_in') || 3600);
      const token: StoredDriveToken = {
        accessToken: implicitToken,
        expiresAt: Date.now() + expiresIn * 1000,
      };
      saveDriveToken(token);
      return token;
    }
  }

  const code = parsed.searchParams.get('code');
  if (!code) return null;

  const cfg = loadDriveConfig();
  if (!cfg.clientId) {
    throw new Error('Falta el Google OAuth Client ID en Ajustes.');
  }

  let verifier = '';
  try {
    verifier = localStorage.getItem(PKCE_VERIFIER_KEY) || '';
    localStorage.removeItem(PKCE_VERIFIER_KEY);
  } catch {
    // Ignore
  }

  const body = new URLSearchParams({
    client_id: cfg.clientId,
    code,
    code_verifier: verifier,
    grant_type: 'authorization_code',
    redirect_uri: ANDROID_OAUTH_REDIRECT_URI,
  });

  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });

  const data = (await res.json()) as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
    error_description?: string;
    error?: string;
  };

  if (!res.ok || !data.access_token) {
    throw new Error(
      data.error_description ||
        data.error ||
        'No se pudo intercambiar el código de autorización con Google.'
    );
  }

  const token: StoredDriveToken = {
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    expiresAt: Date.now() + (data.expires_in || 3600) * 1000,
  };
  saveDriveToken(token);
  return token;
}

async function refreshAndroidToken(
  clientId: string,
  refreshToken: string
): Promise<StoredDriveToken> {
  const body = new URLSearchParams({
    client_id: clientId,
    refresh_token: refreshToken,
    grant_type: 'refresh_token',
  });

  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });

  const data = (await res.json()) as {
    access_token?: string;
    expires_in?: number;
    error_description?: string;
    error?: string;
  };

  if (!res.ok || !data.access_token) {
    throw new Error(
      data.error_description || data.error || 'La sesión de Google ha expirado.'
    );
  }

  const nextToken: StoredDriveToken = {
    accessToken: data.access_token,
    refreshToken,
    expiresAt: Date.now() + (data.expires_in || 3600) * 1000,
  };
  saveDriveToken(nextToken);
  return nextToken;
}

/* ============================================================================
 * Google Drive REST API v3 (appDataFolder)
 * ============================================================================ */

async function ensureAccessToken(interactive: boolean): Promise<StoredDriveToken> {
  const existing = loadDriveToken();
  if (isTokenValid(existing)) {
    return existing as StoredDriveToken;
  }

  const cfg = loadDriveConfig();
  if (!cfg.clientId) {
    throw new Error(
      'Configura tu Google OAuth Client ID en Ajustes → Google Drive antes de conectar.'
    );
  }

  if (existing?.refreshToken) {
    return refreshAndroidToken(cfg.clientId, existing.refreshToken);
  }

  if (isNativeAndroid()) {
    if (!interactive) {
      throw new Error('Reconecta tu cuenta de Google Drive para sincronizar.');
    }
    await startAndroidGoogleSignIn(cfg.clientId);
    throw new Error('OAUTH_REDIRECT_STARTED');
  }

  return requestWebAccessToken(cfg.clientId, interactive);
}

async function fetchUserProfile(
  accessToken: string
): Promise<{ email?: string; name?: string }> {
  try {
    const res = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!res.ok) return {};
    const json = (await res.json()) as { email?: string; name?: string };
    return { email: json.email, name: json.name };
  } catch {
    return {};
  }
}

async function findSyncFileId(accessToken: string): Promise<string | null> {
  const q = encodeURIComponent(`name = '${SYNC_FILENAME}' and trashed = false`);
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files?spaces=appDataFolder&q=${q}&fields=files(id,name,modifiedTime)&pageSize=5`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  if (!res.ok) {
    throw new Error(`Error al buscar respaldo en Google Drive (${res.status}).`);
  }
  const data = (await res.json()) as { files?: { id: string }[] };
  return data.files?.[0]?.id || null;
}

async function downloadSyncPayload(
  accessToken: string,
  fileId: string
): Promise<CloudSyncPayload | null> {
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  if (res.status === 404) return null;
  if (!res.ok) {
    throw new Error(`Error al leer datos de Google Drive (${res.status}).`);
  }
  try {
    return (await res.json()) as CloudSyncPayload;
  } catch {
    return null;
  }
}

async function uploadSyncPayload(
  accessToken: string,
  payload: CloudSyncPayload,
  existingFileId?: string | null
): Promise<string> {
  const boundary = 'biblia365_drive_boundary';
  const metadata = existingFileId
    ? { name: SYNC_FILENAME, mimeType: 'application/json' }
    : {
        name: SYNC_FILENAME,
        mimeType: 'application/json',
        parents: ['appDataFolder'],
      };

  const body =
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: application/json\r\n\r\n` +
    `${JSON.stringify(payload)}\r\n` +
    `--${boundary}--`;

  const url = existingFileId
    ? `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(
        existingFileId
      )}?uploadType=multipart&fields=id`
    : `https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id`;

  const res = await fetch(url, {
    method: existingFileId ? 'PATCH' : 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': `multipart/related; boundary=${boundary}`,
    },
    body,
  });

  if (!res.ok) {
    throw new Error(`Error al guardar en Google Drive (${res.status}).`);
  }

  const data = (await res.json()) as { id: string };
  return data.id;
}

export interface SyncResult {
  mergedPayload: CloudSyncPayload;
  syncedAt: string;
  email?: string;
  displayName?: string;
  fileId: string;
}

export async function performGoogleDriveSync(
  localPayload: CloudSyncPayload,
  options: { interactive: boolean }
): Promise<SyncResult> {
  const token = await ensureAccessToken(options.interactive);
  const cfg = loadDriveConfig();

  let email = cfg.email;
  let displayName = cfg.displayName;
  if (!email) {
    const profile = await fetchUserProfile(token.accessToken);
    email = profile.email;
    displayName = profile.name;
  }

  let fileId = cfg.fileId || null;
  if (!fileId) {
    fileId = await findSyncFileId(token.accessToken);
  }

  let remotePayload: CloudSyncPayload | null = null;
  if (fileId) {
    remotePayload = await downloadSyncPayload(token.accessToken, fileId);
    if (!remotePayload) {
      // Cached fileId might be stale
      fileId = await findSyncFileId(token.accessToken);
      if (fileId) {
        remotePayload = await downloadSyncPayload(token.accessToken, fileId);
      }
    }
  }

  const mergedPayload = remotePayload
    ? mergeSyncPayloads(localPayload, remotePayload)
    : localPayload;

  const savedFileId = await uploadSyncPayload(
    token.accessToken,
    mergedPayload,
    fileId
  );

  const syncedAt = new Date().toISOString();
  saveDriveConfig({
    ...cfg,
    email,
    displayName,
    fileId: savedFileId,
    lastSyncedAt: syncedAt,
  });

  return {
    mergedPayload,
    syncedAt,
    email,
    displayName,
    fileId: savedFileId,
  };
}
