import { Capacitor, registerPlugin } from '@capacitor/core';

interface ShareMediaNativePlugin {
  savePngToGallery(options: {
    base64: string;
    fileName: string;
  }): Promise<{ ok: boolean; location: string }>;
  shareImage(options: {
    base64: string;
    fileName: string;
    text?: string;
    targetPackage?: string;
  }): Promise<{ ok: boolean; mode: string }>;
  shareTextFile(options: {
    content: string;
    fileName: string;
    mimeType: string;
    title: string;
  }): Promise<{ ok: boolean }>;
  pickBackgroundImage(): Promise<{ dataUrl: string }>;
}

const ShareMediaNative = registerPlugin<ShareMediaNativePlugin>('ShareMedia');

export function isNativeAndroidMedia(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

export async function saveVersePngNative(
  dataUrl: string,
  fileName: string
): Promise<string> {
  const res = await ShareMediaNative.savePngToGallery({
    base64: dataUrl,
    fileName,
  });
  return res.location || 'Galería → Biblia365';
}

export async function shareVerseImageNative(
  dataUrl: string,
  fileName: string,
  text: string,
  targetPackage?: string
): Promise<string> {
  const res = await ShareMediaNative.shareImage({
    base64: dataUrl,
    fileName,
    text,
    targetPackage,
  });
  return res.mode;
}

export async function shareReportFileNative(
  content: string,
  fileName: string,
  mimeType: string,
  title: string
): Promise<void> {
  await ShareMediaNative.shareTextFile({
    content,
    fileName,
    mimeType,
    title,
  });
}

export async function pickGalleryImageNative(): Promise<string> {
  const res = await ShareMediaNative.pickBackgroundImage();
  return res.dataUrl;
}
