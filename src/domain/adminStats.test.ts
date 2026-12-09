import { describe, expect, it } from 'vitest';
import { computeAdminSnapshot } from './adminStats';
import type { Student, StudentPayment, TrainerSubscription, UserProfile } from '../types/domain';

describe('computeAdminSnapshot (Painel do Dono /admin)', () => {
  const now = new Date('2026-12-09T15:00:00Z');

  const profiles: UserProfile[] = [
    {
      id: 'adm-1',
      role: 'admin',
      fullName: 'Samuel Dono',
      email: 'dono@focsmart.com.br',
      createdAt: '2026-10-01T10:00:00Z',
    },
    {
      id: 'tr-1',
      role: 'personal',
      fullName: 'Personal A',
      email: 'pa@foc.com',
      cref: '001-G/SP',
      trainerOnboardingCompleted: true,
      createdAt: '2026-11-10T10:00:00Z',
    },
    {
      id: 'tr-2',
      role: 'personal',
      fullName: 'Personal B',
      email: 'pb@foc.com',
      createdAt: '2026-12-02T10:00:00Z',
    },
    {
      id: 'u-st-1',
      role: 'aluno',
      fullName: 'Aluno Ativo',
      email: 'a1@foc.com',
      createdAt: '2026-12-03T10:00:00Z',
    },
  ];

  const students: Student[] = [
    {
      id: 'st-1',
      trainerId: 'tr-1',
      userId: 'u-st-1',
      fullName: 'Aluno Ativo',
      email: 'a1@foc.com',
      phone: '11999990001',
      birthDate: '1995-01-01',
      sex: 'M',
      status: 'ativo',
      planName: 'Presencial',
      frequencyPerWeek: 3,
      goal: 'Hipertrofia',
      nextAssessmentDue: '2027-01-01',
      inviteStatus: 'ativo',
      onboardingCompleted: true,
      lgpdHealthConsent: true,
      lgpdPhotoConsent: false,
      createdAt: '2026-12-03T10:00:00Z',
    },
    {
      id: 'st-2',
      trainerId: 'tr-1',
      fullName: 'Aluno Convidado',
      email: 'a2@foc.com',
      phone: '11999990002',
      birthDate: '1996-01-01',
      sex: 'F',
      status: 'ativo',
      planName: 'Online',
      frequencyPerWeek: 4,
      goal: 'Emagrecimento',
      nextAssessmentDue: '2027-01-01',
      inviteStatus: 'pendente',
      lgpdHealthConsent: false,
      lgpdPhotoConsent: false,
      createdAt: '2026-12-05T10:00:00Z',
    },
    {
      id: 'st-3',
      trainerId: 'tr-2',
      fullName: 'Aluno Pausado Convidado',
      email: 'a3@foc.com',
      phone: '11999990003',
      birthDate: '1994-01-01',
      sex: 'M',
      status: 'pausado',
      planName: 'Online',
      frequencyPerWeek: 2,
      goal: 'Saúde',
      nextAssessmentDue: '2027-01-01',
      inviteStatus: 'pendente',
      lgpdHealthConsent: false,
      lgpdPhotoConsent: false,
      createdAt: '2026-11-20T10:00:00Z',
    },
  ];

  const payments: StudentPayment[] = [
    {
      id: 'pay-1',
      trainerId: 'tr-1',
      studentId: 'st-1',
      referenceMonth: '2026-12',
      description: 'Mensalidade Dez',
      amountCents: 30000,
      dueDate: '2026-12-05',
      status: 'pago',
      paidAt: '2026-12-04T12:00:00Z',
      createdAt: '2026-12-01T10:00:00Z',
    },
    {
      id: 'pay-2',
      trainerId: 'tr-1',
      studentId: 'st-2',
      referenceMonth: '2026-12',
      description: 'Mensalidade Dez',
      amountCents: 20000,
      dueDate: '2026-12-02',
      status: 'atrasado',
      createdAt: '2026-12-01T10:00:00Z',
    },
  ];

  const subscriptions: TrainerSubscription[] = [
    {
      id: 'sub-1',
      trainerId: 'tr-1',
      planCode: 'personal_ilimitado',
      status: 'ativo',
      monthlyAmountCents: 3990,
      createdAt: '2026-11-15T10:00:00Z',
    },
  ];

  it('calcula KPIs globais, média alunos/personal, MRR, inadimplência e série de 6 meses', () => {
    const snap = computeAdminSnapshot({ profiles, students, payments, subscriptions, now });

    expect(snap.totalPersonals).toBe(2);
    expect(snap.activePersonals).toBe(1);
    expect(snap.payingPersonals).toBe(1);
    expect(snap.totalStudents).toBe(3);
    expect(snap.activeStudents).toBe(1);
    expect(snap.pendingInvites).toBe(2);
    expect(snap.avgStudentsPerPersonal).toBe(1.5);
    expect(snap.newPersonalsThisMonth).toBe(1);
    expect(snap.newStudentsThisMonth).toBe(2);
    expect(snap.newUsersThisMonth).toBe(3);

    expect(snap.totalReceivedCents).toBe(30000);
    expect(snap.monthReceivedCents).toBe(30000);
    expect(snap.saasMrrCents).toBe(3990);
    expect(snap.overduePaymentsCount).toBe(1);
    expect(snap.overduePaymentsCents).toBe(20000);
    expect(snap.delinquencyRatePercent).toBe(50);

    expect(snap.monthlyRevenue).toHaveLength(6);
    expect(snap.monthlyUsers).toHaveLength(6);
    const dec = snap.monthlyRevenue[5];
    expect(dec.month).toBe('2026-12');
    expect(dec.studentPaymentsReais).toBe(300);
    expect(dec.saasSubscriptionsReais).toBe(39.9);
  });

  it('gera lista de suporte unificada com vínculo de personal e status de convite pendente', () => {
    const snap = computeAdminSnapshot({ profiles, students, payments, subscriptions, now });
    expect(snap.supportUsers).toHaveLength(6); // 4 profiles + 2 convites pendentes sem userId

    const pendingRow = snap.supportUsers.find((u) => u.email === 'a2@foc.com');
    expect(pendingRow?.statusLabel).toBe('Convite pendente');
    expect(pendingRow?.linkedTrainerName).toBe('Personal A');

    const activeRow = snap.supportUsers.find((u) => u.email === 'a1@foc.com');
    expect(activeRow?.statusLabel).toBe('Ativo');
    expect(activeRow?.linkedTrainerName).toBe('Personal A');
  });
});
