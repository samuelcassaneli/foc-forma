import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ToastProvider } from './components/ToastProvider';
import { AppRoutes } from './App';
import { dataService, isOwnStudentRecord } from './services/dataService';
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
  phone: '(11) 98888-7777',
  id: 's1',
  userId: 'u1',
  fullName: 'Ana Treinou',
  email: 'a@x.com',
};
const BRUNO: Student = {
  ...base,
  phone: '(11) 97777-1234',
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
    expect(
      await screen.findByRole('heading', { name: /Painel do Personal/i }, { timeout: 8000 })
    ).toBeInTheDocument();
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

function renderHome() {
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
}

describe('Início do personal: resumo e atenção', () => {
  it('anel mostra treinaram/total e WeekBars recebe 7 dias', async () => {
    renderHome();
    const ring = await screen.findByRole('progressbar', { name: /treinaram hoje/i });
    expect(ring).toHaveAttribute('aria-valuenow', '1');
    expect(ring).toHaveAttribute('aria-valuemax', '2');
    expect(within(ring).getByText('de 2')).toBeInTheDocument();
    const week = screen.getByRole('figure', { name: /última semana/i });
    const caption = week.querySelector('figcaption') as HTMLElement;
    expect(caption.textContent?.split(', ')).toHaveLength(7);
  });

  it('Precisa de atenção: aluno sumido com wa.me e mensalidade vencida com Cobrar', async () => {
    const old = addDaysToIsoDate(todayIsoLocal(), -10);
    vi.spyOn(dataService, 'listCheckins').mockResolvedValue([
      { id: 'c1', studentId: 's1', performedDate: todayIsoLocal(), completed: true } as WorkoutCheckin,
      { id: 'c2', studentId: 's2', performedDate: old, completed: true } as WorkoutCheckin,
    ]);
    renderHome();
    const section = await screen.findByRole('region', { name: /Precisa de atenção/i });
    const chamar = await within(section).findByRole('link', { name: /Chamar no WhatsApp/i });
    const href = chamar.getAttribute('href') ?? '';
    expect(href.startsWith('https://wa.me/5511977771234?text=')).toBe(true);
    expect(decodeURIComponent(href)).toMatch(/Bruno/);
    const cobrar = within(section).getByRole('link', { name: /^Cobrar$/ });
    const cobrarHref = decodeURIComponent(cobrar.getAttribute('href') ?? '');
    expect(cobrarHref).toMatch(/^https:\/\/wa\.me\/5511977771234\?text=/);
    expect(cobrarHref).toMatch(/150,00/);
    expect(within(section).getByRole('link', { name: 'Pagamentos' })).toHaveAttribute(
      'href',
      '/app/personal/pagamentos'
    );
    expect(within(section).getByRole('link', { name: 'Ver' })).toHaveAttribute(
      'href',
      '/app/personal/alunos/s1'
    );
  });

  it('sem telefone não mostra WhatsApp', async () => {
    const old = addDaysToIsoDate(todayIsoLocal(), -10);
    vi.spyOn(dataService, 'listStudents').mockResolvedValue([{ ...ANA, phone: '' }, { ...BRUNO, phone: '' }]);
    vi.spyOn(dataService, 'listCheckins').mockResolvedValue([
      { id: 'c2', studentId: 's2', performedDate: old, completed: true } as WorkoutCheckin,
    ]);
    renderHome();
    const section = await screen.findByRole('region', { name: /Precisa de atenção/i });
    await within(section).findByText(/Sem treinar há 10 dias/);
    expect(within(section).queryByText(/WhatsApp/i)).toBeNull();
    expect(within(section).getAllByRole('link', { name: /Ver ficha/i }).length).toBeGreaterThan(0);
  });
});

describe('Início: semana zerada e vazios compactos', () => {
  it('semana sem treinos mostra texto útil em vez de barras e cartões vazios ficam em uma linha', async () => {
    vi.spyOn(dataService, 'listCheckins').mockResolvedValue([]);
    renderHome();
    expect(await screen.findByText(/Ainda sem treinos nesta semana/i)).toBeInTheDocument();
    expect(screen.getByText(/check-ins dos alunos aparecem aqui/i)).toBeInTheDocument();
    expect(screen.queryByRole('figure', { name: /última semana/i })).toBeNull();
    expect(screen.getByText(/Alunos que treinaram por dia/i)).toBeInTheDocument();
    expect(screen.getByText('Nenhuma consultoria hoje.')).toBeInTheDocument();
  });
});

describe('Admin: formatação pt-BR', () => {
  it('média com vírgula e concordância no singular, sem nome de tabela na tela', async () => {
    vi.spyOn(dataService, 'getSessionUser').mockResolvedValue({
      id: 'adm-1',
      role: 'admin',
      fullName: 'Dono',
      email: 'dono@focsmart.com.br',
    });
    vi.spyOn(dataService, 'getAdminOverview').mockResolvedValue({
      profiles: [
        { id: 'tr-1', role: 'personal', fullName: 'P1', email: 'p1@x.com', trainerOnboardingCompleted: true, createdAt: '2026-12-01T10:00:00Z' },
        { id: 'tr-2', role: 'personal', fullName: 'P2', email: 'p2@x.com', createdAt: '2026-12-01T10:00:00Z' },
      ],
      students: [{ ...ANA, trainerId: 'tr-1', createdAt: '2026-12-02T10:00:00Z' }],
      payments: [],
      subscriptions: [],
      logs: [],
      invoices: [],
      missingTables: [],
    });
    cleanup();
    render(
      <ToastProvider>
        <AuthProvider>
          <MemoryRouter initialEntries={['/app/admin']}>
            <AppRoutes />
          </MemoryRouter>
        </AuthProvider>
      </ToastProvider>
    );
    expect(await screen.findByText('0,5', {}, { timeout: 8000 })).toBeInTheDocument();
    expect(screen.queryByText('0.5')).toBeNull();
    expect(screen.getByText('1 ativo')).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/student_payments|RLS|SQL Editor/);
  });
});

it('exclui a própria ficha de métricas e alertas e oferece montar treino', async () => {
  vi.spyOn(dataService, 'listStudents').mockResolvedValue([{ ...ANA, userId: TRAINER.id, lgpdHealthConsent: false }]);
  renderHome();
  await screen.findByText('Cadastre seu primeiro aluno');
  expect(screen.queryByText(/Consentimento LGPD pendente/)).not.toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Montar treino' })).toBeInTheDocument();
});

it('exclui auto-ficha legada sem vínculo pelo e-mail da conta', async () => {
  cleanup();
  vi.spyOn(dataService, 'listStudents').mockResolvedValue([{ ...ANA, userId: undefined, email: TRAINER.email.toUpperCase(), lgpdHealthConsent: false }]);
  renderHome();
  await screen.findByText('Cadastre seu primeiro aluno');
  expect(screen.queryByText(/Consentimento LGPD pendente/)).not.toBeInTheDocument();
});

it('identifica o ID conhecido sem confundir outra conta vinculada nem e-mail vazio', () => {
  expect(isOwnStudentRecord({...TRAINER, ownStudentRecordId: 'own'}, {id: 'own'})).toBe(true);
  expect(isOwnStudentRecord(TRAINER, {userId: 'another', email: TRAINER.email})).toBe(false);
  expect(isOwnStudentRecord({...TRAINER, email: ''}, {email: ''})).toBe(false);
});
