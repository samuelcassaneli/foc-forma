import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ToastProvider } from './components/ToastProvider';
import { AppRoutes } from './App';
import { dataService } from './services/dataService';
import type { Student, UserProfile } from './types/domain';

// Conta dupla (CONTA-DUPLA-SPEC.md): personal que também é aluno escolhe o modo ao entrar e
// troca pelo menu sem deslogar. O papel no banco continua 'personal'.

const DUAL: UserProfile = {
  id: 'tr-1',
  role: 'personal',
  fullName: 'Marcos Morais',
  email: 'marcos@x.com',
  trainerOnboardingCompleted: true,
  cpfRegistered: true,
  ownStudentRecordId: 'st-self',
  ownStudentTrainerId: 'tr-1',
};

const base: Omit<Student, 'id' | 'userId' | 'fullName' | 'email'> = {
  trainerId: 'tr-1',
  phone: '',
  birthDate: '1993-05-01',
  sex: 'M',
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
const SELF: Student = { ...base, id: 'st-self', userId: 'tr-1', fullName: 'Marcos Morais', email: 'marcos@x.com' };
const OTHER: Student = { ...base, id: 'st-2', userId: 'al-2', fullName: 'Bruno Aluno', email: 'bruno@x.com' };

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
  // Mesmo RLS: modo personal vê os alunos dele; modo aluno só a própria ficha
  vi.spyOn(dataService, 'listStudents').mockImplementation(async (actor) =>
    actor.role === 'personal' ? [OTHER, SELF] : [SELF]
  );
  vi.spyOn(dataService, 'listExercises').mockResolvedValue([]);
  vi.spyOn(dataService, 'listWorkoutPlans').mockResolvedValue([]);
  vi.spyOn(dataService, 'listCheckins').mockResolvedValue([]);
  vi.spyOn(dataService, 'listAssessments').mockResolvedValue([]);
  vi.spyOn(dataService, 'listPayments').mockResolvedValue([]);
  vi.spyOn(dataService, 'listTrainingRequests').mockResolvedValue([]);
  vi.spyOn(dataService, 'listConsultorias').mockResolvedValue([]);
  vi.spyOn(dataService, 'getMyTrainerSummary').mockResolvedValue(null);
  vi.spyOn(dataService, 'getFailedCheckins').mockReturnValue([]);
  vi.spyOn(dataService, 'subscribeCheckinsRealtime').mockReturnValue(() => {});
});

describe('Conta dupla — escolha e troca de modo', () => {
  it('pergunta o modo, entra como aluno, lembra a escolha e troca pelo menu sem deslogar', async () => {
    const signOut = vi.spyOn(dataService, 'signOut').mockResolvedValue();
    renderAs(DUAL, '/app/personal');

    expect(await screen.findByRole('heading', { name: /Como você quer entrar/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Entrar como Aluno/i }));

    expect(await screen.findByRole('heading', { name: /Meu Treino de Hoje/i })).toBeInTheDocument();
    expect(window.localStorage.getItem('foc_access_mode:tr-1')).toBe('aluno');
    // Aluno de si mesmo: sem Pagamentos no menu
    expect(screen.queryByRole('link', { name: /^Pagamentos$/i })).toBeNull();

    // Troca no menu, sem sair da conta
    fireEvent.click(screen.getAllByRole('button', { name: /Entrar como Personal/i })[0]);
    expect(await screen.findByRole('heading', { name: /Painel do Personal/i })).toBeInTheDocument();
    expect(window.localStorage.getItem('foc_access_mode:tr-1')).toBe('personal');
    expect(signOut).not.toHaveBeenCalled();
  });

  it('modo lembrado entra direto (sem perguntar), e rota do outro modo volta para o modo atual', async () => {
    window.localStorage.setItem('foc_access_mode:tr-1', 'aluno');
    renderAs(DUAL, '/app/personal/alunos');
    expect(await screen.findByRole('heading', { name: /Meu Treino de Hoje/i })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /Como você quer entrar/i })).toBeNull();
  });

  it('quem só tem um papel entra direto, sem escolha', async () => {
    renderAs({ ...DUAL, ownStudentRecordId: undefined, ownStudentTrainerId: undefined }, '/app/personal');
    expect(await screen.findByRole('heading', { name: /Painel do Personal/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Entrar como Aluno/i })).toBeNull();
  });
});

describe('Conta dupla — bom senso na própria ficha', () => {
  it('modo aluno de si mesmo: pagamentos sem cobrança e consultoria consigo bloqueada', async () => {
    window.localStorage.setItem('foc_access_mode:tr-1', 'aluno');
    renderAs(DUAL, '/app/aluno/pagamentos');
    expect(await screen.findByText(/Sem cobrança: você é o seu próprio personal/i)).toBeInTheDocument();

    renderAs(DUAL, '/app/aluno/consultorias');
    expect(await screen.findByText(/não há consultoria consigo mesmo/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Agendar consultoria com meu personal/i })).toBeNull();
    expect(dataService.getMyTrainerSummary).not.toHaveBeenCalled();
  });

  it('modo personal: a própria ficha não entra na lista de cobrança', async () => {
    window.localStorage.setItem('foc_access_mode:tr-1', 'personal');
    renderAs(DUAL, '/app/personal/pagamentos');
    // Espera a lista de alunos carregar (sem alunos o botão só avisa "cadastre um aluno")
    await screen.findByText(/Nenhuma cobrança encontrada/i, undefined, { timeout: 4000 });
    fireEvent.click(screen.getByRole('button', { name: /Nova cobrança/i }));
    const select = (await screen.findByLabelText(/^Aluno$/, undefined, { timeout: 4000 })) as HTMLSelectElement;
    const options = within(select).getAllByRole('option').map((o) => o.textContent);
    expect(options).toContain('Bruno Aluno');
    expect(options).not.toContain('Marcos Morais');
  });

  it('cadastrar o próprio e-mail vira a própria ficha (sem e-mail de convite)', async () => {
    vi.spyOn(dataService, 'listStudents').mockResolvedValue([]);
    const sendEmail = vi.spyOn(dataService, 'sendStudentActivationEmail').mockResolvedValue(undefined);
    const create = vi.spyOn(dataService, 'createStudent').mockResolvedValue(SELF);
    const single = { ...DUAL, ownStudentRecordId: undefined, ownStudentTrainerId: undefined };
    renderAs(single, '/app/personal/alunos?novo=1');

    fireEvent.change(await screen.findByLabelText(/Nome completo/i), { target: { value: 'Marcos Morais' } });
    fireEvent.change(screen.getByLabelText(/E-mail do convite/i), { target: { value: 'marcos@x.com' } });
    fireEvent.change(screen.getByLabelText(/Telefone/i), { target: { value: '11999990000' } });
    fireEvent.submit(screen.getByLabelText(/Nome completo/i).closest('form')!);

    await waitFor(() => expect(create).toHaveBeenCalled());
    expect(await screen.findAllByText(/Você se cadastrou como seu próprio aluno/i)).not.toHaveLength(0);
    expect(sendEmail).not.toHaveBeenCalled();
  });
});
