import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { statusFromGeolocationError, useGeolocation } from './useGeolocation';

type Success = (pos: { coords: { latitude: number; longitude: number; accuracy: number } }) => void;
type Failure = (err: { code: number }) => void;

function mockGeolocation(impl: (ok: Success, fail: Failure, opts?: PositionOptions) => void) {
  const getCurrentPosition = vi.fn(impl);
  Object.defineProperty(navigator, 'geolocation', {
    configurable: true,
    value: { getCurrentPosition },
  });
  return getCurrentPosition;
}

afterEach(() => {
  Object.defineProperty(navigator, 'geolocation', { configurable: true, value: undefined });
  localStorage.clear();
});

describe('useGeolocation', () => {
  it('mapeia códigos de erro da Geolocation API', () => {
    expect(statusFromGeolocationError(1)).toBe('denied');
    expect(statusFromGeolocationError(2)).toBe('unavailable');
    expect(statusFromGeolocationError(3)).toBe('timeout');
    expect(statusFromGeolocationError(99)).toBe('error');
  });

  it('fica ativo com a posição em memória, usa alta precisão e não grava no localStorage', async () => {
    const spy = mockGeolocation((ok) =>
      ok({ coords: { latitude: -23.5614, longitude: -46.6559, accuracy: 12 } })
    );
    const setItem = vi.spyOn(Storage.prototype, 'setItem');
    const { result } = renderHook(() => useGeolocation());

    await act(async () => {
      await result.current.request();
    });

    expect(result.current.status).toBe('active');
    expect(result.current.position).toEqual({ latitude: -23.5614, longitude: -46.6559 });
    expect(spy.mock.calls[0][2]).toMatchObject({ enableHighAccuracy: true, timeout: 10000 });
    expect(setItem).not.toHaveBeenCalled();

    act(() => result.current.clear());
    expect(result.current.status).toBe('idle');
    expect(result.current.position).toBeNull();
    setItem.mockRestore();
  });

  it('informa permissão negada', async () => {
    mockGeolocation((_ok, fail) => fail({ code: 1 }));
    const { result } = renderHook(() => useGeolocation());
    await act(async () => {
      await result.current.request();
    });
    expect(result.current.status).toBe('denied');
    expect(result.current.message).toMatch(/negada/);
  });

  it('informa indisponível quando o navegador não tem Geolocation API', async () => {
    const { result } = renderHook(() => useGeolocation());
    await act(async () => {
      await result.current.request();
    });
    expect(result.current.status).toBe('unavailable');
  });
});
