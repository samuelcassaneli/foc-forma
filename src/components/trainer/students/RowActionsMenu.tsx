import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { MoreHorizontal } from 'lucide-react';
import { ICON_STROKE } from '../../ui';

/**
 * Menu "Mais ações" discreto: o botão abre uma lista de ações secundárias.
 * Fecha com Esc, clique fora ou ao escolher um item. Alvos >= 44px.
 */
export function RowActionsMenu({
  label = 'Mais ações',
  children,
}: {
  label?: string;
  children: (close: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent | TouchEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('touchstart', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('touchstart', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        aria-label={label}
        title={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => setOpen((v) => !v)}
        className="inline-flex h-11 w-11 items-center justify-center rounded-control text-ink-secondary transition-colors hover:bg-surface-subtle hover:text-ink focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)] focus-visible:ring-1 focus-visible:ring-brand-ink"
      >
        <MoreHorizontal className="h-5 w-5" strokeWidth={ICON_STROKE} aria-hidden="true" />
      </button>
      {open && (
        <div
          id={menuId}
          role="menu"
          aria-label={label}
          className="foc-enter absolute right-0 z-20 mt-1 w-56 overflow-hidden rounded-card border border-line bg-surface p-1 shadow-raised"
        >
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  );
}

const ITEM =
  'flex min-h-11 w-full items-center gap-2.5 rounded-control px-3 text-left text-sm font-medium transition-colors focus-visible:outline-none focus-visible:bg-surface-subtle';

export function MenuItemButton({
  icon: Icon,
  children,
  danger = false,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  icon: React.ComponentType<{ className?: string; strokeWidth?: number; 'aria-hidden'?: boolean | 'true' }>;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      role="menuitem"
      {...props}
      className={`${ITEM} disabled:opacity-50 ${
        danger ? 'text-danger hover:bg-danger-soft' : 'text-ink-secondary hover:bg-surface-subtle hover:text-ink'
      }`}
    >
      <Icon className="h-4 w-4 shrink-0" strokeWidth={ICON_STROKE} aria-hidden="true" />
      {children}
    </button>
  );
}

export function menuItemLinkClass(): string {
  return `${ITEM} text-ink-secondary hover:bg-surface-subtle hover:text-ink`;
}
