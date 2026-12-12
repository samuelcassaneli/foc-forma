import { createPortal } from 'react-dom';
import { useEffect, useId, useRef } from 'react';
import { AlertTriangle, CheckCircle2, ListOrdered, X } from 'lucide-react';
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
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const panel = panelRef.current;
    panel?.querySelector<HTMLElement>('[data-autofocus]')?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
        return;
      }
      if (e.key !== 'Tab' || !panel) return;
      const items = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE));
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
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
      previous?.focus?.();
    };
  }, [onClose]);

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink/60 p-0 sm:items-center sm:p-6"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="foc-enter flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-sheet bg-surface shadow-raised sm:rounded-sheet"
      >
        <div className="flex items-start justify-between gap-3 border-b border-line px-5 py-4">
          <div className="min-w-0">
            <h2 id={titleId} className="font-display text-xl font-bold text-ink">
              {exercise.namePt}
            </h2>
            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-sm text-ink-secondary">
              <StatusBadge>{exercise.muscleGroup}</StatusBadge>
              <span>{exercise.equipment}</span>
              {exercise.isCustomUpload && <StatusBadge tone="brand">Próprio</StatusBadge>}
            </div>
            {exercise.secondaryMuscles.length > 0 && (
              <p className="mt-1 text-xs text-ink-muted">
                Secundários: {exercise.secondaryMuscles.join(', ')}
              </p>
            )}
          </div>
          <IconButton label="Fechar" icon={X} onClick={onClose} data-autofocus="true" />
        </div>

        <div className="min-h-0 space-y-5 overflow-y-auto p-5">
          <ExerciseMediaPlayer exercise={exercise} large />

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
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
          {actions && <div className="flex flex-wrap gap-2 border-t border-line pt-4">{actions}</div>}
        </div>
      </div>
    </div>, document.body
  );
}
