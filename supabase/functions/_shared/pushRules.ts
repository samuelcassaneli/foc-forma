// Regras PURAS de Web Push (sem Deno, sem rede): testáveis em vitest e usadas pelas Edge Functions.

export type PushCategory =
  | 'treino_finalizado'
  | 'lembrete_treino'
  | 'pagamento'
  | 'convite'
  | 'consultoria';

export const PUSH_CATEGORIES: PushCategory[] = [
  'treino_finalizado',
  'lembrete_treino',
  'pagamento',
  'convite',
  'consultoria',
];

/** Data (YYYY-MM-DD) no fuso de São Paulo. */
export function brtDateKey(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

/** Aceita só caminhos internos do app (/app...). Qualquer outra coisa vira '/app'. */
export function sanitizeAppUrl(raw: unknown, fallback = '/app'): string {
  if (typeof raw !== 'string') return fallback;
  const value = raw.trim();
  if (!value.startsWith('/') || value.startsWith('//') || value.includes('\\')) return fallback;
  if (value !== '/app' && !value.startsWith('/app/') && !value.startsWith('/app?')) return fallback;
  return value;
}

/** Diferença em dias inteiros (YYYY-MM-DD a - b). */
export function dayDiff(a: string, b: string): number {
  const ms = Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`);
  return Math.round(ms / 86_400_000);
}

export interface ReminderStudent {
  studentId: string;
  userId: string | null;
  status: string;
}

/**
 * Alunos que devem receber o lembrete do treino do dia:
 * ativos, com login, com plano ativo e SEM check-in hoje.
 */
export function selectStudentsForWorkoutReminder(
  students: ReminderStudent[],
  studentIdsWithActivePlan: Set<string>,
  studentIdsWithCheckinToday: Set<string>
): ReminderStudent[] {
  return students.filter(
    (s) =>
      Boolean(s.userId) &&
      s.status === 'ativo' &&
      studentIdsWithActivePlan.has(s.studentId) &&
      !studentIdsWithCheckinToday.has(s.studentId)
  );
}

export type StudentPaymentKind = 'vencendo' | 'vencida';

/** Dias de atraso em que vale lembrar de cobrança vencida (evita spam diário). */
const OVERDUE_REMINDER_DAYS = new Set([1, 3, 7, 14]);

/**
 * Classifica uma mensalidade do aluno para push.
 * - pendente vencendo em até 2 dias (inclui hoje) => 'vencendo'
 * - pendente/atrasado vencida => 'vencida' só em dias específicos de atraso.
 */
export function classifyStudentPayment(
  status: string,
  dueDate: string,
  today: string
): StudentPaymentKind | null {
  if (status === 'pago' || status === 'aguardando_confirmacao') return null;
  const diff = dayDiff(dueDate, today); // >0 futuro
  if (diff < 0) return OVERDUE_REMINDER_DAYS.has(-diff) ? 'vencida' : null;
  if (status === 'pendente' && diff <= 2) return 'vencendo';
  return null;
}

export function studentPaymentMessage(
  kind: StudentPaymentKind,
  dueDate: string
): { title: string; body: string } {
  const [y, m, d] = dueDate.split('-');
  const label = `${d}/${m}/${y}`;
  return kind === 'vencendo'
    ? { title: 'Mensalidade vencendo', body: `Sua mensalidade vence em ${label}.` }
    : { title: 'Mensalidade em atraso', body: `Sua mensalidade de ${label} está em aberto.` };
}

/** Status de assinatura do personal que merecem push de pagamento. */
export function isSubscriptionDunning(status: string): boolean {
  return status === 'em_carencia' || status === 'inadimplente';
}

export function trainerSubscriptionMessage(status: string): { title: string; body: string } {
  return status === 'em_carencia'
    ? {
        title: 'Pagamento da assinatura pendente',
        body: 'Não conseguimos cobrar seu cartão. Atualize para manter o acesso.',
      }
    : {
        title: 'Acesso pausado por falta de pagamento',
        body: 'Regularize sua assinatura para voltar a usar o painel.',
      };
}

export function pendingRequestsMessage(count: number): { title: string; body: string } {
  return {
    title: count === 1 ? 'Nova solicitação de aluno' : `${count} solicitações de alunos`,
    body: 'Veja quem quer treinar com você e envie o convite.',
  };
}
