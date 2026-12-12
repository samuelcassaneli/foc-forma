import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ToastProvider } from './components/ToastProvider';
import { AppRoutes } from './App';
import { dataService } from './services/dataService';
import type { Student, UserProfile } from './types/domain';

const PERSONAL: UserProfile = {
  id: 'tr-1',
  role: 'personal',
  fullName: 'Marcos Morais',
  email: 'marcos@x.com',
  trainerOnboardingCompleted: true,
  cpfRegistered: true,
};

const base: Student = {
  id: 'st-1',
  trainerId: 'tr-1',
  fullName: 'Bia Sem Conta',
  email: '',
  phone: '(11) 99999-0000',
  status: 'ativo',
  planName: 'Mensal',
  frequencyPerWeek: 3,
  goal: 'Emagrecer',
  nextAssessmentDue: '2027-01-01',
  inviteStatus: 'pendente',
  inviteToken: 'tok-1',
  lgpdHealthConsent: false,
  lgpdPhotoConsent: false,
  createdAt: '2026-12-01',
};
const WITH_ACCOUNT: Student = { ...base, id: 'st-2', fullName: 'Caio Com Conta', userId: 'al-2', email: 'caio@x.com', inviteStatus: 'ativo' };
const SELF: Student = { ...base, id: 'st-3', fullName: 'Marcos Morais', userId: 'tr-1', email: 'marcos@x.com', inviteStatus: 'ativo' };

let students: Student[];

function renderAt(path: string) {
  cleanup();
  vi.spyOn(dataService, 'getSessionUser').mockResolvedValue(PERSONAL);
  return render(
    <ToastProvider>
      <AuthProvider>
        <MemoryRouter initialEntries={[path]}>
          <AppRoutes />
        </MemoryRouter>
      </AuthProvider>
    </ToastProvider>
  );
}

beforeEach(() => {
  vi.restoreAllMocks();
  window.localStorage.clear();
  students = [base, WITH_ACCOUNT, SELF];
  vi.spyOn(dataService, 'isSupabaseReady').mockReturnValue(true);
  vi.spyOn(dataService, 'getMySubscriptionStatus').mockResolvedValue({
    isExempt: false,
    hasAccess: true,
    status: 'ativo',
    planCode: 'personal_ilimitado',
    monthlyAmountCents: 3990,
  });
  vi.spyOn(dataService, 'listStudents').mockImplementation(async () => students);
  vi.spyOn(dataService, 'listExercises').mockResolvedValue([]);
  vi.spyOn(dataService, 'listWorkoutPlans').mockResolvedValue([]);
  vi.spyOn(dataService, 'listCheckins').mockResolvedValue([]);
  vi.spyOn(dataService, 'listAssessments').mockResolvedValue([]);
  vi.spyOn(dataService, 'listPayments').mockResolvedValue([]);
  vi.spyOn(dataService, 'listConsultorias').mockResolvedValue([]);
  vi.spyOn(dataService, 'listTrainingRequests').mockResolvedValue([]);
  vi.spyOn(dataService, 'getMyTrainerSummary').mockResolvedValue(null);
  vi.spyOn(dataService, 'getFailedCheckins').mockReturnValue([]);
  vi.spyOn(dataService, 'subscribeCheckinsRealtime').mockReturnValue(() => {});
});

