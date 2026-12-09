// Web Push no navegador: suporte, permissão, assinatura e cancelamento.
// A chave VAPID pública vem de VITE_VAPID_PUBLIC_KEY; sem ela o push fica "indisponível".
import { dataService } from '../services/dataService';

export type PushDeviceType = 'android' | 'ios' | 'desktop' | 'outro';
export type PushPermission = 'granted' | 'denied' | 'default' | 'unsupported';

export function getVapidPublicKey(): string {
  return (import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined)?.trim() || '';
}

export function isPushConfigured(): boolean {
  return getVapidPublicKey().length > 0;
}

export function isPushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

export function getPermission(): PushPermission {
  if (!isPushSupported()) return 'unsupported';
  return Notification.permission as PushPermission;
}

export function detectDeviceType(
  ua: string = typeof navigator !== 'undefined' ? navigator.userAgent : ''
): PushDeviceType {
  if (/iPhone|iPad|iPod/i.test(ua)) return 'ios';
  if (/Android/i.test(ua)) return 'android';
  if (/Windows|Macintosh|Mac OS X|Linux|CrOS/i.test(ua)) return 'desktop';
  return 'outro';
}

export function isIosDevice(ua?: string): boolean {
  return detectDeviceType(ua) === 'ios';
}

/** iOS só entrega push a PWA instalado na Tela de Início (iOS 16.4+). */
export function isStandalonePwa(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = navigator as Navigator & { standalone?: boolean };
  return (
    window.matchMedia?.('(display-mode: standalone)').matches === true || nav.standalone === true
  );
}

/** Só caminhos internos /app...; qualquer outra coisa vira '/app'. Espelha public/push-sw.js. */
export function sanitizeNotificationUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '/app';
  const value = raw.trim();
  if (!value.startsWith('/') || value.startsWith('//') || value.includes('\\')) return '/app';
  if (value !== '/app' && !value.startsWith('/app/') && !value.startsWith('/app?')) return '/app';
  return value;
}

export function urlBase64ToUint8Array(base64: string): Uint8Array {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, '+').replace(/_/g, '/'));
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

async function getRegistration(): Promise<ServiceWorkerRegistration> {
  return navigator.serviceWorker.ready;
}

export async function getCurrentSubscription(): Promise<PushSubscription | null> {
  if (!isPushSupported()) return null;
  try {
    const reg = await getRegistration();
    return await reg.pushManager.getSubscription();
  } catch {
    return null;
  }
}

/** Pede permissão (chamar SOMENTE em clique do usuário) e registra o dispositivo. */
export async function subscribePush(): Promise<{ ok: boolean; reason?: string }> {
  if (!isPushSupported()) return { ok: false, reason: 'unsupported' };
  const key = getVapidPublicKey();
  if (!key) return { ok: false, reason: 'not_configured' };

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return { ok: false, reason: 'denied' };

  const reg = await getRegistration();
  const existing = await reg.pushManager.getSubscription();
  const subscription =
    existing ??
    (await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(key) as BufferSource,
    }));

  const json = subscription.toJSON();
  if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) {
    return { ok: false, reason: 'invalid_subscription' };
  }
  await dataService.savePushSubscription({
    endpoint: json.endpoint,
    p256dh: json.keys.p256dh,
    auth: json.keys.auth,
    deviceType: detectDeviceType(),
    userAgent: navigator.userAgent.slice(0, 300),
  });
  return { ok: true };
}

export async function unsubscribePush(): Promise<void> {
  const subscription = await getCurrentSubscription();
  if (!subscription) return;
  await dataService.removePushSubscription(subscription.endpoint);
  await subscription.unsubscribe();
}
