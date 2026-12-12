import { useIsPresent } from '../Motion';
import { createPortal } from 'react-dom';
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, ListOrdered, Maximize2, Minimize2, X } from 'lucide-react';
import type { Exercise } from '../../types/domain';
import { ExerciseMediaPlayer } from '../ExerciseMediaPlayer';
import { ICON_STROKE, IconButton, StatusBadge } from '../ui';

const FOCUSABLE =
  'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

/** Player grande em painel modal: mídia em loop, passo a passo e erros comuns. */
export function ExercisePlayerSheet({
  exercise,
  onClose,
  actions,
}: {
  exercise: Exercise;
  onClose: () => void;
  actions?: React.ReactNode;
}) {
  const present = useIsPresent();
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const titleId = useId();
  const [details, setDetails] = useState(false);
  const [nativeFullscreen, setNativeFullscreen] = useState(false);
  const hasDetails = Boolean(exercise.stepsPt?.length || exercise.commonMistakesPt?.length || exercise.attribution);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const fullscreenRequested = useRef(false);

  useLayoutEffect(() => {
    if (fullscreenRequested.current) return;
    fullscreenRequested.current = true;
    // Request on mount, before any animation/delay can consume the opening gesture.
    try {
      void panelRef.current?.requestFullscreen?.().catch(() => {});
    } catch {
      // Unsupported/blocked fullscreen keeps the existing viewport-sized preview.
    }
  }, []);

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const panel = panelRef.current;
    const app = document.getElementById('root');
    const wasInert = app?.inert ?? false;
    if (app) app.inert = true;
    panel?.querySelector<HTMLElement>('[data-autofocus]')?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        closeRef.current();
        return;
      }
      if (e.key !== 'Tab' || !panel) return;
      const items = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(item => item.getClientRects().length > 0);
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (e.shiftKey && (active === first || !panel.contains(active))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (active === last || !panel.contains(active))) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const fullscreenChanged = () => setNativeFullscreen(document.fullscreenElement === panel);
    document.addEventListener('fullscreenchange', fullscreenChanged);
    return () => {
      if (app) app.inert = wasInert;
      document.removeEventListener('fullscreenchange', fullscreenChanged);
      if (document.fullscreenElement === panel) void document.exitFullscreen()?.catch(() => {});
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
      previous?.focus?.({ preventScroll: true });
    };
  }, []);

  return createPortal(
    <div
      className="foc-motion foc-motion-backdrop fixed inset-0 z-[100] bg-surface"
      data-motion={present ? "open" : "closed"}
      inert={!present || undefined}
      aria-hidden={!present || undefined}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="flex h-dvh w-full flex-col overflow-hidden bg-surface pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]"
      >
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-line px-4 py-3 sm:px-6">
          <div className="min-w-0">
            <h2 id={titleId} className="font-display text-base font-bold text-ink sm:text-xl">
              {exercise.namePt}
            </h2>
            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-sm text-ink-secondary">
              <StatusBadge>{exercise.muscleGroup}</StatusBadge>
              <span>{exercise.equipment}</span>
              {exercise.isCustomUpload && <StatusBadge tone="brand">Próprio</StatusBadge>}
            </div>
            {exercise.secondaryMuscles?.length > 0 && (
              <p className="mt-1 text-xs text-ink-muted">
                Secundários: {exercise.secondaryMuscles.join(', ')}
              </p>
            )}
          </div>
          <div className="flex shrink-0 gap-1">
            {document.fullscreenEnabled && <IconButton label={nativeFullscreen ? 'Mostrar barras do navegador' : 'Ocultar barras do navegador'} icon={nativeFullscreen ? Minimize2 : Maximize2} onClick={() => {
              const request = nativeFullscreen ? document.exitFullscreen() : panelRef.current?.requestFullscreen();
              void request?.catch(() => {});
            }} />}
            <IconButton label="Fechar" icon={X} onClick={onClose} data-autofocus="true" className="shrink-0" />
          </div>
        </div>

        <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
          <div className={`min-h-0 min-w-0 flex-1 ${details ? 'hidden lg:block' : 'block'}`}><ExerciseMediaPlayer exercise={exercise} large fill /></div>
          {hasDetails && <div className={`${details ? 'block' : 'hidden lg:block'} min-h-0 overflow-y-auto p-5 lg:w-80 lg:shrink-0 xl:w-96`}>
          <div key={String(details)} className="foc-enter grid grid-cols-1 gap-5">
            {exercise.stepsPt?.length > 0 && (
              <section className="space-y-2">
                <h3 className="flex items-center gap-2 text-sm font-semibold text-ink">
                  <ListOrdered className="h-4 w-4 text-brand-ink" strokeWidth={ICON_STROKE} aria-hidden="true" />
                  Passo a passo
                </h3>
                <ol className="list-decimal space-y-2 pl-4 text-sm leading-relaxed text-ink-secondary">
                  {exercise.stepsPt.map((s, i) => (
                    <li key={i}>{s}</li>
                  ))}
                </ol>
              </section>
            )}
            {exercise.commonMistakesPt?.length > 0 && (
              <section className="space-y-2">
                <h3 className="flex items-center gap-2 text-sm font-semibold text-ink">
                  <AlertTriangle className="h-4 w-4 text-warning" strokeWidth={ICON_STROKE} aria-hidden="true" />
                  Erros comuns a evitar
                </h3>
                <ul className="list-disc space-y-2 pl-4 text-sm leading-relaxed text-ink-secondary">
                  {exercise.commonMistakesPt.map((s, i) => (
                    <li key={i}>{s}</li>
                  ))}
                </ul>
              </section>
            )}
          </div>

          {exercise.attribution && (
            <p className="flex items-center gap-1.5 border-t border-line pt-3 text-xs text-ink-muted">
              <CheckCircle2 className="h-3.5 w-3.5 text-brand-ink" strokeWidth={ICON_STROKE} aria-hidden="true" />
              Fonte / Atribuição: {exercise.attribution}
            </p>
          )}
          </div>}
        </div>
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-2">
          {hasDetails && <button type="button" className="min-h-11 rounded-control px-3 text-sm font-semibold text-brand-ink lg:hidden" aria-expanded={details} onClick={() => setDetails(value => !value)}>{details ? 'Voltar ao vídeo' : 'Passo a passo e orientações'}</button>}
          <span className={`${hasDetails ? 'hidden lg:block' : ''} text-sm text-ink-secondary`}>Feche para voltar à busca no mesmo lugar.</span>
          {actions && <div className="flex flex-wrap gap-2 border-t border-line pt-4">{actions}</div>}
        </div>
      </div>
    </div>, document.body
  );
}
