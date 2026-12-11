import type { ButtonHTMLAttributes, ComponentType, InputHTMLAttributes, ReactNode } from 'react';

export function BrandMark({ compact = false }: { compact?: boolean }) {
  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <svg
        width="32"
        height="32"
        viewBox="0 0 64 64"
        fill="none"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect width="64" height="64" rx="14" fill="#16181C" />
        <path d="M18 18H46V24H25V30H41V36H25V46H18V18Z" fill="#f7f8f7" />
        <rect x="37" y="40" width="9" height="6" rx="1.5" fill="#35C8D8" />
      </svg>
      {!compact && (
        <span className="font-display text-lg font-bold tracking-tight">
          FOC <span className="text-[#35C8D8]">Forma</span>
        </span>
      )}
    </div>
  );
}

type ButtonVariant = 'primary' | 'secondary' | 'dark' | 'ghost' | 'danger';

export function Button({
  variant = 'dark',
  className = '',
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant }) {
  const variants: Record<ButtonVariant, string> = {
    dark: 'bg-[#16181C] text-[#f7f8f7] hover:bg-[#262a31] active:bg-[#101215]',
    primary:
      'bg-[#0E7482] text-white shadow-[0_1px_2px_rgba(14,116,130,0.25)] hover:bg-[#0b616d] active:bg-[#094f59]',
    secondary:
      'bg-white text-[#16181C] border border-[#c3cbc6] hover:bg-[#eef1f0] active:bg-[#e4e8e6]',
    ghost: 'bg-transparent text-[#4a5058] hover:bg-[#eef1f0] hover:text-[#16181C]',
    danger: 'bg-[#B92B27] text-white hover:bg-[#99221f]',
  };

  return (
    <button
      className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-[background-color,transform,box-shadow] duration-150 active:scale-[0.98] disabled:opacity-50 disabled:active:scale-100 ${variants[variant]} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

export function StatusBadge({
  tone = 'neutral',
  children,
}: {
  tone?: 'neutral' | 'brand' | 'success' | 'warning' | 'danger';
  children: ReactNode;
}) {
  const styles = {
    neutral: 'bg-[#eef1f0] text-[#4a5058] border-[#dce1de]',
    brand: 'bg-[#e6f7f9] text-[#0E7482] border-[#b7e6ec]',
    success: 'bg-[#e7f5ee] text-[#157F4C] border-[#bde4d0]',
    warning: 'bg-[#fef4e4] text-[#9A5B00] border-[#f2d6a6]',
    danger: 'bg-[#fdecec] text-[#B92B27] border-[#f4c6c5]',
  };

  return (
    <span
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-md border px-2.5 py-0.5 text-xs font-medium ${styles[tone]}`}
    >
      {children}
    </span>
  );
}

export function Field({
  label,
  htmlFor,
  helper,
  error,
  children,
}: {
  label: string;
  htmlFor: string;
  helper?: string;
  error?: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={htmlFor} className="block text-sm font-medium text-[#16181C]">
        {label}
      </label>
      {children}
      {error ? (
        <p className="text-xs font-medium text-[#B92B27]" role="alert">
          {error}
        </p>
      ) : helper ? (
        <p className="text-xs text-[#4a5058]">{helper}</p>
      ) : null}
    </div>
  );
}

export function TextInput(props: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className={`min-h-11 w-full rounded-xl border border-[#c3cbc6] bg-white px-3.5 py-2 text-sm text-[#16181C] placeholder:text-[#8a929c] transition-[border-color,box-shadow] focus:border-[#0E7482] focus:shadow-[0_0_0_3px_rgba(53,200,216,0.18)] focus:outline-none disabled:bg-[#eef1f0] ${props.className ?? ''}`}
    />
  );
}

export function formatDatePtBr(iso?: string): string {
  if (!iso) return '—';
  const clean = iso.slice(0, 10);
  const parts = clean.split('-');
  if (parts.length !== 3) return iso;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function daysUntil(iso?: string): number | null {
  if (!iso) return null;
  const target = new Date(`${iso.slice(0, 10)}T00:00:00`);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

/** Cartão padrão: borda fina + sombra leve, raio consistente. `interactive` sobe a sombra no hover. */
export function Card({
  children,
  className = '',
  interactive = false,
  as: Tag = 'div',
  ...rest
}: {
  children: ReactNode;
  className?: string;
  interactive?: boolean;
  as?: 'div' | 'section' | 'article' | 'li' | 'form';
} & Record<string, unknown>) {
  return (
    <Tag
      {...rest}
      className={`rounded-2xl border border-[#e1e5e3] bg-white shadow-[var(--shadow-card)] ${
        interactive ? 'transition-shadow duration-150 hover:shadow-[var(--shadow-card-hover)]' : ''
      } ${className}`}
    >
      {children}
    </Tag>
  );
}

type IconType = ComponentType<{ className?: string; strokeWidth?: number; 'aria-hidden'?: boolean | 'true' }>;

/** Título de seção de cartão com ícone discreto e ação opcional à direita. */
export function CardHeader({
  icon: Icon,
  title,
  action,
}: {
  icon?: IconType;
  title: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <h2 className="flex items-center gap-2 font-display text-base font-bold text-[#16181C]">
        {Icon && (
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#e6f7f9] text-[#0E7482]">
            <Icon className="h-4 w-4" strokeWidth={1.9} aria-hidden="true" />
          </span>
        )}
        {title}
      </h2>
      {action}
    </div>
  );
}

/** Número do dia em destaque (Início). */
export function StatTile({
  label,
  value,
  hint,
  icon: Icon,
  tone = 'neutral',
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  icon?: IconType;
  tone?: 'neutral' | 'brand' | 'warning' | 'success';
}) {
  const toneClass = {
    neutral: 'text-[#16181C]',
    brand: 'text-[#0E7482]',
    warning: 'text-[#9A5B00]',
    success: 'text-[#157F4C]',
  }[tone];
  return (
    <Card className="p-4">
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-medium text-[#4a5058]">{label}</p>
        {Icon && <Icon className="h-4 w-4 text-[#8a929c]" strokeWidth={1.75} aria-hidden="true" />}
      </div>
      <p className={`mt-1 font-display text-3xl font-bold tabular-nums leading-none ${toneClass}`}>
        {value}
      </p>
      {hint && <p className="mt-1.5 text-xs text-[#646c75]">{hint}</p>}
    </Card>
  );
}

/** Estado vazio acolhedor: ícone + frase curta + ação. Nunca tela morta. */
export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  compact = false,
}: {
  icon: IconType;
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  compact?: boolean;
}) {
  return (
    <div className={`flex flex-col items-center text-center ${compact ? 'gap-2 py-4' : 'gap-3 py-8'}`}>
      <span
        className={`inline-flex items-center justify-center rounded-2xl bg-[#e6f7f9] text-[#0E7482] ${
          compact ? 'h-10 w-10' : 'h-12 w-12'
        }`}
      >
        <Icon className={compact ? 'h-5 w-5' : 'h-6 w-6'} strokeWidth={1.75} aria-hidden="true" />
      </span>
      <p className={`font-semibold text-[#16181C] ${compact ? 'text-sm' : ''}`}>{title}</p>
      {description && <p className="max-w-sm text-sm text-[#4a5058]">{description}</p>}
      {action && <div className="mt-1">{action}</div>}
    </div>
  );
}

/** Barra de progresso fina (ciano pontual). */
export function ProgressBar({ value, max, label }: { value: number; max: number; label: string }) {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={value}
      className="h-2 w-full overflow-hidden rounded-full bg-[#e6ebe9]"
    >
      <div
        className="h-full rounded-full bg-[#35C8D8] transition-[width] duration-300 ease-out"
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

/** Skeleton de carregamento. */
export function Skeleton({ className = '' }: { className?: string }) {
  return <div aria-hidden="true" className={`foc-skeleton ${className}`} />;
}

/** Tela de carregamento com esqueleto do layout (no lugar de texto solto). */
export function PageSkeleton({ label = 'Carregando FOC Forma...' }: { label?: string }) {
  return (
    <div role="status" aria-live="polite" className="min-h-dvh bg-[#f7f8f7] px-4 py-8 md:px-8">
      <span className="sr-only">{label}</span>
      <div className="mx-auto max-w-3xl space-y-4">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-4 w-64" />
        <div className="grid grid-cols-3 gap-3 pt-2">
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
        </div>
        <Skeleton className="h-40" />
        <Skeleton className="h-28" />
      </div>
    </div>
  );
}
