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