describe('Ficha do aluno', () => {
  it('mostra cabeçalho e as 5 abas, e troca de aba', async () => {
    renderAt('/app/personal/alunos/st-1');
    expect(await screen.findByRole('heading', { name: 'Bia Sem Conta' })).toBeInTheDocument();
    for (const name of ['Treino', 'Avaliação', 'Evolução', 'Pagamentos', 'Consultoria']) {
      expect(screen.getByRole('tab', { name: new RegExp('^' + name) })).toBeInTheDocument();
    }
    expect(screen.getByRole('link', { name: /Criar treino/i })).toHaveAttribute(
      'href',
      '/app/personal/treinos?aluno=st-1'
    );
    fireEvent.click(screen.getByRole('tab', { name: /^Pagamentos/ }));
    expect(screen.getByRole('tab', { name: /^Pagamentos/ })).toHaveAttribute('aria-selected', 'true');
    expect(await screen.findByText(/Nenhuma cobrança lançada/i)).toBeInTheDocument();
  });

  it('abre direto na aba da URL (?aba=)', async () => {
    renderAt('/app/personal/alunos/st-1?aba=consultoria');
    expect(await screen.findByText(/quando o aluno tem conta/i)).toBeInTheDocument();
  });

  it('a lista de alunos linka para a ficha', async () => {
    renderAt('/app/personal/alunos');
    const link = await screen.findByRole('link', { name: 'Bia Sem Conta' });
    expect(link).toHaveAttribute('href', '/app/personal/alunos/st-1');
  });

  it('editar dados chama updateStudent com os campos; e-mail novo oferece convite por e-mail', async () => {
    const update = vi
      .spyOn(dataService, 'updateStudent')
      .mockResolvedValue({ ...base, fullName: 'Bia Souza', email: 'bia@x.com' });
    const send = vi.spyOn(dataService, 'sendStudentActivationEmail').mockResolvedValue();
    renderAt('/app/personal/alunos/st-1');
    fireEvent.click(await screen.findByRole('button', { name: /Editar dados/i }));
    fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'Bia Souza' } });
    fireEvent.change(screen.getByLabelText('E-mail'), { target: { value: 'bia@x.com' } });
    fireEvent.change(screen.getByLabelText(/Frequência semanal/), { target: { value: '4' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));

    await waitFor(() => expect(update).toHaveBeenCalled());
    expect(update.mock.calls[0][1]).toBe('st-1');
    expect(update.mock.calls[0][2]).toMatchObject({
      fullName: 'Bia Souza',
      email: 'bia@x.com',
      frequencyPerWeek: 4,
      phone: '(11) 99999-0000',
      status: 'ativo',
    });
    const btn = await screen.findByRole('button', { name: /Enviar convite por e-mail/i });
    fireEvent.click(btn);
    await waitFor(() => expect(send).toHaveBeenCalledWith('bia@x.com', 'Bia Souza', 'tok-1'));
  });

  it('aluno com conta: e-mail não editável e não é enviado no patch', async () => {
    const update = vi.spyOn(dataService, 'updateStudent').mockResolvedValue(WITH_ACCOUNT);
    renderAt('/app/personal/alunos/st-2');
    fireEvent.click(await screen.findByRole('button', { name: /Editar dados/i }));
    expect(screen.getByLabelText('E-mail')).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(update).toHaveBeenCalled());
    expect(update.mock.calls[0][2]).not.toHaveProperty('email');
  });

  it('própria ficha: pagamentos mostram "Sem cobrança"', async () => {
    renderAt('/app/personal/alunos/st-3?aba=pagamentos');
    expect(await screen.findByText(/Sem cobrança: é a sua própria ficha/i)).toBeInTheDocument();
  });

  it('nascimento ausente/implausível nunca vira "0 anos"', async () => {
    students = [{ ...base, birthDate: new Date().toISOString().slice(0, 10) }];
    renderAt('/app/personal/alunos/st-1');
    await screen.findByRole('heading', { name: 'Bia Sem Conta' });
    expect(screen.getByText(/Nascimento não informado/i)).toBeInTheDocument();
    expect(screen.queryByText(/\b0 anos?\b/)).toBeNull();
  });

  it('falha ao ler a ficha não vira "sem ficha": avisa e permite tentar de novo', async () => {
    const plan = {
      id: 'pl-1', trainerId: 'tr-1', studentId: 'st-1', title: 'Hipertrofia A/B', objective: '',
      active: true, startsAt: '2026-12-01',
      days: [{ id: 'd1', code: 'A', name: 'Peito', weekdayHint: '', sortOrder: 0, exercises: [] }],
    };
    const spy = vi.spyOn(dataService, 'listWorkoutPlans');
    spy.mockRejectedValueOnce(new Error('rede'));
    spy.mockResolvedValue([plan] as never);
    renderAt('/app/personal/alunos/st-1');
    expect(await screen.findByText(/Não foi possível carregar a ficha de treino/i)).toBeInTheDocument();
    expect(screen.queryByText(/ainda não tem ficha/i)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Tentar de novo/i }));
    expect(await screen.findByText('Hipertrofia A/B')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Editar treino/i })).toBeInTheDocument();
  });

  it('enquanto a ficha carrega não mostra "sem ficha"; ao chegar mostra o treino', async () => {
    const plan = {
      id: 'pl-1', trainerId: 'tr-1', studentId: 'st-1', title: 'Ficha estável', objective: '',
      active: true, startsAt: '2026-12-01', days: [],
    };
    let release: (v: unknown[]) => void = () => {};
    vi.spyOn(dataService, 'listWorkoutPlans').mockImplementation(
      () => new Promise((res) => { release = res as never; })
    );
    renderAt('/app/personal/alunos/st-1');
    await screen.findByText('Carregando ficha...');
    await waitFor(() => expect(dataService.listWorkoutPlans).toHaveBeenCalled());
    expect(screen.queryByText(/ainda não tem ficha/i)).toBeNull();
    release([plan]);
    expect(await screen.findByText('Ficha estável')).toBeInTheDocument();
    expect(screen.queryByText(/ainda não tem ficha/i)).toBeNull();
  });
});
