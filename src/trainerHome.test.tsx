import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ToastProvider } from './components/ToastProvider';
import { AppRoutes } from './App';
import { dataService } from './services/dataService';
import { addDaysToIsoDate, todayIsoLocal } from './lib/dates';
import type { Student, StudentPayment, UserProfile, WorkoutCheckin } from './types/domain';

const TRAINER: UserProfile = {
  id: 'tr-1',
  role: 'personal',
  fullName: 'Marcos Morais',
  email: 'marcos@x.com',
  trainerOnboardingCompleted: true,
  cpfRegistered: true,
};
const base = {
  trainerId: 'tr-1',
  phone: '',
  birthDate: '1993-05-01',
  sex: 'M' as const,
  status: 'ativo' as const,
  planName: 'x',
  frequencyPerWeek: 3,
  goal: 'x',
  nextAssessmentDue: '2027-01-01',
  inviteStatus: 'ativo' as const,
  lgpdHealthConsent: true,
  lgpdPhotoConsent: false,
  onboardingCompleted: true,
  createdAt: '2026-12-01',
};
const ANA: Student = {
  ...base,
  id: 's1',
  userId: 'u1',
  fullName: 'Ana Treinou',
  email: 'a@x.com',
};
const BRUNO: Student = {
  ...base,
  id: 's2',
  userId: 'u2',
  fullName: 'Bruno Faltou',
  email: 'b@x.com',
};

beforeEach(() => {
  vi.restoreAllMocks();
  window.localStorage.clear();
  const today = todayIsoLocal();
  vi.spyOn(dataService, 'isSupabaseReady').mockReturnValue(true);
  vi.spyOn(dataService, 'getSessionUser').mockResolvedValue(TRAINER);
  vi.spyOn(dataService, 'getMySubscriptionStatus').mockResolvedValue({
    isExempt: false,
    hasAccess: true,
    status: 'ativo',
    planCode: 'personal_ilimitado',
    monthlyAmountCents: 3990,
  });
  vi.spyOn(dataService, 'listStudents').mockResolvedValue([ANA, BRUNO]);
  vi.spyOn(dataService, 'listExercises').mockResolvedValue([]);
  vi.spyOn(dataService, 'listWorkoutPlans').mockResolvedValue([]);
  vi.spyOn(dataService, 'listCheckins').mockResolvedValue([
    {
      id: 'c1',
      studentId: 's1',
      performedDate: today,
      completed: true,
    } as WorkoutCheckin,
  ]);
  vi.spyOn(dataService, 'listAssessments').mockResolvedValue([]);
  vi.spyOn(dataService, 'listPayments').mockResolvedValue([
    {
      id: 'p1',
      trainerId: 'tr-1',
      studentId: 's2',
      referenceMonth: today.slice(0, 7),
      description: 'Mensalidade',
      amountCents: 15000,
      dueDate: addDaysToIsoDate(today, -3),
      status: 'atrasado',
      createdAt: today,
    } as StudentPayment,
  ]);
  vi.spyOn(dataService, 'listTrainingRequests').mockResolvedValue([]);
  vi.spyOn(dataService, 'listConsultorias').mockResolvedValue([]);
  vi.spyOn(dataService, 'getMyTrainerSummary').mockResolvedValue(null);
  vi.spyOn(dataService, 'getFailedCheckins').mockReturnValue([]);
  vi.spyOn(dataService, 'subscribeCheckinsRealtime').mockReturnValue(() => {});
});

describe('Tela inicial do personal (hoje)', () => {
  it('mostra + Aluno, quem treinou/não treinou, mensalidade vencida e Ver tudo recolhido', async () => {
    cleanup();
    render(
      <ToastProvider>
        <AuthProvider>
          <MemoryRouter initialEntries={['/app/personal']}>
            <AppRoutes />
          </MemoryRouter>
        </AuthProvider>
      </ToastProvider>
    );
    expect(await screen.findByRole('heading', { name: /Painel do Personal/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /\+ Aluno/ })).toHaveAttribute(
      'href',
      '/app/personal/alunos?novo=1'
    );
    expect(screen.getByRole('heading', { name: /Treinou hoje \(1\)/ })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Não treinou hoje \(1\)/ })).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText('Vencida')).toBeInTheDocument());
    const details = screen.getByText('Ver tudo').closest('details') as HTMLDetailsElement;
    expect(details.open).toBe(false);
  });
});
