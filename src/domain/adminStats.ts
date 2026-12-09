import type {
  Student,
  StudentPayment,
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

export interface AdminSupportUserRow {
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
  const payingPersonals = subscriptions.filter((s) => s.status === 'ativo').length;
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

  const saasMrrCents = subscriptions
    .filter((s) => s.status === 'ativo')
    .reduce((acc, s) => acc + s.monthlyAmountCents, 0);
  const saasOverdueCount = subscriptions.filter((s) => s.status === 'inadimplente').length;

  const delinquencyRatePercent =
    payments.length > 0 ? Math.round((overduePaymentsCount / payments.length) * 100) : 0;

  // Série mensal de receita (6 meses)
  const monthlyRevenue: AdminMonthlyRevenuePoint[] = months.map(({ month, label }) => {
    const studentCents = paidPayments
      .filter((p) => p.referenceMonth === month)
      .reduce((acc, p) => acc + p.amountCents, 0);
    // Para assinaturas B2B ativas criadas até aquele mês (preparado para paywall futuro)
    const saasCents = subscriptions
      .filter((s) => s.status === 'ativo' && (s.createdAt || '').slice(0, 7) <= month)
      .reduce((acc, s) => acc + s.monthlyAmountCents, 0);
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
    saasOverdueCount,
    overduePaymentsCount,
    overduePaymentsCents,
    delinquencyRatePercent,
    monthlyRevenue,
    monthlyUsers,
    supportUsers,
  };
}
