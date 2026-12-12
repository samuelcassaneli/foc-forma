import { createPortal } from 'react-dom';
import { useIsPresent } from '../Motion';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Button, TextInput } from '../ui';

interface ConfirmDialogProps {
  title: string;
  description: ReactNode;
  confirmLabel: string;
  tone?: 'dark' | 'danger';
  /** Quando informado, o usuário precisa digitar exatamente este texto para habilitar a confirmação. */
  requireText?: string;
  busy?: boolean;
  error?: string | null;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  title,
  description,
  confirmLabel,
  tone = 'dark',
  requireText,
  busy = false,
  error,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const present = useIsPresent();
  const titleId = useId();
  const descId = useId();
  const cancelRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const [typed, setTyped] = useState('');

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const root = document.getElementById('root');
    const wasInert = root?.inert ?? false;
    const overflow = document.body.style.overflow;
    if (root) root.inert = true;
    document.body.style.overflow = 'hidden';
    cancelRef.current?.focus();
    return () => {
      if (root) root.inert = wasInert;
      document.body.style.overflow = overflow;
      previous?.focus?.({ preventScroll: true });
    };
  }, []);

  const matches =
    !requireText || typed.trim().toLowerCase() === requireText.trim().toLowerCase();

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      if (!busy) onCancel();
      return;
    }
    if (e.key === 'Tab') {
      const nodes = dialogRef.current?.querySelectorAll<HTMLElement>(
        'button:not([disabled]), input:not([disabled])'
      );
      if (!nodes || nodes.length === 0) return;
      const first = nodes[0];
      const last = nodes[nodes.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
  };

  return createPortal(
    <div
      data-motion={present ? "open" : "closed"}
      inert={!present || undefined}
      aria-hidden={!present || undefined}
      className="foc-motion foc-motion-backdrop fixed inset-0 z-50 flex items-end justify-center bg-ink/60 p-4 sm:items-center"
      onKeyDown={onKeyDown}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descId}
        className="max-h-[calc(100dvh-2rem)] overflow-y-auto w-full max-w-md space-y-4 rounded-sheet border border-line bg-surface p-6 shadow-raised"
      >
        <h2 id={titleId} className="font-display text-lg font-bold text-ink">
          {title}
        </h2>
        <div id={descId} className="space-y-2 text-sm text-ink-secondary">
          {description}
        </div>

        {requireText && (
          <label className="block space-y-1.5 text-xs font-medium text-ink">
            Digite <strong className="break-all">{requireText}</strong> para confirmar
            <TextInput
              type="text"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              autoComplete="off"
              spellCheck={false}
            />
          </label>
        )}

        {error && (
          <p role="alert" className="rounded-control bg-danger-soft px-3 py-2 text-xs text-danger">
            {error}
          </p>
        )}

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button ref={cancelRef} type="button" variant="secondary" disabled={busy} onClick={onCancel}>
            Cancelar
          </Button>
          <Button
            type="button"
            variant={tone === 'danger' ? 'danger' : 'primary'}
            disabled={busy || !matches}
            onClick={onConfirm}
          >
            {busy ? 'Aplicando...' : confirmLabel}
          </Button>
        </div>
      </div>
    </div>, document.body
  );
}
