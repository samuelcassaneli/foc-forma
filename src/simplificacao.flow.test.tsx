import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ToastProvider } from './components/ToastProvider';
import { AppRoutes } from './App';
import { dataService } from './services/dataService';
import type { Student, UserProfile } from './types/domain';

// SIMPLIFICACAO-SPEC Fase 1: cadastro em 2 campos e menus enxutos.

const PERSONAL: UserProfile = {
  id: 'tr-1',
  role: 'personal',
  fullName: 'Paula Lima',
  email: 'paula@x.com',
  trainerOnboardingCompleted: true,
  cpfRegistered: true,
};

function renderAs(user: UserProfile, path: string) {
  cleanup();
  vi.spyOn(dataService, 'getSessionUser').mockResolvedValue(user);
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
  vi.spyOn(dataService, 'isSupabaseReady').mockReturnValue(true);
  vi.spyOn(dataService, 'getMySubscriptionStatus').mockResolvedValue({
    isExempt: false,
    hasAccess: true,
    status: 'ativo',
    planCode: 'personal_ilimitado',
    monthlyAmountCents: 3990,
  });
  vi.spyOn(dataService, 'listStudents').mockResolvedValue([]);
  vi.spyOn(dataService, 'listTrainingRequests').mockResolvedValue([]);
  vi.spyOn(dataService, 'listWorkoutPlans').mockResolvedValue([]);
  vi.spyOn(dataService, 'listCheckins').mockResolvedValue([]);
  vi.spyOn(dataService, 'listAssessments').mockResolvedValue([]);
  vi.spyOn(dataService, 'listPayments').mockResolvedValue([]);
  vi.spyOn(dataService, 'listConsultorias').mockResolvedValue([]);
  vi.spyOn(dataService, 'listExercises').mockResolvedValue([]);
  vi.spyOn(dataService, 'getMyTrainerSummary').mockResolvedValue(null);
  vi.spyOn(dataService, 'getFailedCheckins').mockReturnValue([]);
  vi.spyOn(dataService, 'subscribeCheckinsRealtime').mockReturnValue(() => {});
});

describe('cadastro de aluno em 2 campos', () => {
  it('só nome + WhatsApp salva; sem e-mail não envia e-mail; oferece Montar treino e Enviar convite', async () => {
    const sendEmail = vi.spyOn(dataService, 'sendStudentActivationEmail').mockResolvedValue(undefined);
    const create = vi.spyOn(dataService, 'createStudent').mockImplementation(
      async (_a, input) =>
        ({ ...input, id: 'st-9', trainerId: 'tr-1', email: '', inviteToken: 'tok123', inviteStatus: 'pendente' }) as Student
    );
    renderAs(PERSONAL, '/app/personal/alunos?novo=1');

    const form = await screen.findByRole('form', { name: /Novo aluno/i });
    expect(screen.getByText(/Detalhes \(opcional\)/i).closest('details')).not.toHaveAttribute('open');
    fireEvent.change(within(form).getByLabelText(/Nome completo/i), { target: { value: 'Bruno Lima' } });
    fireEvent.change(within(form).getByLabelText(/WhatsApp/i), { target: { value: '11999990000' } });
    fireEvent.click(within(form).getByRole('button', { name: /Salvar aluno/i }));

    await waitFor(() => expect(create).toHaveBeenCalled());
    expect(create.mock.calls[0][1]).toMatchObject({ fullName: 'Bruno Lima', email: '' });
    expect(sendEmail).not.toHaveBeenCalled();
    const done = await screen.findByRole('status', { name: /Aluno cadastrado/i });
    expect(within(done).getByRole('link', { name: /Montar treino agora/i })).toHaveAttribute(
      'href',
      '/app/personal/treinos?aluno=st-9'
    );
    fireEvent.click(within(done).getByRole('button', { name: /Enviar convite/i }));
    expect(await screen.findByText(/informa o próprio e-mail/i)).toBeInTheDocument();
  });

  it('não presume objetivo/plano/frequência a partir do cadastro anterior', async () => {
    vi.spyOn(dataService, 'createStudent').mockImplementation(
      async (_a, input) => ({ ...input, id: 'st-9', trainerId: 'tr-1' }) as Student
    );
    renderAs(PERSONAL, '/app/personal/alunos?novo=1');
    const form = await screen.findByRole('form', { name: /Novo aluno/i });
    fireEvent.change(within(form).getByLabelText(/Nome completo/i), { target: { value: 'Bruno' } });
    fireEvent.change(within(form).getByLabelText(/WhatsApp/i), { target: { value: '11999990000' } });
    fireEvent.change(within(form).getByLabelText(/^Objetivo$/i), { target: { value: 'Emagrecimento' } });
    fireEvent.change(within(form).getByLabelText(/Frequência semanal/i), { target: { value: '5' } });
    fireEvent.click(within(form).getByRole('button', { name: /Salvar aluno/i }));
    await screen.findByRole('status', { name: /Aluno cadastrado/i });

    renderAs(PERSONAL, '/app/personal/alunos?novo=1');
    const form2 = await screen.findByRole('form', { name: /Novo aluno/i });
    expect(within(form2).getByLabelText(/^Objetivo$/i)).toHaveValue('');
    expect(within(form2).getByLabelText(/Frequência semanal/i)).toHaveValue(null);
  });
});

describe('menus enxutos', () => {
  it('personal: mobile enxuto e desktop com pagamentos e consultorias visíveis', async () => {
    renderAs(PERSONAL, '/app/personal/alunos');
    const bottom = await screen.findByRole('navigation', { name: /Navegação inferior/i });
    const labels = within(bottom)
      .getAllByRole('link')
      .map((a) => a.textContent);
    expect(labels).toEqual(['Início', 'Alunos', 'Treinos']);
    expect(within(bottom).getByRole('button', { name: /Mais/i })).toBeInTheDocument();
    expect(within(bottom).queryByRole('link', { name: /^Pagamentos$/i })).toBeNull();
    expect(within(screen.getByRole('navigation', { name: 'Navegação principal' })).getByRole('link', { name: 'Pagamentos' })).toBeInTheDocument();
    fireEvent.click(within(bottom).getByRole('button', { name: /Mais/i }));
    expect(within(await screen.findByRole('navigation', { name: 'Menu completo' })).getByRole('link', { name: /^Pagamentos$/i })).toHaveAttribute(
      'href',
      '/app/personal/pagamentos'
    );
    expect(within(screen.getByRole('navigation', { name: 'Menu completo' })).getByRole('link', { name: /^Consultorias$/i })).toHaveAttribute(
      'href',
      '/app/personal/consultorias'
    );
  });

  it('aluno: Treino, Evolução, Consultoria + Mais', async () => {
    renderAs(
      { id: 'al-1', role: 'aluno', fullName: 'Ana', email: 'ana@x.com', birthDate: '1990-01-01', sex: 'F' },
      '/app/aluno/evolucao'
    );
    const bottom = await screen.findByRole('navigation', { name: /Navegação inferior/i });
    expect(within(bottom).getAllByRole('link').map((a) => a.textContent)).toEqual([
      'Treino',
      'Evolução',
      'Consultoria',
    ]);
    expect(within(bottom).getByRole('button', { name: /Mais/i })).toBeInTheDocument();
  });
});
