import { isOwnerExempt } from '../lib/ownerBypass';
import type {
  Student,
  StudentPayment,
  TrainerInvoice,
  TrainerSubscription,
  UserProfile,
  UserRole,
} from '../types/domain';

export interface AdminMonthlyRevenuePoint {
  month: string; // YYYY-MM
  label: string; // Ex.: dez/26
  studentPaymentsReais: number;
  saasSubscriptionsReais: number;
  totalReais: number;
}

export interface AdminMonthlyUsersPoint {
  month: string; // YYYY-MM
  label: string;
  personals: number;
  students: number;
  total: number;
}

export type AdminBillingKey =
  | 'pagando'
  | 'teste'
  | 'cortesia'
  | 'carencia'
  | 'inadimplente'
  | 'cancelada'
  | 'aguardando'
  | 'sem_assinatura'
  | 'aluno_gratis';

export type AdminBillingTone = 'brand' | 'success' | 'warning' | 'danger' | 'neutral';

export interface AdminBillingInfo {
  key: AdminBillingKey;
  label: string;
  tone: AdminBillingTone;
  monthlyAmountCents?: number;
  /** ISO da data relevante (próxima cobrança, fim do teste ou fim da carência). */
  nextDateIso?: string;
  nextDateKind?: 'cobranca' | 'trial' | 'carencia';
  /** Ex.: "Próx. cobrança 10/01/2027" ou "Teste até 15/12/2026". */
  nextDateLabel?: string;
}

export const ADMIN_BILLING_FILTERS: Array<{ id: AdminBillingKey; label: string }> = [
  { id: 'pagando', label: 'Pagando' },
  { id: 'teste', label: 'Teste grátis' },
  { id: 'cortesia', label: 'Cortesia / isento' },
  { id: 'carencia', label: 'Em carência' },
  { id: 'inadimplente', label: 'Inadimplente' },
  { id: 'cancelada', label: 'Cancelada' },
  { id: 'aguardando', label: 'Aguardando pagamento' },
  { id: 'sem_assinatura', label: 'Sem assinatura' },
  { id: 'aluno_gratis', label: 'Aluno grátis' },
];

