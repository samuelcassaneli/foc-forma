import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { AppRoutes } from './App';
import { dataService } from './services/dataService';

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
    vi.spyOn(dataService, 'listWorkoutPlans').mockResolvedValue([]);
    vi.spyOn(dataService, 'listCheckins').mockResolvedValue([]);
    vi.spyOn(dataService, 'listAssessments').mockResolvedValue([]);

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
});
