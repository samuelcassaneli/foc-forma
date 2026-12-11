import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ToastProvider } from './components/ToastProvider';
import { AppRoutes } from './App';
import { dataService } from './services/dataService';
import { todayIsoLocal } from './lib/dates';
import type { Student, UserProfile } from './types/domain';

// NASCIMENTO-NAO-SEI-SPEC: "Não sei" explícito no cadastro e nascimento = hoje barrado.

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
  vi.spyOn(dataService, 'getMyTrainerSummary').mockResolvedValue(null);
  vi.spyOn(dataService, 'getFailedCheckins').mockReturnValue([]);
  vi.spyOn(dataService, 'listExercises').mockResolvedValue([]);
  vi.spyOn(dataService, 'sendStudentActivationEmail').mockResolvedValue(undefined);
});

async function fillStudentForm() {
  fireEvent.change(await screen.findByLabelText(/Nome completo/i), { target: { value: 'Bia Souza' } });
  fireEvent.change(screen.getByLabelText(/E-mail do convite/i), { target: { value: 'bia@x.com' } });
  fireEvent.change(screen.getByLabelText(/Telefone/i), { target: { value: '11999990000' } });
}
const submit = () => fireEvent.submit(screen.getByLabelText(/Nome completo/i).closest('form')!);

describe('cadastro de aluno pelo personal', () => {
  it('padrão "Não sei": data desabilitada e nascimento vai vazio', async () => {
    const create = vi
      .spyOn(dataService, 'createStudent')
      .mockImplementation(async (_a, input) => ({ id: 'st-9', trainerId: 'tr-1', ...input }) as Student);
    renderAs(PERSONAL, '/app/personal/alunos?novo=1');
    await fillStudentForm();
    expect(screen.getByRole('radio', { name: /Não sei — o aluno informa ao entrar/i })).toBeChecked();
    expect(screen.getByLabelText(/Data de nascimento do aluno/i)).toBeDisabled();
    expect(screen.getByLabelText(/Sexo biológico/i)).toHaveValue('');
    submit();
    await waitFor(() => expect(create).toHaveBeenCalled());
    expect(create.mock.calls[0][1].birthDate).toBeUndefined();
    expect(create.mock.calls[0][1].sex).toBeUndefined();
  });

  it('"Informar data" com hoje é barrado; data real é enviada', async () => {
    const create = vi
      .spyOn(dataService, 'createStudent')
      .mockImplementation(async (_a, input) => ({ id: 'st-9', trainerId: 'tr-1', ...input }) as Student);
    renderAs(PERSONAL, '/app/personal/alunos?novo=1');
    await fillStudentForm();
    fireEvent.click(screen.getByRole('radio', { name: /Informar data/i }));
    const date = screen.getByLabelText(/Data de nascimento do aluno/i);
    expect(date).toBeEnabled();
    fireEvent.change(date, { target: { value: todayIsoLocal() } });
    submit();
    expect(await screen.findAllByText(/Confira a data de nascimento.*marque "Não sei"/i)).not.toHaveLength(0);
    expect(create).not.toHaveBeenCalled();

    fireEvent.change(date, { target: { value: '1993-05-01' } });
    submit();
    await waitFor(() => expect(create).toHaveBeenCalled());
    expect(create.mock.calls[0][1].birthDate).toBe('1993-05-01');
  });
});

