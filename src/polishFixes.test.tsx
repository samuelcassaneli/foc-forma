import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ToastProvider } from './components/ToastProvider';
import { AppRoutes } from './App';
import { GamificationBadgesPanel } from './components/GamificationBadgesPanel';
import { computeGamificationSummary } from './domain/gamification';
import { dedupeExercises } from './components/exercises/exerciseMedia';
import { dataService } from './services/dataService';
import type { Exercise, Student, UserProfile } from './types/domain';

const PERSONAL: UserProfile = {
  id: 'tr-1',
  role: 'personal',
  fullName: 'Paula Lima',
  email: 'paula@x.com',
  trainerOnboardingCompleted: true,
  cpfRegistered: true,
};

const STUDENT: Student = {
  id: 'st-1',
  trainerId: 'tr-1',
  userId: 'al-1',
  fullName: 'Bruno Aluno',
  email: 'bruno@x.com',
  phone: '',
  status: 'ativo',
  planName: 'x',
  frequencyPerWeek: 3,
  goal: 'x',
  nextAssessmentDue: '2027-01-01',
  inviteStatus: 'ativo',
  lgpdHealthConsent: true,
  lgpdPhotoConsent: false,
  onboardingCompleted: true,
  createdAt: '2026-12-01',
};

function renderPayments() {
  cleanup();
  vi.spyOn(dataService, 'getSessionUser').mockResolvedValue(PERSONAL);
  return render(
    <ToastProvider>
      <AuthProvider>
        <MemoryRouter initialEntries={['/app/personal/pagamentos']}>
          <AppRoutes />
        </MemoryRouter>
      </AuthProvider>
    </ToastProvider>
  );
}

beforeEach(() => {
  vi.restoreAllMocks();
  window.localStorage.clear();
  vi.spyOn(dataService, 'isSupabaseReady').mockReturnValue(true);
  vi.spyOn(dataService, 'getMySubscriptionStatus').mockResolvedValue({
    isExempt: false,
    hasAccess: true,
    status: 'ativo',
    planCode: 'personal_ilimitado',
    monthlyAmountCents: 3990,
  });
  vi.spyOn(dataService, 'listTrainingRequests').mockResolvedValue([]);
  vi.spyOn(dataService, 'listConsultorias').mockResolvedValue([]);
  vi.spyOn(dataService, 'getMyTrainerSummary').mockResolvedValue(null);
  vi.spyOn(dataService, 'getFailedCheckins').mockReturnValue([]);
  vi.spyOn(dataService, 'subscribeCheckinsRealtime').mockReturnValue(() => {});
});

describe('pagamentos', () => {
  it('com aluno e sem cobrança não diz "Nenhum aluno cadastrado" e usa cor neutra em 0', async () => {
    vi.spyOn(dataService, 'listStudents').mockResolvedValue([STUDENT]);
    vi.spyOn(dataService, 'listPayments').mockResolvedValue([]);
    renderPayments();
    expect((await screen.findAllByText(/Nenhuma cobrança ainda/i, undefined, { timeout: 8000 })).length).toBeGreaterThan(0);
    expect(screen.queryByText(/Nenhum aluno cadastrado/i)).toBeNull();
    const overdue = screen.getByTestId('overdue-total');
    expect(overdue.className).not.toMatch(/text-danger/);
    expect(overdue.className).toMatch(/text-ink/);
  });

  it('falha ao carregar cobranças não esvazia os alunos nem mostra "Nenhum aluno cadastrado"', async () => {
    vi.spyOn(dataService, 'listStudents').mockResolvedValue([STUDENT]);
    vi.spyOn(dataService, 'listPayments').mockRejectedValue(new Error('falhou'));
    renderPayments();
    await screen.findByRole('heading', { name: /Gestão de Pagamentos/i }, { timeout: 8000 });
    await new Promise((r) => setTimeout(r, 100));
    expect(screen.queryByText(/Nenhum aluno cadastrado/i)).toBeNull();
  });

  it('inadimplente com valor > 0 fica em vermelho', async () => {
    vi.spyOn(dataService, 'listStudents').mockResolvedValue([STUDENT]);
    vi.spyOn(dataService, 'listPayments').mockResolvedValue([
      {
        id: 'p1',
        trainerId: 'tr-1',
        studentId: 'st-1',
        referenceMonth: '2026-11',
        description: 'Mensalidade',
        amountCents: 35000,
        dueDate: '2026-11-05',
        status: 'atrasado',
        createdAt: '2026-11-01',
      },
    ]);
    renderPayments();
    await screen.findByTestId('overdue-total', undefined, { timeout: 8000 });
    await waitFor(() => expect(screen.getByTestId('overdue-total').className).toMatch(/text-danger/), { timeout: 8000 });
  });
});

describe('medalhas', () => {
  it('ícones renderizam svg com cor (conquistada e bloqueada)', () => {
    const summary = computeGamificationSummary({ checkins: [], assessments: [] });
    summary.badges[0] = { ...summary.badges[0], unlocked: true };
    const { container } = render(<GamificationBadgesPanel summary={summary} />);
    const svgs = container.querySelectorAll('svg[data-testid^="badge-icon-"]');
    expect(svgs.length).toBe(summary.badges.length);
    const unlocked = svgs[0].parentElement!;
    const locked = svgs[1].parentElement!;
    expect(unlocked.className).toMatch(/text-brand/);
    expect(locked.className).toMatch(/text-ink-secondary/);
    expect(svgs[0].getAttribute('stroke')).toBe('currentColor');
  });
});

describe('dedupeExercises', () => {
  it('une por exercisedbId e nome normalizado, preferindo do dono e com mídia', () => {
    const e = (o: Partial<Exercise>): Exercise => ({
      id: 'x', namePt: 'A', muscleGroup: 'Peito', secondaryMuscles: [], equipment: 'Barra',
      mediaType: 'svg_fallback', isCustomUpload: false, stepsPt: [], commonMistakesPt: [],
      animationPattern: 'press', ...o,
    });
    const out = dedupeExercises(
      [e({ id: '1', namePt: 'Supino', exercisedbId: 'Z' }), e({ id: '2', namePt: 'Supino', exercisedbId: 'Z', trainerId: 'me' }), e({ id: '3', namePt: ' supino ' })],
      'me'
    );
    expect(out.map((x) => x.id)).toEqual(['2']);
  });
});
