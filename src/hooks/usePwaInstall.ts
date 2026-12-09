import { useEffect, useState } from 'react';

export interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
  prompt: () => Promise<void>;
}

export type PwaPlatform = 'ios' | 'android_brave' | 'android_chrome' | 'desktop';

let cachedPrompt: BeforeInstallPromptEvent | null = null;
let listenerInitialized = false;
const subscribers = new Set<() => void>();

function notifySubscribers() {
  subscribers.forEach((fn) => fn());
}

export function initPwaInstallListener() {
  if (typeof window === 'undefined' || listenerInitialized) return;
  listenerInitialized = true;

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    cachedPrompt = event as BeforeInstallPromptEvent;
    notifySubscribers();
  });

  window.addEventListener('appinstalled', () => {
    cachedPrompt = null;
    notifySubscribers();
  });
}

export function isPwaStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const mediaStandalone =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(display-mode: standalone)').matches;
  const iosStandalone = Boolean(
    (window.navigator as Navigator & { standalone?: boolean }).standalone
  );
  return mediaStandalone || iosStandalone;
}

export function detectPwaPlatform(): PwaPlatform {
  if (typeof navigator === 'undefined') return 'desktop';
  const ua = navigator.userAgent || '';
  const isIos =
    /iPad|iPhone|iPod/.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (isIos) return 'ios';

  const isAndroid = /Android/i.test(ua);
  if (isAndroid) {
    const navWithBrave = navigator as Navigator & { brave?: { isBrave?: () => Promise<boolean> } };
    if (/Brave/i.test(ua) || Boolean(navWithBrave.brave)) {
      return 'android_brave';
    }
    return 'android_chrome';
  }
  return 'desktop';
}

export function usePwaInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(
    cachedPrompt
  );
  const [standalone, setStandalone] = useState<boolean>(() => isPwaStandalone());
  const [installedNow, setInstalledNow] = useState(false);
  const [platform] = useState<PwaPlatform>(() => detectPwaPlatform());

  useEffect(() => {
    initPwaInstallListener();
    const sync = () => {
      setDeferredPrompt(cachedPrompt);
      setStandalone(isPwaStandalone());
    };
    subscribers.add(sync);

    const media =
      typeof window !== 'undefined' && typeof window.matchMedia === 'function'
        ? window.matchMedia('(display-mode: standalone)')
        : null;
    const onMediaChange = () => setStandalone(isPwaStandalone());
    media?.addEventListener?.('change', onMediaChange);

    const onInstalled = () => {
      setInstalledNow(true);
      setStandalone(true);
    };
    window.addEventListener('appinstalled', onInstalled);

    return () => {
      subscribers.delete(sync);
      media?.removeEventListener?.('change', onMediaChange);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const promptInstall = async (): Promise<'accepted' | 'dismissed' | 'unavailable'> => {
    const promptEvent = cachedPrompt ?? deferredPrompt;
    if (!promptEvent) return 'unavailable';
    await promptEvent.prompt();
    const choice = await promptEvent.userChoice;
    cachedPrompt = null;
    setDeferredPrompt(null);
    if (choice.outcome === 'accepted') {
      setInstalledNow(true);
    }
    return choice.outcome;
  };

  return {
    canPromptNative: Boolean(deferredPrompt),
    isStandalone: standalone || installedNow,
    platform,
    promptInstall,
  };
}
