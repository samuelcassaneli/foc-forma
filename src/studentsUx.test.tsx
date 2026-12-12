import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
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

const ALUNO = {
  id: 'st-1', trainerId: 'tr-1', fullName: 'Ana Souza', email: 'ana@x.com', phone: '(11) 99999-0000',
  goal: 'Hipertrofia', planName: 'Presencial', frequencyPerWeek: 3, status: 'ativo',
  inviteStatus: 'ativo', userId: 'u-1',
} as unknown as Student;

describe('Alunos: UX pos-simplificacao', () => {
  it('sem alunos: so primeiro uso com Novo aluno, sem busca nem abas', async () => {
    renderAs(PERSONAL, '/app/personal/alunos');
    expect(await screen.findByText(/Nenhum aluno ainda/i)).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /^Novo aluno$/i })).toHaveLength(2);
    expect(screen.queryByLabelText(/Buscar aluno/i)).toBeNull();
    expect(screen.queryByRole('tablist')).toBeNull();
    expect(screen.queryByText(/Convidar aluno/i)).toBeNull();
    expect(screen.queryByText(/Nenhum resultado para a busca/i)).toBeNull();
  });

  it('com alunos: busca e filtros aparecem; busca vazia mostra Nenhum resultado', async () => {
    vi.spyOn(dataService, 'listStudents').mockResolvedValue([ALUNO]);
    renderAs(PERSONAL, '/app/personal/alunos');
    const busca = await screen.findByLabelText(/Buscar aluno/i);
    expect(screen.getByRole('tablist')).toBeInTheDocument();
    fireEvent.change(busca, { target: { value: 'zzz' } });
    expect(await screen.findByText(/Nenhum resultado para a busca/i)).toBeInTheDocument();
  });

  it('formulario: detalhes vazios e rodape sticky com Salvar', async () => {
    renderAs(PERSONAL, '/app/personal/alunos?novo=1');
    const form = await screen.findByRole('form', { name: /Novo aluno/i });
    for (const label of [/^Objetivo$/i, /Modalidade \/ Plano/i, /Frequência semanal/i]) expect(within(form).getByLabelText(label)).toHaveValue(label.source.includes('Frequência') ? null : '');
    fireEvent.change(within(form).getByLabelText(/^Objetivo$/i), { target: { value: 'Outro' } });
    expect(within(form).queryByText(/Padrão sugerido/i)).toBeNull();
    const salvar = within(form).getByRole('button', { name: /Salvar aluno/i });
    expect(salvar.parentElement?.className).toMatch(/sticky/);
    // formulario aberto: estado vazio nao manda abrir de novo
    expect(screen.queryByText(/Nenhum aluno ainda/i)).toBeNull();
  });

  it('formulario: asterisco visual nos obrigatorios, required e Detalhes expansivel', async () => {
    renderAs(PERSONAL, '/app/personal/alunos?novo=1');
    const form = await screen.findByRole('form', { name: /Novo aluno/i });
    for (const rx of [/Nome completo/i, /WhatsApp/i]) {
      const input = within(form).getByLabelText(rx);
      expect(input).toBeRequired();
      expect(input).toHaveAttribute('aria-required', 'true');
    }
    expect(form.querySelectorAll('label [aria-hidden="true"]').length).toBeGreaterThanOrEqual(2);
    expect(within(form).getByText(/obrigatório/i)).toBeInTheDocument();
    expect(within(form).getByText(/toque para abrir/i)).toBeInTheDocument();
  });

  it('lista: plano nao repete a frequencia ja citada no nome', async () => {
    vi.spyOn(dataService, 'listStudents').mockResolvedValue([
      { ...ALUNO, planName: 'Presencial 3x/semana', frequencyPerWeek: 3 },
    ]);
    renderAs(PERSONAL, '/app/personal/alunos');
    expect(await screen.findByText('Presencial 3x/semana')).toBeInTheDocument();
    expect(screen.queryByText(/\(3x\/sem\)/)).toBeNull();
  });
});
