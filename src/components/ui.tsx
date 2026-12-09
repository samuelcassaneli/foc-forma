import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from 'react';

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
    primary: 'bg-[#0E7482] text-white hover:bg-[#0b616d] active:bg-[#094f59]',
    secondary:
      'bg-white text-[#16181C] border border-[#c3cbc6] hover:bg-[#eef1f0] active:bg-[#e4e8e6]',
    ghost: 'bg-transparent text-[#4a5058] hover:bg-[#eef1f0] hover:text-[#16181C]',
    danger: 'bg-[#B92B27] text-white hover:bg-[#99221f]',
  };

  return (
    <button
      className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-medium transition-colors duration-150 disabled:opacity-50 ${variants[variant]} ${className}`}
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
      className={`min-h-11 w-full rounded-lg border border-[#c3cbc6] bg-white px-3.5 py-2 text-sm text-[#16181C] placeholder:text-[#646c75] transition-colors focus:border-[#0E7482] focus:outline-none disabled:bg-[#eef1f0] ${props.className ?? ''}`}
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
