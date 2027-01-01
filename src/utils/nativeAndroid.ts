import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { SplashScreen } from '@capacitor/splash-screen';
import { StatusBar, Style } from '@capacitor/status-bar';
import { ReaderTheme } from '../types';

export function isNativePlatform(): boolean {
  return Capacitor.isNativePlatform();
}

export function isNativeAndroid(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

export async function hideNativeSplash(): Promise<void> {
  if (!isNativePlatform()) return;
  try {
    await SplashScreen.hide();
  } catch {
    // Ignore on web or if splash is already hidden
  }
}

export async function syncNativeStatusBar(
  mode: 'default' | ReaderTheme
): Promise<void> {
  if (!isNativePlatform()) return;
  try {
    if (mode === 'night') {
      await StatusBar.setBackgroundColor({ color: '#141413' });
      await StatusBar.setStyle({ style: Style.Dark });
    } else if (mode === 'sepia') {
      await StatusBar.setBackgroundColor({ color: '#F4ECD8' });
      await StatusBar.setStyle({ style: Style.Light });
    } else {
      await StatusBar.setBackgroundColor({ color: '#FAF7F2' });
      await StatusBar.setStyle({ style: Style.Light });
    }
  } catch {
    // Ignore if plugin is unavailable
  }
}

/**
 * Registers the Android hardware/gesture Back button handler.
 * If `onBack` returns true, default exit behavior is prevented.
 */
export function registerAndroidBackHandler(
  onBack: () => boolean
): () => void {
  if (!isNativeAndroid()) {
    return () => {};
  }

  let removeListener: (() => Promise<void>) | null = null;
  let disposed = false;

  CapApp.addListener('backButton', () => {
    const handled = onBack();
    if (!handled) {
      CapApp.exitApp();
    }
  })
    .then((handle) => {
      if (disposed) {
        void handle.remove();
      } else {
        removeListener = () => handle.remove();
      }
    })
    .catch(() => {
      // Ignore if unavailable
    });

  return () => {
    disposed = true;
    if (removeListener) {
      void removeListener();
    }
  };
}
