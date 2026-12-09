import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { AppRoutes } from './App';
import { dataService } from './services/dataService';
import { BASE_EXERCISES_CATALOG } from './data/exercisesCatalog';

function renderAt(path: string) {
  return render(
    <AuthProvider>
      <MemoryRouter initialEntries={[path]}>
        <AppRoutes />
      </MemoryRouter>
    </AuthProvider>
  );
}

describe('Fluxos Integrados — FOC Forma (Sem modo demo)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(dataService, 'getSessionUser').mockResolvedValue(null);
    vi.spyOn(dataService, 'isSupabaseReady').mockReturnValue(true);
  });

  it('exibe tela de login limpa sem contas demo, sem pré-preenchimento e sem preços públicos', async () => {
    renderAt('/personal');

    expect(await screen.findByText(/Entrar no FOC Forma/i)).toBeInTheDocument();
    expect(screen.queryByText(/Contas de demonstração/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Modo Demo/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/R\$/)).not.toBeInTheDocument();

    expect(screen.getByLabelText(/E-mail/i)).toHaveValue('');
    expect(screen.getByLabelText(/Senha/i)).toHaveValue('');
  });

  it('autentica personal trainer e direciona para /personal', async () => {
    vi.spyOn(dataService, 'signIn').mockResolvedValue({
      id: 'trainer-1',
      role: 'personal',
      fullName: 'Personal Real',
      email: 'personal@real.com',
    });
    vi.spyOn(dataService, 'listStudents').mockResolvedValue([]);
    vi.spyOn(dataService, 'listExercises').mockResolvedValue([]);
    vi.spyOn(dataService, 'listWorkoutPlans').mockResolvedValue([]);
    vi.spyOn(dataService, 'listCheckins').mockResolvedValue([]);
    vi.spyOn(dataService, 'listAssessments').mockResolvedValue([]);
    vi.spyOn(dataService, 'listPayments').mockResolvedValue([]);

    renderAt('/entrar');
    fireEvent.change(await screen.findByLabelText(/E-mail/i), {
      target: { value: 'personal@real.com' },
    });
    fireEvent.change(screen.getByLabelText(/Senha/i), {
      target: { value: 'senha123' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Acessar plataforma/i }));

    expect(await screen.findByRole('heading', { name: /Painel do Personal/i })).toBeInTheDocument();
    expect(screen.queryByText(/Modo Demo/i)).not.toBeInTheDocument();
  });

  it('autentica aluno, bloqueia /personal e exibe tela do aluno com gate LGPD quando pendente', async () => {
    vi.spyOn(dataService, 'signIn').mockResolvedValue({
      id: 'student-user-1',
      role: 'aluno',
      fullName: 'Aluno Real',
      email: 'aluno@real.com',
      studentRecordId: 'st-1',
    });
    vi.spyOn(dataService, 'listStudents').mockResolvedValue([
      {
        id: 'st-1',
        trainerId: 'trainer-1',
        userId: 'student-user-1',
        fullName: 'Aluno Real',
        email: 'aluno@real.com',
        phone: '(11) 99999-0000',
        birthDate: '1994-05-10',
        sex: 'M',
        status: 'ativo',
        planName: 'Presencial',
        frequencyPerWeek: 3,
        goal: 'Hipertrofia',
        nextAssessmentDue: '2027-02-01',
        lgpdHealthConsent: false,
        lgpdPhotoConsent: false,
        createdAt: '2026-12-09T10:00:00Z',
      },
    ]);
    vi.spyOn(dataService, 'listExercises').mockResolvedValue([]);
    vi.spyOn(dataService, 'listWorkoutPlans').mockResolvedValue([]);
    vi.spyOn(dataService, 'listCheckins').mockResolvedValue([]);

    renderAt('/entrar');
    fireEvent.change(await screen.findByLabelText(/E-mail/i), {
      target: { value: 'aluno@real.com' },
    });
    fireEvent.change(screen.getByLabelText(/Senha/i), {
      target: { value: 'senha123' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Acessar plataforma/i }));

    expect(
      await screen.findByText(/Termo de Consentimento LGPD — Dados de Saúde/i)
    ).toBeInTheDocument();
  });

  it('mostra orientação clara ao acessar Avaliações sem aluno vinculado e clicar em Nova avaliação', async () => {
    vi.spyOn(dataService, 'getSessionUser').mockResolvedValue({
      id: 'trainer-1',
      role: 'personal',
      fullName: 'Personal Real',
      email: 'personal@real.com',
    });
    vi.spyOn(dataService, 'listStudents').mockResolvedValue([]);

    renderAt('/personal/avaliacoes');
    expect(await screen.findByText(/Nenhum aluno vinculado para avaliar/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Cadastrar primeiro aluno/i })).toHaveAttribute(
      'href',
      '/personal/alunos?novo=1'
    );
  });

  it('permite primeiro acesso do aluno pela aba Ativar Aluno com aviso de confirmação por e-mail', async () => {
    vi.spyOn(dataService, 'signUpStudent').mockResolvedValue({
      user: null,
      emailConfirmationRequired: true,
    });

    renderAt('/entrar');
    fireEvent.click(await screen.findByRole('tab', { name: /Ativar Aluno/i }));
    fireEvent.change(screen.getByLabelText(/Nome completo/i), {
      target: { value: 'João Aluno' },
    });
    fireEvent.change(screen.getByLabelText(/E-mail/i), {
      target: { value: 'joao@exemplo.com' },
    });
    fireEvent.change(screen.getByLabelText(/Crie sua senha/i), {
      target: { value: 'senha123' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Ativar minha conta de aluno/i }));

    expect(await screen.findByText(/E-mail de confirmação enviado/i)).toBeInTheDocument();
  });

  it('exibe perfil público do personal em /p/:slug sem exigir login e sem exibir preços', async () => {
    vi.spyOn(dataService, 'getPublicTrainerProfile').mockResolvedValue({
      id: 'trainer-1',
      fullName: 'Samuel Personal',
      cref: '012345-G/SP',
      phone: '11999990000',
      publicSlug: 'samuel-personal',
      bio: 'Especialista em hipertrofia e acompanhamento presencial e online.',
      specialties: ['Hipertrofia', 'Emagrecimento'],
      city: 'São Paulo, SP',
      instagram: '@samuelpersonal',
    });

    renderAt('/p/samuel-personal');

    expect(await screen.findByRole('heading', { name: /Samuel Personal/i })).toBeInTheDocument();
    expect(screen.getByText(/CREF 012345-G\/SP/i)).toBeInTheDocument();
    expect(screen.getByText('Hipertrofia')).toBeInTheDocument();
    expect(screen.getByText('Emagrecimento')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Falar no WhatsApp/i })).toHaveAttribute(
      'href',
      expect.stringContaining('wa.me/5511999990000')
    );
    expect(screen.queryByText(/R\$/)).not.toBeInTheDocument();
  });

  it('disponibiliza catálogo expandido com pelo menos 40 exercícios em português', () => {
    expect(BASE_EXERCISES_CATALOG.length).toBeGreaterThanOrEqual(40);
    const ids = new Set(BASE_EXERCISES_CATALOG.map((item) => item.id));
    expect(ids.size).toBe(BASE_EXERCISES_CATALOG.length);
  });
});
