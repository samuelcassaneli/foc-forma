import type { ActivityEventType } from '../../types/domain';

export function formatDateTimePtBr(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function activityTone(
  type: ActivityEventType | string
): 'brand' | 'success' | 'warning' | 'danger' | 'neutral' {
  if (type === 'erro') return 'danger';
  if (type === 'pagamento') return 'success';
  if (type === 'convite' || type === 'solicitacao') return 'warning';
  if (type === 'cadastro' || type === 'onboarding') return 'brand';
  return 'neutral';
}

/** Concordância de número: plural(1, 'ativo', 'ativos') -> 'ativo'. */
export function plural(n: number, singular: string, pluralForm: string): string {
  return n === 1 ? singular : pluralForm;
}

/** "1 ativo" / "2 ativos". */
export function countLabel(n: number, singular: string, pluralForm: string): string {
  return `${n} ${plural(n, singular, pluralForm)}`;
}

/** Decimal em pt-BR com 1 casa (0,5). */
export function formatDecimalPtBr(n: number): string {
  return n.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}
