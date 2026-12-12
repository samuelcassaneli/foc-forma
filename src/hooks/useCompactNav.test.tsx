import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useCompactNav } from './useCompactNav';

const scroll = (y: number) => act(() => {
  Object.defineProperty(window, 'scrollY', { configurable: true, value: y });
  window.dispatchEvent(new Event('scroll'));
});
afterEach(() => { vi.useRealTimers(); scroll(0); });
describe('compact mobile navigation', () => {
  it('shrinks down, expands up and restores after scrolling stops', () => {
    vi.useFakeTimers();
    const { result } = renderHook(() => useCompactNav('/app/aluno', false));
    scroll(100); expect(result.current).toBe(true);
    scroll(90); expect(result.current).toBe(false);
    scroll(150); expect(result.current).toBe(true);
    act(() => vi.advanceTimersByTime(700)); expect(result.current).toBe(false);
  });
  it('ignores jitter, restores at top and stays expanded with menu open', () => {
    const { result, rerender } = renderHook(({ open }) => useCompactNav('/app/personal', open), { initialProps: { open: false } });
    scroll(100); expect(result.current).toBe(true);
    scroll(99); expect(result.current).toBe(true);
    scroll(0); expect(result.current).toBe(false);
    rerender({ open: true }); scroll(200); expect(result.current).toBe(false);
  });
  it('resets on navigation and cleans up pending timers', () => {
    vi.useFakeTimers();
    const { result, rerender, unmount } = renderHook(({ route }) => useCompactNav(route, false), { initialProps: { route: '/app/aluno' } });
    scroll(100); expect(result.current).toBe(true);
    rerender({ route: '/app/aluno/evolucao' }); expect(result.current).toBe(false);
    scroll(200); unmount(); expect(vi.getTimerCount()).toBe(0);
  });
});
