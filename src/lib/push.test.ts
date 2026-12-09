import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  detectDeviceType,
  getPermission,
  isPushConfigured,
  isPushSupported,
  sanitizeNotificationUrl,
  urlBase64ToUint8Array,
} from './push';

describe('push helpers', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('detecta o tipo de dispositivo pelo user agent', () => {
    expect(detectDeviceType('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)')).toBe('ios');
    expect(detectDeviceType('Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/120')).toBe('android');
    expect(detectDeviceType('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120')).toBe(
      'desktop'
    );
    expect(detectDeviceType('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)')).toBe('desktop');
    expect(detectDeviceType('curl/8.0')).toBe('outro');
  });

  it('aceita apenas URLs internas /app', () => {
    expect(sanitizeNotificationUrl('/app/personal')).toBe('/app/personal');
    expect(sanitizeNotificationUrl('/app')).toBe('/app');
    expect(sanitizeNotificationUrl('https://evil.com/app')).toBe('/app');
    expect(sanitizeNotificationUrl('//evil.com')).toBe('/app');
    expect(sanitizeNotificationUrl('/admin')).toBe('/app');
    expect(sanitizeNotificationUrl('/app\\..\\x')).toBe('/app');
    expect(sanitizeNotificationUrl(undefined)).toBe('/app');
  });

  it('converte chave VAPID base64url em bytes', () => {
    const bytes = urlBase64ToUint8Array('AQID_w');
    expect(Array.from(bytes)).toEqual([1, 2, 3, 255]);
  });

  it('reporta navegador sem suporte a push', () => {
    // jsdom não possui PushManager
    expect(isPushSupported()).toBe(false);
    expect(getPermission()).toBe('unsupported');
  });

  it('sem VITE_VAPID_PUBLIC_KEY o push fica indisponível', () => {
    expect(isPushConfigured()).toBe(false);
  });
});
