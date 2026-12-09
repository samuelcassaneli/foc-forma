import { useCallback, useEffect, useRef, useState } from 'react';
import type { GeoPoint } from '../domain/geo';

/**
 * Hook de geolocalização com permissão explícita.
 * Privacidade: a posição fica APENAS em memória (estado React) — não é gravada em
 * localStorage/sessionStorage nem enviada ao servidor por este hook.
 */
export type GeolocationStatus =
  | 'idle'
  | 'requesting'
  | 'active'
  | 'denied'
  | 'unavailable'
  | 'timeout'
  | 'error';

export interface GeolocationState {
  status: GeolocationStatus;
  position: GeoPoint | null;
  accuracyMeters: number | null;
  message: string | null;
}

export const GEOLOCATION_MESSAGES: Record<Exclude<GeolocationStatus, 'idle' | 'active'>, string> = {
  requesting: 'Pedindo permissão de localização ao navegador...',
  denied:
    'Permissão de localização negada. Libere o acesso à localização nas configurações do navegador para buscar por perto.',
  unavailable:
    'Localização indisponível neste aparelho ou navegador. Verifique se o GPS/localização está ativo.',
  timeout: 'A localização demorou demais para responder. Tente novamente em um local com melhor sinal.',
  error: 'Não foi possível obter sua localização. Tente novamente.',
};

/** Converte um GeolocationPositionError (código 1/2/3) no status do hook. */
export function statusFromGeolocationError(code: number): GeolocationStatus {
  if (code === 1) return 'denied';
  if (code === 2) return 'unavailable';
  if (code === 3) return 'timeout';
  return 'error';
}

const IDLE: GeolocationState = { status: 'idle', position: null, accuracyMeters: null, message: null };

export interface UseGeolocationOptions {
  timeoutMs?: number;
  enableHighAccuracy?: boolean;
}

export function useGeolocation(options: UseGeolocationOptions = {}) {
  const { timeoutMs = 10000, enableHighAccuracy = true } = options;
  const [state, setState] = useState<GeolocationState>(IDLE);
  const requestIdRef = useRef(0);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const request = useCallback((): Promise<GeoPoint | null> => {
    const requestId = ++requestIdRef.current;
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setState({ ...IDLE, status: 'unavailable', message: GEOLOCATION_MESSAGES.unavailable });
      return Promise.resolve(null);
    }

    setState((prev) => ({ ...prev, status: 'requesting', message: GEOLOCATION_MESSAGES.requesting }));

    return new Promise((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          if (!mountedRef.current || requestId !== requestIdRef.current) return resolve(null);
          const point = { latitude: pos.coords.latitude, longitude: pos.coords.longitude };
          setState({
            status: 'active',
            position: point,
            accuracyMeters: Number.isFinite(pos.coords.accuracy) ? pos.coords.accuracy : null,
            message: null,
          });
          resolve(point);
        },
        (err) => {
          if (!mountedRef.current || requestId !== requestIdRef.current) return resolve(null);
          const status = statusFromGeolocationError(err.code);
          setState({
            ...IDLE,
            status,
            message: GEOLOCATION_MESSAGES[status as keyof typeof GEOLOCATION_MESSAGES],
          });
          resolve(null);
        },
        { enableHighAccuracy, timeout: timeoutMs, maximumAge: 0 }
      );
    });
  }, [enableHighAccuracy, timeoutMs]);

  /** Descarta a posição da memória (desativa a busca por perto). */
  const clear = useCallback(() => {
    requestIdRef.current += 1;
    setState(IDLE);
  }, []);

  return { ...state, request, clear };
}
