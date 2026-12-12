import type { ReactNode } from 'react';
import { ICON_STROKE, type IconType } from '../../ui';

/** Estado vazio compacto: uma linha com ícone + texto (sem bloco alto). */
export function InlineEmpty({
  icon: Icon,
  children,
  action,
}: {
  icon: IconType;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex min-h-11 flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-secondary">
      <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-control bg-brand-soft text-brand-ink">
        <Icon className="h-4 w-4" strokeWidth={ICON_STROKE} aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1 font-medium text-ink">{children}</span>
      {action}
    </div>
  );
}
