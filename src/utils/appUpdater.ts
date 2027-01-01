import { Capacitor, registerPlugin } from '@capacitor/core';

export const CURRENT_APP_VERSION = '1.5.5';
export const GITHUB_REPO = 'converso72/app-lectura-biblica';
export const GITHUB_RELEASES_URL = `https://github.com/${GITHUB_REPO}/releases`;
export const GITHUB_ACTIONS_URL = `https://github.com/${GITHUB_REPO}/actions/workflows/android-apk.yml`;

interface AppUpdateNativePlugin {
  getAppVersion(): Promise<{ versionName: string; versionCode: number }>;
  openUrl(options: { url: string }): Promise<{ ok: boolean }>;
  downloadAndInstallApk(options: { url: string }): Promise<{ ok: boolean }>;
}

const AppUpdateNative = registerPlugin<AppUpdateNativePlugin>('AppUpdate');

export function isNativeAndroidUpdater(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

export async function getInstalledVersion(): Promise<{
  versionName: string;
  versionCode: number;
}> {
  if (isNativeAndroidUpdater()) {
    try {
      return await AppUpdateNative.getAppVersion();
    } catch {
      // fallback
    }
  }
  return { versionName: CURRENT_APP_VERSION, versionCode: 15 };
}

export async function openExternalUrl(url: string): Promise<void> {
  if (isNativeAndroidUpdater()) {
    try {
      await AppUpdateNative.openUrl({ url });
      return;
    } catch {
      // fallback
    }
  }
  window.open(url, '_blank', 'noopener,noreferrer');
}

export async function installApkFromUrl(url: string): Promise<void> {
  if (isNativeAndroidUpdater()) {
    await AppUpdateNative.downloadAndInstallApk({ url });
    return;
  }
  window.open(url, '_blank', 'noopener,noreferrer');
}

function parseSemver(raw: string): number[] {
  const cleaned = raw.replace(/^[^0-9]*/, '').split('-')[0];
  return cleaned
    .split('.')
    .map((n) => parseInt(n, 10))
    .map((n) => (Number.isFinite(n) ? n : 0));
}

export function isVersionNewer(remoteTag: string, currentVersion: string): boolean {
  const r = parseSemver(remoteTag);
  const c = parseSemver(currentVersion);
  const len = Math.max(r.length, c.length, 3);
  for (let i = 0; i < len; i++) {
    const rv = r[i] ?? 0;
    const cv = c[i] ?? 0;
    if (rv > cv) return true;
    if (rv < cv) return false;
  }
  return false;
}

export interface GitHubUpdateCheckResult {
  hasReleaseUpdate: boolean;
  currentVersion: string;
  currentVersionCode: number;
  latestVersion?: string;
  releaseTitle?: string;
  releaseNotes?: string;
  apkDownloadUrl?: string;
  releasePageUrl?: string;
  latestRunUrl?: string;
  latestCommitMessage?: string;
  checkedAt: string;
}

interface GitHubReleasePayload {
  tag_name?: string;
  name?: string;
  body?: string;
  html_url?: string;
  assets?: { name: string; browser_download_url: string }[];
}

export async function checkForGitHubUpdate(): Promise<GitHubUpdateCheckResult> {
  const installed = await getInstalledVersion();
  const checkedAt = new Date().toISOString();

  // 1. Check latest GitHub Release (direct APK download without login)
  let releaseData: GitHubReleasePayload | null = null;

  try {
    const relRes = await fetch(
      `https://api.github.com/repos/${GITHUB_REPO}/releases/latest`,
      {
        headers: { Accept: 'application/vnd.github+json' },
        cache: 'no-store',
      }
    );
    if (relRes.ok) {
      releaseData = (await relRes.json()) as GitHubReleasePayload;
    }
  } catch {
    // Ignore if no releases or offline
  }

  if (releaseData?.tag_name) {
    const apkAsset = releaseData.assets?.find((a) =>
      a.name.toLowerCase().endsWith('.apk')
    );
    const codeMatch = (releaseData.body || '').match(/versionCode[:\s`]*(\d+)/i);
    const remoteCode = codeMatch ? Number(codeMatch[1]) : 0;
    const newer =
      isVersionNewer(releaseData.tag_name, installed.versionName) ||
      (remoteCode > 0 && remoteCode > installed.versionCode);

    if (apkAsset) {
      return {
        hasReleaseUpdate: newer,
        currentVersion: installed.versionName,
        currentVersionCode: installed.versionCode,
        latestVersion: releaseData.tag_name,
        releaseTitle: releaseData.name || releaseData.tag_name,
        releaseNotes: releaseData.body || undefined,
        apkDownloadUrl: apkAsset.browser_download_url,
        releasePageUrl: releaseData.html_url || GITHUB_RELEASES_URL,
        checkedAt,
      };
    }
  }

  // 2. Fallback: inspect latest successful GitHub Actions APK build
  let latestRunUrl: string | undefined;
  let latestCommitMessage: string | undefined;
  try {
    const runRes = await fetch(
      `https://api.github.com/repos/${GITHUB_REPO}/actions/workflows/android-apk.yml/runs?status=success&per_page=1`,
      { headers: { Accept: 'application/vnd.github+json' } }
    );
    if (runRes.ok) {
      const json = (await runRes.json()) as {
        workflow_runs?: {
          html_url?: string;
          head_commit?: { message?: string };
        }[];
      };
      const run = json.workflow_runs?.[0];
      latestRunUrl = run?.html_url;
      latestCommitMessage = run?.head_commit?.message?.split('\n')[0];
    }
  } catch {
    // Ignore
  }

  return {
    hasReleaseUpdate: false,
    currentVersion: installed.versionName,
    currentVersionCode: installed.versionCode,
    releasePageUrl: GITHUB_RELEASES_URL,
    latestRunUrl: latestRunUrl || GITHUB_ACTIONS_URL,
    latestCommitMessage,
    checkedAt,
  };
}