function formatDateShort(iso: string): string {
  const d = new Date(iso.length === 10 ? `${iso}T12:00:00` : iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('pt-BR');
}

/** Situação de pagamento de um usuário, derivada da assinatura (personal) ou grátis (aluno). */
export function deriveUserBilling(input: {
  role: UserRole;
  email?: string;
  subscription?: TrainerSubscription | null;
  now?: Date;
}): AdminBillingInfo {
  const now = input.now ?? new Date();
  const { role, subscription: sub } = input;

  if (role === 'aluno') {
    return { key: 'aluno_gratis', label: 'Aluno — grátis', tone: 'neutral' };
  }
  if (role === 'admin' || isOwnerExempt({ role, email: input.email || '' })) {
    return { key: 'cortesia', label: 'Cortesia / isento', tone: 'success' };
  }
  if (!sub || sub.status === 'sem_assinatura') {
    return { key: 'sem_assinatura', label: 'Sem assinatura', tone: 'warning' };
  }

  const monthlyAmountCents = sub.monthlyAmountCents;
  const billingIso = sub.nextBillingDate || sub.currentPeriodEnd || sub.trialEndsAt;
  const withDate = (
    info: Omit<AdminBillingInfo, 'monthlyAmountCents'>,
    iso: string | undefined,
    kind: 'cobranca' | 'trial' | 'carencia'
  ): AdminBillingInfo => {
    const out: AdminBillingInfo = { ...info, monthlyAmountCents };
    if (iso) {
      const f = formatDateShort(iso);
      if (f) {
        out.nextDateIso = iso;
        out.nextDateKind = kind;
        out.nextDateLabel =
          kind === 'trial'
            ? `Teste até ${f}`
            : kind === 'carencia'
              ? `Carência até ${f}`
              : `Próx. cobrança ${f}`;
      }
    }
    return out;
  };

  switch (sub.status) {
    case 'ativo': {
      const end = sub.currentPeriodEnd;
      // Mesma regra do backend: 'ativo' só libera com período pago vigente
      const valid = Boolean(end) && new Date(end as string).getTime() > now.getTime();
      return valid
        ? withDate({ key: 'pagando', label: 'Pagando', tone: 'success' }, billingIso, 'cobranca')
        : withDate(
            { key: 'aguardando', label: 'Aguardando pagamento', tone: 'warning' },
            end,
            'cobranca'
          );
    }
    case 'trial':
      return withDate(
        { key: 'teste', label: 'Teste grátis', tone: 'brand' },
        sub.trialEndsAt || sub.currentPeriodEnd,
        'trial'
      );
    case 'cortesia':
      return withDate(
        { key: 'cortesia', label: 'Cortesia / isento', tone: 'neutral' },
        sub.currentPeriodEnd,
        'cobranca'
      );
    case 'em_carencia':
      return withDate(
        { key: 'carencia', label: 'Em carência', tone: 'warning' },
        sub.gracePeriodEndsAt || sub.currentPeriodEnd,
        'carencia'
      );
    case 'inadimplente':
      return withDate(
        { key: 'inadimplente', label: 'Inadimplente', tone: 'danger' },
        billingIso,
        'cobranca'
      );
    case 'cancelado':
      return { key: 'cancelada', label: 'Cancelada', tone: 'neutral', monthlyAmountCents };
    default:
      return withDate(
        { key: 'aguardando', label: 'Aguardando pagamento', tone: 'warning' },
        billingIso,
        'cobranca'
      );
  }
}

/** Resumo curto (até 3 pares chave: valor) dos detalhes de um log. */
export function summarizeLogDetails(details: Record<string, unknown> | undefined, max = 3): string {
  const entries = Object.entries(details || {}).filter(
    ([, v]) => v !== null && v !== undefined && v !== ''
  );
  if (entries.length === 0) return '';
  const fmt = (v: unknown): string => {
    const t = typeof v === 'object' ? JSON.stringify(v) : String(v);
    return t.length > 60 ? `${t.slice(0, 57)}...` : t;
  };
  const parts = entries.slice(0, max).map(([k, v]) => `${k}: ${fmt(v)}`);
  const extra = entries.length - max;
  return extra > 0 ? `${parts.join(' · ')} · +${extra}` : parts.join(' · ');
}

export interface AdminSupportUserRow {
  billing: AdminBillingInfo;
  id: string;
  profileId?: string;
  studentId?: string;
  fullName: string;
  email: string;
  role: UserRole;
  linkedTrainerId?: string;
  linkedTrainerName?: string;
  studentsCount?: number;
  statusLabel: 'Ativo' | 'Pausado' | 'Convite pendente' | 'Admin';
  isPendingInvite: boolean;
  phone?: string;
  cref?: string;
  city?: string;
  lgpdHealthConsent?: boolean;
  onboardingCompleted?: boolean;
  createdAt: string;
}

export interface AdminSnapshot {
  totalUsers: number;
  totalPersonals: number;
  activePersonals: number;
  payingPersonals: number;
  totalStudents: number;
  activeStudents: number;
  pausedStudents: number;
  pendingInvites: number;
  avgStudentsPerPersonal: number;
  newUsersThisMonth: number;
  newPersonalsThisMonth: number;
  newStudentsThisMonth: number;
  // Financeiro
  totalReceivedCents: number;
  monthReceivedCents: number;
  saasMrrCents: number;
  /** Soma das faturas aprovadas das assinaturas dos personais. */
  saasReceivedCents: number;
  saasOverdueCount: number;
  overduePaymentsCount: number;
  overduePaymentsCents: number;
  delinquencyRatePercent: number;
  monthlyRevenue: AdminMonthlyRevenuePoint[];
  monthlyUsers: AdminMonthlyUsersPoint[];
  supportUsers: AdminSupportUserRow[];
}

const MONTH_ABBR = [
  'jan',
  'fev',
  'mar',
  'abr',
  'mai',
  'jun',
  'jul',
  'ago',
  'set',
  'out',
  'nov',
  'dez',
];

function getLastMonths(count: number, now: Date): Array<{ month: string; label: string }> {
  const result: Array<{ month: string; label: string }> = [];
  for (let i = count - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const yy = String(yyyy).slice(-2);
    result.push({
      month: `${yyyy}-${mm}`,
      label: `${MONTH_ABBR[d.getMonth()]}/${yy}`,
    });
  }
  return result;
}

export function computeAdminSnapshot(input: {
  profiles: UserProfile[];
  students: Student[];
  payments: StudentPayment[];
  subscriptions: TrainerSubscription[];
  /** Faturas das assinaturas dos personais (receita B2B realmente recebida). */
  invoices?: TrainerInvoice[];
  now?: Date;
}): AdminSnapshot {
  const now = input.now ?? new Date();
  const currentMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const months = getLastMonths(6, now);

  const profiles = input.profiles;
  const students = input.students;
  const payments = input.payments;
  const subscriptions = input.subscriptions;

  const personalProfiles = profiles.filter((p) => p.role === 'personal');
  const personalById = new Map(personalProfiles.map((p) => [p.id, p]));
  const subByTrainer = new Map<string, TrainerSubscription>();
  for (const sub of subscriptions) {
    const prev = subByTrainer.get(sub.trainerId);
    if (!prev || (sub.createdAt || '') >= (prev.createdAt || '')) subByTrainer.set(sub.trainerId, sub);
  }
  const studentsByTrainer = new Map<string, Student[]>();
  const studentByUserId = new Map<string, Student>();

  for (const st of students) {
    const arr = studentsByTrainer.get(st.trainerId) ?? [];
    arr.push(st);
    studentsByTrainer.set(st.trainerId, arr);
    if (st.userId) {
      studentByUserId.set(st.userId, st);
    }
  }

  const totalPersonals = personalProfiles.length;
  // Pagante = assinatura ativa, com período pago vigente e valor > 0 (uma por personal)
  const payingSubs = [...subByTrainer.values()].filter(
    (s) =>
      s.status === 'ativo' &&
      s.monthlyAmountCents > 0 &&
      Boolean(s.currentPeriodEnd) &&
      new Date(s.currentPeriodEnd as string).getTime() > now.getTime()
  );
  const payingPersonals = payingSubs.length;
  const approvedInvoices = (input.invoices ?? []).filter((inv) => inv.status === 'aprovado');
  const activePersonals = personalProfiles.filter((p) => {
    const stList = studentsByTrainer.get(p.id) ?? [];
    const hasActiveStudent = stList.some((s) => s.status === 'ativo');
    const hasActiveSub = subscriptions.some((sub) => sub.trainerId === p.id && sub.status === 'ativo');
    return hasActiveStudent || hasActiveSub || Boolean(p.trainerOnboardingCompleted);
  }).length;

  const pendingInvites = students.filter(
    (s) => s.inviteStatus === 'pendente' || !s.userId
  ).length;
  const activeStudents = students.filter(
    (s) => s.status === 'ativo' && s.inviteStatus !== 'pendente' && Boolean(s.userId)
  ).length;
  const pausedStudents = students.filter((s) => s.status === 'pausado').length;
  const totalStudents = students.length;

  const avgStudentsPerPersonal =
    totalPersonals > 0 ? Number((totalStudents / totalPersonals).toFixed(1)) : 0;

  const newPersonalsThisMonth = personalProfiles.filter((p) =>
    (p.createdAt || '').startsWith(currentMonth)
  ).length;
  const newStudentsThisMonth = students.filter((s) =>
    (s.createdAt || '').startsWith(currentMonth)
  ).length;
  const newUsersThisMonth = newPersonalsThisMonth + newStudentsThisMonth;

  // Financeiro — student_payments + preparação para trainer_subscriptions (B2B)
  const paidPayments = payments.filter((p) => p.status === 'pago');
  const overduePayments = payments.filter((p) => p.status === 'atrasado');
  const totalReceivedCents = paidPayments.reduce((acc, p) => acc + p.amountCents, 0);
  const monthReceivedCents = paidPayments
    .filter((p) => p.referenceMonth === currentMonth)
    .reduce((acc, p) => acc + p.amountCents, 0);
  const overduePaymentsCents = overduePayments.reduce((acc, p) => acc + p.amountCents, 0);
  const overduePaymentsCount = overduePayments.length;

  // MRR só dos pagantes (sem cortesia, teste, período vencido ou cancelada)
  const saasMrrCents = payingSubs.reduce((acc, s) => acc + s.monthlyAmountCents, 0);
  // Receita B2B acumulada = faturas aprovadas (não o MRR)
  const saasReceivedCents = approvedInvoices.reduce((acc, inv) => acc + inv.amountCents, 0);
  const saasOverdueCount = subscriptions.filter((s) => s.status === 'inadimplente').length;

  const delinquencyRatePercent =
    payments.length > 0 ? Math.round((overduePaymentsCount / payments.length) * 100) : 0;

  // Série mensal de receita (6 meses)
  const monthlyRevenue: AdminMonthlyRevenuePoint[] = months.map(({ month, label }) => {
    const studentCents = paidPayments
      .filter((p) => p.referenceMonth === month)
      .reduce((acc, p) => acc + p.amountCents, 0);
    // Assinaturas B2B: faturas aprovadas pagas naquele mês
    const saasCents = approvedInvoices
      .filter((inv) => (inv.paidAt || inv.createdAt || '').slice(0, 7) === month)
      .reduce((acc, inv) => acc + inv.amountCents, 0);
    const studentPaymentsReais = Number((studentCents / 100).toFixed(2));
    const saasSubscriptionsReais = Number((saasCents / 100).toFixed(2));
    return {
      month,
      label,
      studentPaymentsReais,
      saasSubscriptionsReais,
      totalReais: Number(((studentCents + saasCents) / 100).toFixed(2)),
    };
  });

  // Série mensal de novos usuários (6 meses)
  const monthlyUsers: AdminMonthlyUsersPoint[] = months.map(({ month, label }) => {
    const pCount = personalProfiles.filter((p) => (p.createdAt || '').startsWith(month)).length;
    const sCount = students.filter((s) => (s.createdAt || '').startsWith(month)).length;
    return {
      month,
      label,
      personals: pCount,
      students: sCount,
      total: pCount + sCount,
    };
  });

  // Lista unificada para suporte (profiles + convites pendentes que ainda não têm profile)
  const supportUsers: AdminSupportUserRow[] = [];

  for (const prof of profiles) {
    if (prof.role === 'personal') {
      const stList = studentsByTrainer.get(prof.id) ?? [];
      supportUsers.push({
        id: `prof-${prof.id}`,
        profileId: prof.id,
        fullName: prof.fullName,
        email: prof.email,
        role: 'personal',
        billing: deriveUserBilling({
          role: 'personal',
          email: prof.email,
          subscription: subByTrainer.get(prof.id),
          now,
        }),
        studentsCount: stList.length,
        statusLabel: 'Ativo',
        isPendingInvite: false,
        phone: prof.phone,
        cref: prof.cref,
        city: prof.city,
        onboardingCompleted: prof.trainerOnboardingCompleted,
        createdAt: prof.createdAt || '',
      });
    } else if (prof.role === 'admin') {
      supportUsers.push({
        id: `prof-${prof.id}`,
        profileId: prof.id,
        fullName: prof.fullName,
        email: prof.email,
        role: 'admin',
        billing: deriveUserBilling({ role: 'admin', email: prof.email, now }),
        statusLabel: 'Admin',
        isPendingInvite: false,
        phone: prof.phone,
        createdAt: prof.createdAt || '',
      });
    } else {
      const linkedSt = studentByUserId.get(prof.id);
      const trainer = linkedSt ? personalById.get(linkedSt.trainerId) : undefined;
      supportUsers.push({
        id: `prof-${prof.id}`,
        profileId: prof.id,
        studentId: linkedSt?.id,
        fullName: prof.fullName,
        email: prof.email,
        role: 'aluno',
        billing: deriveUserBilling({ role: 'aluno', now }),
        linkedTrainerId: linkedSt?.trainerId,
        linkedTrainerName: trainer?.fullName,
        statusLabel: linkedSt ? (linkedSt.status === 'ativo' ? 'Ativo' : 'Pausado') : 'Pausado',
        isPendingInvite: false,
        phone: linkedSt?.phone || prof.phone,
        lgpdHealthConsent: linkedSt?.lgpdHealthConsent,
        onboardingCompleted: linkedSt?.onboardingCompleted,
        createdAt: prof.createdAt || linkedSt?.createdAt || '',
      });
    }
  }

  for (const st of students) {
    if (!st.userId) {
      const trainer = personalById.get(st.trainerId);
      supportUsers.push({
        id: `inv-${st.id}`,
        studentId: st.id,
        fullName: st.fullName,
        email: st.email,
        role: 'aluno',
        billing: deriveUserBilling({ role: 'aluno', now }),
        linkedTrainerId: st.trainerId,
        linkedTrainerName: trainer?.fullName,
        statusLabel: 'Convite pendente',
        isPendingInvite: true,
        phone: st.phone,
        lgpdHealthConsent: st.lgpdHealthConsent,
        onboardingCompleted: st.onboardingCompleted,
        createdAt: st.invitedAt || st.createdAt,
      });
    }
  }

  supportUsers.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));

  return {
    totalUsers: profiles.length + pendingInvites,
    totalPersonals,
    activePersonals,
    payingPersonals,
    totalStudents,
    activeStudents,
    pausedStudents,
    pendingInvites,
    avgStudentsPerPersonal,
    newUsersThisMonth,
    newPersonalsThisMonth,
    newStudentsThisMonth,
    totalReceivedCents,
    monthReceivedCents,
    saasMrrCents,
    saasReceivedCents,
    saasOverdueCount,
    overduePaymentsCount,
    overduePaymentsCents,
    delinquencyRatePercent,
    monthlyRevenue,
    monthlyUsers,
    supportUsers,
  };
}
