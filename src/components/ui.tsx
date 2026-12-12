import { AnimatedNumber } from './Motion';
import type {
  CSSProperties,
  ButtonHTMLAttributes,
  ComponentType,
  InputHTMLAttributes,
  ReactNode,
  Ref,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from 'react';

/*
 * FOC Forma — componentes do sistema visual (redesign claro premium).
 * Usam SOMENTE os tokens de src/index.css (@theme). Estados desenhados em todos:
 * hover, active (press), focus-visible (anel ciano), disabled, loading, vazio e erro.
 * Tela nova = estes componentes; nada de cor/raio/sombra solta.
 */

export type IconType = ComponentType<{
  className?: string;
  strokeWidth?: number;
  'aria-hidden'?: boolean | 'true';
}>;

/** Ícones Lucide: mesmo traço em todo o app. */
export const ICON_STROKE = 1.85;

const FOCUS_RING =
  'focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)] focus-visible:ring-1 focus-visible:ring-brand-ink';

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
          FOC <span className="text-brand-ink">Forma</span>
        </span>
      )}
    </div>
  );
}

type ButtonVariant = 'primary' | 'secondary' | 'dark' | 'ghost' | 'danger' | 'success';
type ButtonSize = 'sm' | 'md' | 'lg';

function Spinner({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg className={`animate-spin ${className}`} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.25" strokeWidth="3" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  dark: 'bg-ink text-canvas hover:bg-ink-hover active:bg-ink-active',
  primary: 'bg-brand-ink text-white shadow-[0_1px_2px_rgba(14,116,130,0.25)] hover:bg-brand-ink-hover',
  secondary: 'bg-surface text-ink border border-border-strong hover:bg-surface-subtle',
  ghost: 'bg-transparent text-ink-secondary hover:bg-surface-subtle hover:text-ink',
  danger: 'bg-danger text-white hover:bg-danger-hover',
  success: 'bg-success text-white hover:bg-success-hover',
};
const BUTTON_SIZES: Record<ButtonSize, string> = {
  sm: 'min-h-11 px-3 text-sm',
  md: 'min-h-11 px-4 py-2.5 text-sm',
  lg: 'min-h-14 px-5 text-base',
};

/** Classes do botão do sistema — também para <Link>/<a> que precisam parecer botão. */
export function buttonClass(variant: ButtonVariant = 'dark', size: ButtonSize = 'md', extra = ''): string {
  return `inline-flex items-center justify-center gap-2 rounded-control font-semibold transition-[background-color,transform,box-shadow] duration-[var(--motion-enter)] ease-[var(--ease-out-soft)] disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100 ${FOCUS_RING} ${BUTTON_VARIANTS[variant]} ${BUTTON_SIZES[size]} ${extra}`.trim();
}

export function Button({
  variant = 'dark',
  size = 'md',
  loading = false,
  className = '',
  children,
  disabled,
  ref,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Mostra spinner e bloqueia clique duplo. */
  loading?: boolean;
  /** React 19: ref como prop (foco inicial em diálogos). */
  ref?: Ref<HTMLButtonElement>;
}) {
  return (
    <button
      {...props}
      ref={ref}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={buttonClass(variant, size, className)}
    >
      {loading && <Spinner />}
      {children}
    </button>
  );
}

/** Botão só de ícone (sempre com rótulo acessível). Alvo de 44px. */
export function IconButton({
  label,
  icon: Icon,
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string; icon: IconType }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      {...props}
      className={`inline-flex h-11 w-11 items-center justify-center rounded-control text-ink-secondary transition-colors hover:bg-surface-subtle hover:text-ink disabled:opacity-50 ${FOCUS_RING} ${className}`}
    >
      <Icon className="h-5 w-5" strokeWidth={ICON_STROKE} aria-hidden="true" />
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
    neutral: 'bg-surface-subtle text-ink-secondary border-line',
    brand: 'bg-brand-soft text-brand-ink border-brand-line',
    success: 'bg-success-soft text-success border-success-line',
    warning: 'bg-warning-soft text-warning border-warning-line',
    danger: 'bg-danger-soft text-danger border-danger-line',
  };
  return (
    <span
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-semibold ${styles[tone]}`}
    >
      {children}
    </span>
  );
}

/** Chip de filtro/escolha: aria-pressed indica o estado ativo. */
export function Chip({
  active = false,
  children,
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { active?: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      {...props}
      className={`inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-full border px-4 text-sm font-medium transition-colors ${FOCUS_RING} ${
        active
          ? 'border-ink bg-ink text-canvas'
          : 'border-border bg-surface text-ink-secondary hover:border-border-strong hover:text-ink'
      } disabled:opacity-50 ${className}`}
    >
      {children}
    </button>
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
      <label htmlFor={htmlFor} className="block text-sm font-medium text-ink">
        {label}
      </label>
      {children}
      {error ? (
        <p className="text-xs font-medium text-danger" role="alert">
          {error}
        </p>
      ) : helper ? (
        <p className="text-xs text-ink-secondary">{helper}</p>
      ) : null}
    </div>
  );
}

const CONTROL =
  'min-h-11 w-full rounded-control border border-border-strong bg-surface px-3.5 py-2 text-sm text-ink placeholder:text-ink-faint transition-[border-color,box-shadow] hover:border-ink-faint focus:border-brand-ink focus:shadow-[var(--shadow-focus)] focus:outline-none disabled:cursor-not-allowed disabled:bg-surface-subtle disabled:text-ink-muted aria-[invalid=true]:border-danger';

export function TextInput(props: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={`${CONTROL} ${props.className ?? ''}`} />;
}

export function SelectInput(props: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} className={`${CONTROL} ${props.className ?? ''}`} />;
}

export function TextArea(props: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...props} className={`${CONTROL} min-h-24 py-2.5 ${props.className ?? ''}`} />;
}

/** Abas com indicador ciano; role=tablist/tab. */
export function Tabs<T extends string>({
  tabs,
  value,
  onChange,
  label,
}: {
  tabs: Array<{ key: T; label: ReactNode; badge?: number }>;
  value: T;
  onChange: (key: T) => void;
  label: string;
}) {
  return (
    <div role="tablist" aria-label={label} className="scrollbar-none flex gap-1 overflow-x-auto border-b border-line">
      {tabs.map((t) => {
        const active = t.key === value;
        return (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(t.key)}
            className={`relative min-h-11 whitespace-nowrap px-4 text-sm font-semibold transition-colors ${FOCUS_RING} ${
              active ? 'text-ink' : 'text-ink-muted hover:text-ink'
            }`}
          >
            {t.label}
            {t.badge !== undefined && <span className="ml-2 rounded-full bg-surface-subtle px-2 py-0.5 text-xs tabular-nums">{t.badge}</span>}
            <span
              aria-hidden="true"
              className={`absolute inset-x-3 -bottom-px h-0.5 rounded-full transition-colors ${
                active ? 'bg-brand' : 'bg-transparent'
              }`}
            />
          </button>
        );
      })}
    </div>
  );
}

/** Avatar com foto ou iniciais. */
export function Avatar({
  name,
  src,
  size = 'md',
}: {
  name: string;
  src?: string | null;
  size?: 'sm' | 'md' | 'lg';
}) {
  const initials =
    name
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('') || '?';
  const dims = { sm: 'h-8 w-8 text-xs', md: 'h-10 w-10 text-sm', lg: 'h-16 w-16 text-lg' }[size];
  return src ? (
    <img src={src} alt="" className={`${dims} shrink-0 rounded-full object-cover`} />
  ) : (
    <span
      aria-hidden="true"
      className={`${dims} inline-flex shrink-0 items-center justify-center rounded-full bg-surface-sunken font-semibold text-ink-secondary`}
    >
      {initials}
    </span>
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

/** Cartão padrão: borda fina + sombra suave, raio do sistema. `interactive` = hover/press. */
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
      className={`rounded-card border border-line bg-surface shadow-card ${
        interactive
          ? 'transition-[box-shadow,transform] duration-[var(--motion-enter)] hover:shadow-card-hover active:scale-[0.995]'
          : ''
      } ${className}`}
    >
      {children}
    </Tag>
  );
}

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
      <h2 className="flex items-center gap-2.5 text-base font-bold text-ink">
        {Icon && (
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-[0.625rem] bg-brand-soft text-brand-ink">
            <Icon className="h-4 w-4" strokeWidth={ICON_STROKE} aria-hidden="true" />
          </span>
        )}
        {title}
      </h2>
      {action}
    </div>
  );
}

/** Número em destaque. */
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
    neutral: 'text-ink',
    brand: 'text-brand-ink',
    warning: 'text-warning',
    success: 'text-success',
  }[tone];
  return (
    <Card className="p-4">
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-medium text-ink-secondary">{label}</p>
        {Icon && <Icon className="h-4 w-4 text-ink-faint" strokeWidth={ICON_STROKE} aria-hidden="true" />}
      </div>
      <p className={`mt-1 text-3xl font-extrabold tracking-tight tabular-nums leading-none ${toneClass}`}>
        {typeof value === "number" ? <AnimatedNumber value={value} /> : value}
      </p>
      {hint && <p className="mt-1.5 text-xs text-ink-muted">{hint}</p>}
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
        className={`inline-flex items-center justify-center rounded-2xl bg-brand-soft text-brand-ink ${
          compact ? 'h-10 w-10' : 'h-12 w-12'
        }`}
      >
        <Icon className={compact ? 'h-5 w-5' : 'h-6 w-6'} strokeWidth={ICON_STROKE} aria-hidden="true" />
      </span>
      <p className={`text-balance font-semibold text-ink ${compact ? 'text-sm' : ''}`}>{title}</p>
      {description && <p className="max-w-sm text-pretty text-sm text-ink-secondary">{description}</p>}
      {action && <div className="mt-1">{action}</div>}
    </div>
  );
}

/** Estado de erro: o que aconteceu + como resolver. */
export function ErrorState({
  title = 'Não foi possível carregar.',
  description,
  onRetry,
}: {
  title?: ReactNode;
  description?: ReactNode;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex flex-col items-start gap-2 rounded-card border border-danger-line bg-danger-soft p-4 text-sm text-danger"
    >
      <p className="font-semibold">{title}</p>
      {description && <p className="text-ink-secondary">{description}</p>}
      {onRetry && (
        <Button type="button" variant="secondary" size="sm" onClick={onRetry}>
          Tentar de novo
        </Button>
      )}
    </div>
  );
}

/** Barra de progresso fina (ciano; verde quando completa). */
export function ProgressBar({ value, max, label }: { value: number; max: number; label: string }) {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={value}
      className="h-2 w-full overflow-hidden rounded-full bg-surface-sunken"
    >
      <div
        className={`foc-fill h-full rounded-full transition-[width] duration-[var(--motion-progress)] ease-[var(--ease-out-soft)] ${
          pct >= 100 ? 'bg-success-fill' : 'bg-brand'
        }`}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

/** Anel de progresso (ex.: treinaram hoje / total). */
export function ProgressRing({
  value,
  max,
  label,
  size = 112,
  children,
}: {
  value: number;
  max: number;
  label: string;
  size?: number;
  children?: ReactNode;
}) {
  const stroke = 10;
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const pct = max > 0 ? Math.min(1, value / max) : 0;
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={value}
      className="relative inline-flex shrink-0 items-center justify-center"
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true" className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--color-surface-sunken)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={pct >= 1 ? 'var(--color-success-fill)' : 'var(--color-brand)'}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={circ * (1 - pct)}
          style={{ "--ring-circumference": circ } as CSSProperties}
          className="foc-ring transition-[stroke-dashoffset] duration-[var(--motion-progress)] ease-[var(--ease-out-soft)]"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">{children}</div>
    </div>
  );
}

/** Barras da semana (valores reais; hoje em ciano, demais em cinza). */
export function WeekBars({
  days,
  label,
}: {
  days: Array<{ label: string; value: number; isToday?: boolean }>;
  label: string;
}) {
  const max = Math.max(1, ...days.map((d) => d.value));
  return (
    <figure aria-label={label} className="w-full">
      <div className="flex h-24 items-end justify-between gap-1.5">
        {days.map((d, i) => (
          <div key={i} className="flex flex-1 flex-col items-center gap-1">
            <span className="text-[10px] font-semibold tabular-nums text-ink-muted">{d.value > 0 ? d.value : ''}</span>
            <div
              className={`foc-grow w-full max-w-7 rounded-md transition-[height] duration-[var(--motion-progress)] ${
                d.isToday ? 'bg-brand' : d.value > 0 ? 'bg-chart-muted' : 'bg-surface-sunken'
              }`}
              style={{ height: d.value > 0 ? `${Math.max(8, (d.value / max) * 72)}px` : '2px' }}
            />
          </div>
        ))}
      </div>
      <div className="mt-1.5 flex justify-between gap-1.5">
        {days.map((d, i) => (
          <span
            key={i}
            className={`flex-1 text-center text-[11px] ${d.isToday ? 'font-bold text-ink' : 'text-ink-muted'}`}
          >
            {d.label}
          </span>
        ))}
      </div>
      <figcaption className="sr-only">
        {days.map((d) => `${d.label}: ${d.value}`).join(', ')}
      </figcaption>
    </figure>
  );
}

/** Skeleton de carregamento. */
export function Skeleton({ className = '' }: { className?: string }) {
  return <div aria-hidden="true" className={`foc-skeleton ${className}`} />;
}

/** Tela de carregamento com esqueleto do layout (no lugar de texto solto). */
export function PageSkeleton({ label = 'Carregando FOC Forma...' }: { label?: string }) {
  return (
    <div role="status" aria-live="polite" className="min-h-dvh bg-canvas px-4 py-8 md:px-8">
      <span className="sr-only">{label}</span>
      <div className="mx-auto max-w-3xl space-y-4">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-4 w-64" />
        <Skeleton className="h-40" />
        <div className="grid grid-cols-2 gap-3">
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
        </div>
        <Skeleton className="h-28" />
      </div>
    </div>
  );
}
