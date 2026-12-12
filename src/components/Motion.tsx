import { createContext, useContext, cloneElement, useEffect, useLayoutEffect, useRef, useState, type HTMLAttributes, type ReactElement, type ReactNode } from 'react';

export function reducedMotion() {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
}

export function motionDurationMs(property: string, fallback: number) {
  const raw = getComputedStyle(document.documentElement).getPropertyValue(property).trim();
  const value = parseFloat(raw);
  if (!Number.isFinite(value)) return fallback;
  return raw.endsWith('ms') ? value : raw.endsWith('s') ? value * 1000 : fallback;
}

/** CSS owns timings; JS only keeps an exiting surface alive until its transition ends. */
export function motionExitMs() {
  if (reducedMotion()) return 0;
  return motionDurationMs('--motion-exit', 140);
}

export function usePresence(open: boolean) {
  const [mounted, setMounted] = useState(open);
  if (open && !mounted) setMounted(true);
  useEffect(() => {
    if (open || !mounted) return;
    const duration = motionExitMs();
    if (!duration) { setMounted(false); return; }
    const timer = window.setTimeout(() => setMounted(false), duration);
    return () => window.clearTimeout(timer);
  }, [open, mounted]);
  return open || mounted;
}

/** Native surface; no extra layout wrapper. Exiting content cannot receive input. */
export function Presence({ open, children, kind = 'panel' }: {
  open: boolean;
  children: ReactElement<HTMLAttributes<HTMLElement>>;
  kind?: 'panel' | 'menu' | 'toast' | 'backdrop';
}) {
  const mounted = usePresence(open);
  const last = useRef(children);
  useLayoutEffect(() => { if (open) last.current = children; }, [children, open]);
  if (!mounted) return null;
  const child = open ? children : last.current;
  return cloneElement(child, {
    className: `${child.props.className ?? ''} foc-motion foc-motion-${kind}`,
    'data-motion': open ? 'open' : 'closed',
    inert: !open || undefined,
    'aria-hidden': !open || undefined,
  } as HTMLAttributes<HTMLElement>);
}

/** Height transition for inline forms/sections; content unmounts after closing. */
export function Collapse({ open, children }: { open: boolean; children: ReactNode }) {
  const mounted = usePresence(open);
  const last = useRef(children);
  useLayoutEffect(() => { if (open) last.current = children; }, [children, open]);
  return <div className="foc-collapse" data-open={open} inert={!open || undefined} aria-hidden={!open || undefined}>
    <div>{mounted ? (open ? children : last.current) : null}</div>
  </div>;
}

const PresentContext = createContext(true);
export const useIsPresent = () => useContext(PresentContext);

/** Retain portal components as well as their focus/scroll cleanup through exit. */
export function PresenceBoundary({ children }: { children: ReactNode }) {
  const open = Boolean(children);
  const mounted = usePresence(open);
  const last = useRef(children);
  useLayoutEffect(() => { if (open) last.current = children; }, [children, open]);
  return mounted ? <PresentContext.Provider value={open}>{open ? children : last.current}</PresentContext.Provider> : null;
}

/** Screen readers receive the final value once; only the visual numeral counts up. */
export function AnimatedNumber({ value }: { value: number }) {
  const visual = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const node = visual.current;
    if (!node) return;
    node.textContent = String(value);
    if (reducedMotion() || typeof requestAnimationFrame === 'undefined') return;
    const duration = motionDurationMs('--motion-progress', 300);
    const media = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    let frame = 0;
    let start: number | undefined;
    const stop = () => { cancelAnimationFrame(frame); node.textContent = String(value); };
    const tick = (time: number) => {
      start ??= time;
      const progress = Math.min(1, (time - start) / duration);
      node.textContent = String(Math.round(value * (1 - Math.pow(1 - progress, 3))));
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    media?.addEventListener('change', stop);
    return () => { stop(); media?.removeEventListener('change', stop); };
  }, [value]);
  return <><span className="sr-only">{value}</span><span ref={visual} aria-hidden="true">{value}</span></>;
}
