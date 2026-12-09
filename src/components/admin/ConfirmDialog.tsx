import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Button } from '../ui';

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
  const titleId = useId();
  const descId = useId();
  const cancelRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const [typed, setTyped] = useState('');

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    cancelRef.current?.focus();
    return () => previous?.focus?.();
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

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#16181C]/60 p-4 sm:items-center"
      onKeyDown={onKeyDown}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descId}
        className="w-full max-w-md space-y-4 rounded-xl border border-[#dce1de] bg-white p-5 shadow-xl"
      >
        <h2 id={titleId} className="font-display text-lg font-bold text-[#16181C]">
          {title}
        </h2>
        <div id={descId} className="space-y-2 text-sm text-[#4a5058]">
          {description}
        </div>

        {requireText && (
          <label className="block space-y-1.5 text-xs font-medium text-[#16181C]">
            Digite <strong className="break-all">{requireText}</strong> para confirmar
            <input
              type="text"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              autoComplete="off"
              spellCheck={false}
              className="min-h-11 w-full rounded-lg border border-[#c3cbc6] bg-white px-3.5 py-2 text-sm text-[#16181C] focus:border-[#0E7482] focus:outline-none"
            />
          </label>
        )}

        {error && (
          <p role="alert" className="rounded-lg bg-[#fdecec] px-3 py-2 text-xs text-[#B92B27]">
            {error}
          </p>
        )}

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            ref={cancelRef}
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="inline-flex min-h-11 items-center justify-center rounded-lg border border-[#c3cbc6] bg-white px-4 py-2.5 text-sm font-medium text-[#16181C] hover:bg-[#eef1f0] disabled:opacity-50"
          >
            Cancelar
          </button>
          <Button
            type="button"
            variant={tone === 'danger' ? 'danger' : 'dark'}
            disabled={busy || !matches}
            onClick={onConfirm}
          >
            {busy ? 'Aplicando...' : confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}
