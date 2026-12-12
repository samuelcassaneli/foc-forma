import { createPortal } from 'react-dom';
import { Presence } from '../../Motion';
import { useEffect, useLayoutEffect, useId, useRef, useState, type ReactNode } from 'react';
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
  const menuRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [position, setPosition] = useState({ left: 8, top: 8, maxHeight: 400, origin: 'top right' });
  const close = () => { setOpen(false); triggerRef.current?.focus({ preventScroll: true }); };
  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const rect = triggerRef.current?.getBoundingClientRect();
      const menu = menuRef.current;
      if (!rect || !menu) return;
      if (rect.bottom < 0 || rect.top > window.innerHeight) { setOpen(false); return; }
      const below = window.innerHeight - rect.bottom - 12;
      const above = rect.top - 12;
      const up = below < menu.scrollHeight && above > below;
      const height = Math.min(menu.scrollHeight, Math.max(44, up ? above : below));
      setPosition({ left: Math.max(8, Math.min(rect.right - menu.offsetWidth, window.innerWidth - menu.offsetWidth - 8)),
        top: up ? Math.max(8, rect.top - height - 4) : rect.bottom + 4,
        maxHeight: Math.max(44, up ? above : below), origin: up ? 'bottom right' : 'top right' });
    };
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => { window.removeEventListener('resize', place); window.removeEventListener('scroll', place, true); };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent | TouchEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node) && !menuRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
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
        ref={triggerRef}
        type="button"
        aria-label={label}
        title={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => setOpen((v) => !v)}
        onKeyDown={e => { if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); requestAnimationFrame(() => menuRef.current?.querySelector<HTMLElement>('[role="menuitem"]:not(:disabled)')?.focus()); } }}
        className="inline-flex h-11 w-11 items-center justify-center rounded-control text-ink-secondary transition-colors hover:bg-surface-subtle hover:text-ink focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)] focus-visible:ring-1 focus-visible:ring-brand-ink"
      >
        <MoreHorizontal className="h-5 w-5" strokeWidth={ICON_STROKE} aria-hidden="true" />
      </button>
      {createPortal(<Presence open={open} kind="menu">
        <div
          ref={menuRef}
          id={menuId}
          role="menu"
          aria-label={label}
          style={{ left: position.left, top: position.top, maxHeight: position.maxHeight, '--menu-origin': position.origin } as React.CSSProperties}
          onKeyDown={e => {
            const items = Array.from(menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]:not(:disabled)') ?? []);
            const index = items.indexOf(document.activeElement as HTMLElement);
            if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) {
              e.preventDefault();
              const next = e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1 : (index + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
              items[next]?.focus();
            }
            if (e.key === 'Tab') close();
          }}
          className="fixed z-50 w-56 max-w-[calc(100vw-16px)] overflow-y-auto overscroll-contain rounded-card border border-line bg-surface p-1 shadow-raised"
        >
          {children(close)}
        </div>
      </Presence>, document.body)}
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