describe('aluno informa o próprio nascimento', () => {
  it('passo "Complete seus dados" barra nascimento = hoje', async () => {
    const save = vi.spyOn(dataService, 'updateMyBasicData');
    renderAs({ id: 'al-1', role: 'aluno', fullName: 'Ana', email: 'ana@x.com' }, '/app/aluno');
    fireEvent.change(await screen.findByLabelText(/Data de nascimento/i), { target: { value: todayIsoLocal() } });
    fireEvent.change(screen.getByLabelText(/Sexo biológico/i), { target: { value: 'F' } });
    fireEvent.submit(screen.getByRole('form', { name: /Seus dados/i }));
    expect(await screen.findByText(/Confira a data de nascimento/i)).toBeInTheDocument();
    expect(save).not.toHaveBeenCalled();
  });

  it('onboarding do aluno vinculado não avança com nascimento = hoje (ficha gravada errada)', async () => {
    const ficha: Student = {
      id: 'st-1', trainerId: 'tr-1', userId: 'al-1', fullName: 'Marcos', email: 'm@x.com', phone: '',
      birthDate: todayIsoLocal(), status: 'ativo', planName: 'x', frequencyPerWeek: 3, goal: 'x',
      nextAssessmentDue: '', inviteStatus: 'ativo', lgpdHealthConsent: false, lgpdPhotoConsent: false,
      onboardingCompleted: false, createdAt: '2026-12-11',
    };
    vi.spyOn(dataService, 'listStudents').mockResolvedValue([ficha]);
    renderAs({ id: 'al-1', role: 'aluno', fullName: 'Marcos', email: 'm@x.com', studentRecordId: 'st-1' }, '/app/aluno');
    expect(await screen.findByLabelText(/Data de nascimento/i, undefined, { timeout: 3000 })).toHaveValue(todayIsoLocal());
    fireEvent.change(screen.getByLabelText(/Sexo biológico/i), { target: { value: 'M' } });
    fireEvent.click(screen.getByRole('button', { name: /^Não$/ }));
    fireEvent.click(screen.getByLabelText(/Obrigatório: autorizo/i));
    const complete = vi.spyOn(dataService, 'completeStudentOnboarding');
    fireEvent.click(screen.getByRole('button', { name: /Começar a treinar/i }));
    expect(await screen.findByText(/Confira a data de nascimento/i)).toBeInTheDocument();
    expect(complete).not.toHaveBeenCalled();
  });

  describe('onboarding simplificado do aluno vinculado', () => {
    const baseFicha: Student = {
      id: 'st-2', trainerId: 'tr-1', userId: 'al-2', fullName: 'Lia', email: 'l@x.com', phone: '(11) 99999-0000',
      status: 'ativo', planName: 'x', frequencyPerWeek: 3, goal: '',
      nextAssessmentDue: '', inviteStatus: 'ativo', lgpdHealthConsent: false, lgpdPhotoConsent: false,
      onboardingCompleted: false, createdAt: '2026-12-11',
    };
    const user = { id: 'al-2', role: 'aluno' as const, fullName: 'Lia', email: 'l@x.com', studentRecordId: 'st-2' };

    async function open() {
      vi.spyOn(dataService, 'listStudents').mockResolvedValue([baseFicha]);
      renderAs(user, '/app/aluno');
      return await screen.findByLabelText(/Data de nascimento/i, undefined, { timeout: 3000 });
    }

    it('conclui com nascimento, sexo, objetivo e LGPD', async () => {
      const complete = vi
        .spyOn(dataService, 'completeStudentOnboarding')
        .mockResolvedValue({ ...baseFicha, onboardingCompleted: true, lgpdHealthConsent: true });
      const birth = await open();
      fireEvent.change(birth, { target: { value: '1990-05-10' } });
      fireEvent.change(screen.getByLabelText(/Sexo biológico/i), { target: { value: 'F' } });
      fireEvent.click(screen.getByRole('button', { name: 'Hipertrofia' }));
      fireEvent.click(screen.getByRole('button', { name: /^Não$/ }));
      fireEvent.click(screen.getByLabelText(/Obrigatório: autorizo/i));
      fireEvent.click(screen.getByRole('button', { name: /Começar a treinar/i }));
      await waitFor(() => expect(complete).toHaveBeenCalledTimes(1));
      const input = complete.mock.calls[0][2];
      expect(input.healthConsent).toBe(true);
      expect(input.goal).toBe('Hipertrofia');
      expect(input.birthDate).toBe('1990-05-10');
      expect(input.sex).toBe('F');
      expect(input.photoConsent).toBe(false);
      expect(input.onboardingData.parqCleared).toBe(true);
    });

    it('sem LGPD não conclui', async () => {
      const complete = vi.spyOn(dataService, 'completeStudentOnboarding');
      const birth = await open();
      fireEvent.change(birth, { target: { value: '1990-05-10' } });
      fireEvent.change(screen.getByLabelText(/Sexo biológico/i), { target: { value: 'F' } });
      fireEvent.click(screen.getByRole('button', { name: /^Não$/ }));
      fireEvent.click(screen.getByRole('button', { name: /Começar a treinar/i }));
      expect(await screen.findByRole('alert')).toBeInTheDocument();
      expect(complete).not.toHaveBeenCalled();
    });

    it('sem nascimento não conclui', async () => {
      const complete = vi.spyOn(dataService, 'completeStudentOnboarding');
      await open();
      fireEvent.change(screen.getByLabelText(/Sexo biológico/i), { target: { value: 'F' } });
      fireEvent.click(screen.getByRole('button', { name: /^Não$/ }));
      fireEvent.click(screen.getByLabelText(/Obrigatório: autorizo/i));
      fireEvent.click(screen.getByRole('button', { name: /Começar a treinar/i }));
      expect(await screen.findByRole('alert')).toBeInTheDocument();
      expect(complete).not.toHaveBeenCalled();
    });
  });
});
