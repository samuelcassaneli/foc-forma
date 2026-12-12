import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ToastProvider } from './components/ToastProvider';
import { AppRoutes } from './App';
import { dataService } from './services/dataService';
import { BASE_EXERCISES_CATALOG } from './data/exercisesCatalog';

function renderAt(path: string) {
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

describe('Fluxos Integrados — FOC Forma (Convite, Descoberta e Onboarding)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(dataService, 'listConsultorias').mockResolvedValue([]);
    vi.spyOn(dataService, 'listTrainingRequests').mockResolvedValue([]);
    vi.spyOn(dataService, 'listPayments').mockResolvedValue([]);
    vi.spyOn(dataService, 'getSessionUser').mockResolvedValue(null);
    vi.spyOn(dataService, 'isSupabaseReady').mockReturnValue(true);
    vi.spyOn(dataService, 'getMySubscriptionStatus').mockResolvedValue({
      isExempt: false,
      hasAccess: true,
      status: 'ativo',
      planCode: 'personal_ilimitado',
      monthlyAmountCents: 3990,
    });
  });

  it('exibe login limpo SEM aba aberta Ativar Aluno, SEM modo demo e COM link para Encontre seu personal', async () => {
    renderAt('/app/personal');

    expect(await screen.findByText(/Entrar no FOC Forma/i)).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: /Ativar Aluno/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/Contas de demonstração/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Modo Demo/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/R\$/)).not.toBeInTheDocument();

    expect(screen.getByLabelText(/E-mail/i)).toHaveValue('');
    expect(screen.getByLabelText(/^Senha$/i)).toHaveValue('');
    expect(screen.getByRole('link', { name: /Encontre seu personal trainer/i })).toHaveAttribute(
      'href',
      '/app/personais'
    );
  });

  it('autentica personal trainer (onboarding já concluído) e direciona para /personal', async () => {
    vi.spyOn(dataService, 'signIn').mockResolvedValue({
      id: 'trainer-1',
      role: 'personal',
      fullName: 'Personal Real',
      email: 'personal@real.com',
      trainerOnboardingCompleted: true,
    });
    vi.spyOn(dataService, 'listStudents').mockResolvedValue([]);
    vi.spyOn(dataService, 'listExercises').mockResolvedValue([]);
    vi.spyOn(dataService, 'listWorkoutPlans').mockResolvedValue([]);
    vi.spyOn(dataService, 'listCheckins').mockResolvedValue([]);
    vi.spyOn(dataService, 'listAssessments').mockResolvedValue([]);
    vi.spyOn(dataService, 'listPayments').mockResolvedValue([]);
    vi.spyOn(dataService, 'listTrainingRequests').mockResolvedValue([]);

    renderAt('/app/entrar');
    fireEvent.change(await screen.findByLabelText(/E-mail/i), {
      target: { value: 'personal@real.com' },
    });
    fireEvent.change(screen.getByLabelText(/^Senha$/i), {
      target: { value: 'senha123' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Acessar plataforma/i }));

    expect(await screen.findByRole('heading', { name: /Painel do Personal/i })).toBeInTheDocument();
    expect(screen.queryByText(/Modo Demo/i)).not.toBeInTheDocument();
  });

  it('exibe onboarding do Personal (perfil, planos/Pix, diretório e passo de instalar PWA com aviso do Brave)', async () => {
    vi.spyOn(dataService, 'getSessionUser').mockResolvedValue({
      id: 'trainer-new',
      role: 'personal',
      fullName: 'Novo Personal',
      email: 'novo@personal.com',
      trainerOnboardingCompleted: false,
      cpfRegistered: false,
    });
    vi.spyOn(dataService, 'listStudents').mockResolvedValue([]);
    vi.spyOn(dataService, 'listExercises').mockResolvedValue([]);
    vi.spyOn(dataService, 'listWorkoutPlans').mockResolvedValue([]);
    vi.spyOn(dataService, 'listCheckins').mockResolvedValue([]);
    vi.spyOn(dataService, 'listAssessments').mockResolvedValue([]);
    vi.spyOn(dataService, 'listPayments').mockResolvedValue([]);
    vi.spyOn(dataService, 'listTrainingRequests').mockResolvedValue([]);
    vi.spyOn(dataService, 'completeTrainerOnboarding').mockResolvedValue();

    renderAt('/app/personal');

    expect(
      await screen.findByText(/Bem-vindo\(a\) ao FOC Forma, Novo Personal/i)
    ).toBeInTheDocument();
    // Personal sem CPF (cadastro antigo): não pode pular, precisa de CREF válido e CPF
    expect(screen.queryByRole('button', { name: /Pular configuração inicial/i })).toBeNull();
    const next = screen.getByRole('button', { name: /Continuar para especialidades e Pix/i });
    fireEvent.click(next);
    expect(
      await screen.findByText(/CREF inválido, use o formato 012345-G\/UF/i)
    ).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/Registro CREF/i), { target: { value: '012345-G/SP' } });
    fireEvent.change(screen.getByLabelText(/^CPF$/i), { target: { value: '111.111.111-11' } });
    fireEvent.click(next);
    expect(await screen.findByText(/Informe um CPF válido/i)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/^CPF$/i), { target: { value: '529.982.247-25' } });
    fireEvent.click(screen.getByLabelText(/Autorizo o FOC Forma a tratar meu CPF/i));
    fireEvent.click(next);
    expect(screen.getByLabelText(/Chave Pix padrão/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Continuar para local e busca/i }));
    expect(screen.getByText(/Aparecer no diretório "Encontre seu personal"/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Salvar e ir para instalar app/i }));
    expect(await screen.findByText(/Instale o FOC Forma no seu dispositivo/i)).toBeInTheDocument();
    expect(screen.getByText(/Usando Brave no Android\?/i)).toBeInTheDocument();
    expect(screen.getByText(/Adicionar à Tela de Início/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Já instalei/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Pular por agora/i })).toBeInTheDocument();
  });

  it('exibe página de convite único /convite/:token com personal identificado e e-mail travado', async () => {
    vi.spyOn(dataService, 'getStudentInvite').mockResolvedValue({
      studentId: 'st-inv-1',
      studentName: 'João Convidado',
      studentEmail: 'joao@exemplo.com',
      goal: 'Hipertrofia',
      planName: 'Presencial 3x/semana',
      inviteStatus: 'pendente',
      trainerId: 'trainer-1',
      trainerName: 'Samuel Personal',
      trainerCref: '012345-G/SP',
      trainerCity: 'São Paulo - SP',
      trainerSpecialties: ['Hipertrofia', 'Avaliação Física'],
    });
    vi.spyOn(dataService, 'acceptStudentInviteSignUp').mockResolvedValue({
      user: null,
      emailConfirmationRequired: true,
    });

    renderAt('/app/convite/tok-abc123');

    expect(
      await screen.findByText(/Samuel Personal convidou você para treinar no FOC Forma/i)
    ).toBeInTheDocument();
    const emailInput = screen.getByLabelText(/E-mail vinculado ao convite/i);
    expect(emailInput).toHaveValue('joao@exemplo.com');
    expect(emailInput).toHaveAttribute('readonly');

    fireEvent.change(screen.getByLabelText(/Crie sua senha/i), {
      target: { value: 'senha123' },
    });
    fireEvent.change(screen.getByLabelText(/Confirme sua senha/i), {
      target: { value: 'senha123' },
    });
    fireEvent.change(screen.getByLabelText(/^CPF$/i), { target: { value: '529.982.247-25' } });
    fireEvent.click(screen.getByLabelText(/Autorizo o FOC Forma a tratar meu CPF/i));
    fireEvent.click(screen.getByRole('button', { name: /Aceitar convite e criar acesso/i }));

    expect(
      await screen.findByText(/Confirme seu e-mail para liberar o onboarding/i)
    ).toBeInTheDocument();
    expect(dataService.acceptStudentInviteSignUp).toHaveBeenCalledWith(
      expect.objectContaining({ cpf: '52998224725', cpfConsent: true })
    );
  });

  it('bloqueia o painel do personal sem assinatura ativa e mostra o paywall com teste grátis', async () => {
    vi.spyOn(dataService, 'getSessionUser').mockResolvedValue({
      id: 'trainer-unpaid',
      role: 'personal',
      fullName: 'Personal Sem Assinatura',
      email: 'semassinatura@personal.com',
      trainerOnboardingCompleted: true,
    });
    vi.spyOn(dataService, 'getMySubscriptionStatus').mockResolvedValue({
      isExempt: false,
      hasAccess: false,
      status: 'sem_assinatura',
      planCode: 'personal_ilimitado',
      monthlyAmountCents: 3990,
    });

    renderAt('/app/personal/alunos');

    expect(
      await screen.findByText(/Ative sua assinatura para liberar o painel do personal/i)
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Começar 7 dias grátis/i })).toBeInTheDocument();
    expect(
      screen.queryByRole('heading', { name: /^Painel do Personal$/i })
    ).not.toBeInTheDocument();
  });

  it('isenta o dono (samuel@focsmart.com.br) do paywall sem consultar a assinatura', async () => {
    const statusSpy = vi.spyOn(dataService, 'getMySubscriptionStatus');
    vi.spyOn(dataService, 'getSessionUser').mockResolvedValue({
      id: 'owner-1',
      role: 'personal',
      fullName: 'Samuel Cassaneli',
      email: 'samuel@focsmart.com.br',
      trainerOnboardingCompleted: true,
    });
    vi.spyOn(dataService, 'listStudents').mockResolvedValue([]);
    vi.spyOn(dataService, 'listExercises').mockResolvedValue([]);
    vi.spyOn(dataService, 'listWorkoutPlans').mockResolvedValue([]);
    vi.spyOn(dataService, 'listCheckins').mockResolvedValue([]);
    vi.spyOn(dataService, 'listAssessments').mockResolvedValue([]);
    vi.spyOn(dataService, 'listPayments').mockResolvedValue([]);
    vi.spyOn(dataService, 'listTrainingRequests').mockResolvedValue([]);

    renderAt('/app/personal');

    expect(await screen.findByRole('heading', { name: /Painel do Personal/i })).toBeInTheDocument();
    expect(screen.queryByText(/Ative sua assinatura/i)).not.toBeInTheDocument();
    expect(statusSpy).not.toHaveBeenCalled();
  });

  it('personal cortesia nunca vê paywall nem é levado ao Mercado Pago', async () => {
    vi.spyOn(dataService, 'getSessionUser').mockResolvedValue({
      id: 'cunhado-1',
      role: 'personal',
      fullName: 'Personal Cortesia',
      email: 'cortesia@personal.com',
      trainerOnboardingCompleted: true,
      cpfRegistered: true,
    });
    vi.spyOn(dataService, 'getMySubscriptionStatus').mockResolvedValue({
      isExempt: false,
      hasAccess: true,
      status: 'cortesia',
      planCode: 'cortesia_admin',
      monthlyAmountCents: 0,
    });
    const checkout = vi.spyOn(dataService, 'startTrainerCheckout');
    const manage = vi.spyOn(dataService, 'getManagePaymentUrl');
    vi.spyOn(dataService, 'listMyInvoices').mockResolvedValue([]);
    vi.spyOn(dataService, 'listStudents').mockResolvedValue([]);
    vi.spyOn(dataService, 'listExercises').mockResolvedValue([]);
    vi.spyOn(dataService, 'listWorkoutPlans').mockResolvedValue([]);
    vi.spyOn(dataService, 'listCheckins').mockResolvedValue([]);
    vi.spyOn(dataService, 'listAssessments').mockResolvedValue([]);
    vi.spyOn(dataService, 'listPayments').mockResolvedValue([]);
    vi.spyOn(dataService, 'listTrainingRequests').mockResolvedValue([]);

    renderAt('/app/personal/alunos');
    expect(await screen.findAllByText(/Alunos/i)).not.toHaveLength(0);
    expect(screen.queryByText(/Ative sua assinatura/i)).not.toBeInTheDocument();

    renderAt('/app/personal/assinatura');
    expect(await screen.findByText(/Sua conta é cortesia/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Trocar cartão/i })).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /dias grátis|Assinar por/i })
    ).not.toBeInTheDocument();
    expect(checkout).not.toHaveBeenCalled();
    expect(manage).not.toHaveBeenCalled();
  });

  it('/assinar com CPF inválido mostra "CPF inválido" na hora, sem erro técnico do banco', async () => {
    renderAt('/assinar');
    fireEvent.change(await screen.findByLabelText(/Nome completo/i), {
      target: { value: 'Personal Teste' },
    });
    fireEvent.change(screen.getByLabelText(/^CREF$/i), { target: { value: '012345-G/SP' } });
    fireEvent.change(screen.getByLabelText(/WhatsApp/i), { target: { value: '11999990000' } });
    fireEvent.change(screen.getByLabelText(/E-mail profissional/i), {
      target: { value: 'p@exemplo.com' },
    });
    const cpf = screen.getByLabelText(/^CPF$/i);
    fireEvent.change(cpf, { target: { value: '123.456.789-00' } });
    // Erro aparece no campo assim que os 11 dígitos estão errados
    expect(screen.getByText('CPF inválido, confira os números.')).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText(/Autorizo o FOC Forma a tratar meu CPF/i));
    fireEvent.change(screen.getByLabelText(/Crie sua senha/i), { target: { value: 'senha12345' } });
    fireEvent.submit(cpf.closest('form')!);
    const alerts = await screen.findAllByRole('alert');
    expect(alerts.some((a) => a.textContent?.includes('CPF inválido, confira os números.'))).toBe(
      true
    );
    expect(screen.queryByText(/Database error/i)).not.toBeInTheDocument();
  });

  it('/assinar: telefone só aceita dígitos, barra número incompleto e aceita 11 dígitos', async () => {
    const signUpSpy = vi.spyOn(dataService, 'signUpPersonal').mockResolvedValue({
      user: null,
      emailConfirmationRequired: true,
    } as Awaited<ReturnType<typeof dataService.signUpPersonal>>);
    renderAt('/assinar');
    fireEvent.change(await screen.findByLabelText(/Nome completo/i), {
      target: { value: 'Personal Teste' },
    });
    fireEvent.change(screen.getByLabelText(/^CREF$/i), { target: { value: '012345-G/SP' } });
    fireEvent.change(screen.getByLabelText(/E-mail profissional/i), {
      target: { value: 'p@exemplo.com' },
    });
    fireEvent.change(screen.getByLabelText(/^CPF$/i), { target: { value: '529.982.247-25' } });
    fireEvent.click(screen.getByLabelText(/Autorizo o FOC Forma a tratar meu CPF/i));
    fireEvent.change(screen.getByLabelText(/Crie sua senha/i), { target: { value: 'senha12345' } });

    const phone = screen.getByLabelText(/WhatsApp/i) as HTMLInputElement;
    expect(phone.type).toBe('tel');
    // Letras digitadas ou coladas não entram
    fireEvent.change(phone, { target: { value: 'abcd' } });
    expect(phone.value).toBe('');
    fireEvent.change(phone, { target: { value: '11a9b9c99' } });
    expect(phone.value).toBe('(11) 9999');

    // Só 4 números: bloqueia o envio com erro claro
    fireEvent.change(phone, { target: { value: '1234' } });
    expect(phone.value).toBe('(12) 34');
    fireEvent.submit(phone.closest('form')!);
    const alerts = await screen.findAllByRole('alert');
    expect(
      alerts.some((a) => a.textContent?.includes('Digite o DDD + número com 10 ou 11 dígitos.'))
    ).toBe(true);
    expect(signUpSpy).not.toHaveBeenCalled();

    // 11 dígitos: máscara completa e o cadastro segue
    fireEvent.change(phone, { target: { value: '11987654321xyz9' } });
    expect(phone.value).toBe('(11) 98765-4321');
    fireEvent.submit(phone.closest('form')!);
    await vi.waitFor(() => expect(signUpSpy).toHaveBeenCalled());
    expect(signUpSpy.mock.calls[0][0]).toMatchObject({ phone: '(11) 98765-4321' });
  });

  it('cadastro grátis do aluno exige CPF válido e consentimento antes de criar a conta', async () => {
    const signUpSpy = vi.spyOn(dataService, 'signUpStudentFree').mockResolvedValue({
      user: null,
      emailConfirmationRequired: true,
    });

    renderAt('/app/cadastro');

    fireEvent.change(await screen.findByLabelText(/Nome completo/i), {
      target: { value: 'Ana Aluna' },
    });
    fireEvent.change(screen.getByLabelText(/^E-mail$/i), { target: { value: 'ana@exemplo.com' } });
    fireEvent.change(screen.getByLabelText(/Crie sua senha/i), { target: { value: 'senha1234' } });
    fireEvent.change(screen.getByLabelText(/Confirme sua senha/i), {
      target: { value: 'senha1234' },
    });
    fireEvent.change(screen.getByLabelText(/^CPF$/i), { target: { value: '111.111.111-11' } });
    expect(screen.getByText(/CPF inválido/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/^CPF$/i), { target: { value: '529.982.247-25' } });
    fireEvent.click(screen.getByLabelText(/Autorizo o FOC Forma a tratar meu CPF/i));
    fireEvent.click(screen.getByRole('button', { name: /Criar conta grátis/i }));

    expect(await screen.findByText(/Confirme seu e-mail para ativar a conta/i)).toBeInTheDocument();
    expect(signUpSpy).toHaveBeenCalledWith(
      expect.objectContaining({ cpf: '52998224725', cpfConsent: true, email: 'ana@exemplo.com' })
    );
  });

  it('exibe diretório público Encontre seu personal em /personais e perfil /p/:slug com Quero treinar com ele', async () => {
    const trainer = {
      id: 'trainer-1',
      fullName: 'Samuel Personal',
      cref: '012345-G/SP',
      phone: '11999990000',
      publicSlug: 'samuel-personal',
      bio: 'Especialista em hipertrofia e acompanhamento presencial e online.',
      specialties: ['Hipertrofia', 'Emagrecimento'],
      city: 'São Paulo, SP',
      instagram: 'samuelpersonal',
      serviceMode: 'hibrido' as const,
      monthlyPriceCents: 25000,
      discoverableInDirectory: true,
      ratingAvg: 4.9,
      ratingCount: 12,
    };

    vi.spyOn(dataService, 'listPublicTrainers').mockResolvedValue([trainer]);
    vi.spyOn(dataService, 'getPublicTrainerProfile').mockResolvedValue(trainer);
    vi.spyOn(dataService, 'listPublicTrainerReviews').mockResolvedValue([
      {
        id: 'rev-1',
        studentName: 'Ana Clara',
        rating: 5,
        comment: 'Excelente acompanhamento!',
        createdAt: '2026-12-01T10:00:00Z',
      },
    ]);

    renderAt('/app/personais');

    expect(
      await screen.findByRole('heading', { name: /Encontre seu personal trainer/i })
    ).toBeInTheDocument();
    expect(await screen.findByText(/Samuel Personal/i)).toBeInTheDocument();
    expect(screen.getByText(/R\$\s*250\/mês/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Ver perfil e solicitar treino/i })).toHaveAttribute(
      'href',
      '/app/p/samuel-personal'
    );
  });

  it('exibe perfil público em /p/:slug com avaliações e formulário Quero treinar com ele', async () => {
    vi.spyOn(dataService, 'getPublicTrainerProfile').mockResolvedValue({
      id: 'trainer-1',
      fullName: 'Samuel Personal',
      cref: '012345-G/SP',
      phone: '11999990000',
      publicSlug: 'samuel-personal',
      bio: 'Especialista em hipertrofia e acompanhamento presencial e online.',
      specialties: ['Hipertrofia', 'Emagrecimento'],
      city: 'São Paulo, SP',
      instagram: 'samuelpersonal',
      serviceMode: 'hibrido',
      monthlyPriceCents: null,
      discoverableInDirectory: true,
      ratingAvg: 5,
      ratingCount: 3,
    });
    vi.spyOn(dataService, 'listPublicTrainerReviews').mockResolvedValue([]);
    vi.spyOn(dataService, 'submitTrainingRequest').mockResolvedValue('req-1');

    renderAt('/app/p/samuel-personal');

    expect(await screen.findByRole('heading', { name: /Samuel Personal/i })).toBeInTheDocument();
    expect(screen.getByText(/Sob consulta/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Quero treinar com ele/i }));
    expect(
      await screen.findByText(/Solicitar acompanhamento com Samuel Personal/i)
    ).toBeInTheDocument();
  });

  it('autentica aluno com onboarding/LGPD pendente e exibe o wizard de onboarding completo', async () => {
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
        inviteStatus: 'ativo',
        onboardingCompleted: false,
        lgpdHealthConsent: false,
        lgpdPhotoConsent: false,
        createdAt: '2026-12-09T10:00:00Z',
      },
    ]);
    vi.spyOn(dataService, 'listExercises').mockResolvedValue([]);
    vi.spyOn(dataService, 'listWorkoutPlans').mockResolvedValue([]);
    vi.spyOn(dataService, 'listCheckins').mockResolvedValue([]);
    vi.spyOn(dataService, 'getMyTrainerSummary').mockResolvedValue({
      id: 'trainer-1',
      fullName: 'Samuel Personal',
      cref: '012345-G/SP',
      city: 'São Paulo - SP',
      specialties: ['Hipertrofia'],
    });

    renderAt('/app/entrar');
    fireEvent.change(await screen.findByLabelText(/E-mail/i), {
      target: { value: 'aluno@real.com' },
    });
    fireEvent.change(screen.getByLabelText(/^Senha$/i), {
      target: { value: 'senha123' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Acessar plataforma/i }));

    expect(await screen.findByText(/Seu perfil de treino/i)).toBeInTheDocument();
    expect(await screen.findByText(/Samuel Personal/i)).toBeInTheDocument();
    expect(
      await screen.findByText(/Termo de Consentimento LGPD — Dados de Saúde/i)
    ).toBeInTheDocument();
  });

  it('orienta aluno sem personal vinculado a escolher um profissional em /personais', async () => {
    vi.spyOn(dataService, 'getSessionUser').mockResolvedValue({
      id: 'student-orphan',
      role: 'aluno',
      fullName: 'Aluno Sem Personal',
      email: 'orfao@real.com',
      birthDate: '1990-05-20',
      sex: 'M',
    });
    vi.spyOn(dataService, 'listStudents').mockResolvedValue([]);
    vi.spyOn(dataService, 'listExercises').mockResolvedValue([]);
    vi.spyOn(dataService, 'listWorkoutPlans').mockResolvedValue([]);
    vi.spyOn(dataService, 'listCheckins').mockResolvedValue([]);

    renderAt('/app/aluno');

    expect(
      await screen.findByText(/Você ainda não está vinculado a um personal trainer/i)
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Encontre seu personal trainer/i })).toHaveAttribute(
      'href',
      '/app/personais'
    );
  });

  it('mostra orientação clara ao acessar Avaliações sem aluno vinculado', async () => {
    vi.spyOn(dataService, 'getSessionUser').mockResolvedValue({
      id: 'trainer-1',
      role: 'personal',
      fullName: 'Personal Real',
      email: 'personal@real.com',
    });
    vi.spyOn(dataService, 'listStudents').mockResolvedValue([]);

    renderAt('/app/personal/avaliacoes');
    expect(await screen.findByText(/Nenhum aluno vinculado para avaliar/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Cadastrar primeiro aluno/i })).toHaveAttribute(
      'href',
      '/app/personal/alunos?novo=1'
    );
  });

  it('disponibiliza catálogo expandido com pelo menos 40 exercícios em português', () => {
    expect(BASE_EXERCISES_CATALOG.length).toBeGreaterThanOrEqual(40);
    const ids = new Set(BASE_EXERCISES_CATALOG.map((item) => item.id));
    expect(ids.size).toBe(BASE_EXERCISES_CATALOG.length);
  });

  it('bloqueia acesso a /admin para usuários não autenticados e para personal trainer', async () => {
    // 1. Não autenticado -> /entrar
    const { unmount } = renderAt('/app/admin');
    expect(await screen.findByText(/Entrar no FOC Forma/i)).toBeInTheDocument();
    unmount();

    // 2. Personal -> redireciona para /personal (não vê Painel do Dono)
    vi.spyOn(dataService, 'getSessionUser').mockResolvedValue({
      id: 'trainer-1',
      role: 'personal',
      fullName: 'Personal Comum',
      email: 'personal@real.com',
      trainerOnboardingCompleted: true,
    });
    vi.spyOn(dataService, 'listStudents').mockResolvedValue([]);
    vi.spyOn(dataService, 'listExercises').mockResolvedValue([]);
    vi.spyOn(dataService, 'listWorkoutPlans').mockResolvedValue([]);
    vi.spyOn(dataService, 'listCheckins').mockResolvedValue([]);
    vi.spyOn(dataService, 'listAssessments').mockResolvedValue([]);
    vi.spyOn(dataService, 'listPayments').mockResolvedValue([]);
    vi.spyOn(dataService, 'listTrainingRequests').mockResolvedValue([]);

    const overviewSpy = vi.spyOn(dataService, 'getAdminOverview');
    const { unmount: unmountTrainer } = renderAt('/app/admin');
    expect(await screen.findByRole('heading', { name: /Painel do Personal/i })).toBeInTheDocument();
    expect(screen.queryByText(/Painel do Dono/i)).not.toBeInTheDocument();
    unmountTrainer();

    // 3. Aluno -> redireciona para /aluno (não vê Painel do Dono)
    vi.spyOn(dataService, 'getSessionUser').mockResolvedValue({
      id: 'student-1',
      role: 'aluno',
      fullName: 'Aluno Comum',
      email: 'aluno@real.com',
    });
    renderAt('/app/admin');
    expect(
      await screen.findByText(/escolher um profissional|Encontre seu personal|Meu Treino/i)
    ).toBeInTheDocument();
    expect(screen.queryByText(/Painel do Dono/i)).not.toBeInTheDocument();
    expect(overviewSpy).not.toHaveBeenCalled();
  });

  it('libera /admin somente para role admin com KPIs, Financeiro, Usuários (detalhes) e Logs de suporte', async () => {
    vi.spyOn(dataService, 'getSessionUser').mockResolvedValue({
      id: 'adm-1',
      role: 'admin',
      fullName: 'Dono FOC Forma',
      email: 'dono@focsmart.com.br',
    });
    vi.spyOn(dataService, 'getAdminOverview').mockResolvedValue({
      profiles: [
        {
          id: 'adm-1',
          role: 'admin',
          fullName: 'Dono FOC Forma',
          email: 'dono@focsmart.com.br',
          createdAt: '2026-11-01T10:00:00Z',
        },
        {
          id: 'tr-1',
          role: 'personal',
          fullName: 'Personal Silva',
          email: 'silva@personal.com',
          cref: '123456-G/SP',
          trainerOnboardingCompleted: true,
          createdAt: '2026-12-01T10:00:00Z',
        },
      ],
      students: [
        {
          id: 'st-1',
          trainerId: 'tr-1',
          fullName: 'Carla Aluna',
          email: 'carla@aluno.com',
          phone: '11999990000',
          birthDate: '1995-05-05',
          sex: 'F',
          status: 'ativo',
          planName: 'Online',
          frequencyPerWeek: 3,
          goal: 'Emagrecimento',
          nextAssessmentDue: '2027-01-10',
          inviteStatus: 'pendente',
          lgpdHealthConsent: false,
          lgpdPhotoConsent: false,
          createdAt: '2026-12-05T10:00:00Z',
        },
      ],
      payments: [
        {
          id: 'pay-1',
          trainerId: 'tr-1',
          studentId: 'st-1',
          referenceMonth: '2026-12',
          description: 'Mensalidade Dezembro',
          amountCents: 25000,
          dueDate: '2026-12-05',
          status: 'pago',
          createdAt: '2026-12-01T10:00:00Z',
        },
      ],
      subscriptions: [],
      logs: [
        {
          id: 'log-1',
          userId: 'tr-1',
          userEmail: 'silva@personal.com',
          userName: 'Personal Silva',
          userRole: 'personal',
          eventType: 'convite',
          action: 'Convite criado para Carla Aluna',
          details: { studentEmail: 'carla@aluno.com' },
          createdAt: '2026-12-05T10:05:00Z',
        },
      ],
      invoices: [],
      missingTables: [],
    });

    renderAt('/app/admin');

    expect(await screen.findByRole('heading', { name: /Painel do Dono/i })).toBeInTheDocument();
    // Dono também ativa push neste dispositivo (cartão de notificações no painel)
    expect(screen.getByRole('heading', { name: /Notificações/i })).toBeInTheDocument();
    expect(screen.getByText(/Receita B2B de Assinaturas de Personais/i)).toBeInTheDocument();

    // Aba Usuários + Detalhes p/ suporte
    fireEvent.click(screen.getByRole('tab', { name: /Usuários e Suporte/i }));
    expect(await screen.findByText(/Carla Aluna/i)).toBeInTheDocument();
    const detailBtns = screen.getAllByRole('button', { name: /Detalhes/i });
    fireEvent.click(detailBtns[0]);
    expect(await screen.findByText(/Identificação e vínculo/i)).toBeInTheDocument();

    // Aba Logs de Atividade
    fireEvent.click(screen.getByRole('tab', { name: /Logs de Atividade/i }));
    expect(await screen.findByText(/Convite criado para Carla Aluna/i)).toBeInTheDocument();
  });

  it('login com e-mail não confirmado explica o motivo e reenvia a confirmação', async () => {
    vi.spyOn(dataService, 'signIn').mockRejectedValue(
      new Error(
        'Confirme seu e-mail antes de entrar. Abra o link que enviamos para a sua caixa de entrada.'
      )
    );
    const resend = vi.spyOn(dataService, 'resendConfirmationEmail').mockResolvedValue();
    renderAt('/app/entrar');
    fireEvent.change(await screen.findByLabelText(/E-mail/i), {
      target: { value: 'novo@exemplo.com' },
    });
    fireEvent.change(screen.getByLabelText(/^Senha$/i), { target: { value: 'senha12345' } });
    fireEvent.click(screen.getByRole('button', { name: /Acessar plataforma/i }));
    expect(await screen.findByText(/Confirme seu e-mail antes de entrar/i)).toBeInTheDocument();
    expect(screen.queryByText(/senha inválidos/i)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Reenviar e-mail de confirmação/i }));
    expect(await screen.findByText(/Enviamos um novo link de confirmação/i)).toBeInTheDocument();
    expect(resend).toHaveBeenCalledWith('novo@exemplo.com');
  });

  it('aluno sem personal vê o convite do e-mail dele e só é vinculado ao aceitar', async () => {
    vi.spyOn(dataService, 'getSessionUser').mockResolvedValue({
      id: 'al-9',
      role: 'aluno',
      fullName: 'Aluno Novo',
      email: 'novo@aluno.com',
      birthDate: '2001-07-02',
      sex: 'F',
    });
    const listStudents = vi.spyOn(dataService, 'listStudents').mockResolvedValue([]);
    vi.spyOn(dataService, 'listExercises').mockResolvedValue([]);
    vi.spyOn(dataService, 'listWorkoutPlans').mockResolvedValue([]);
    vi.spyOn(dataService, 'listCheckins').mockResolvedValue([]);
    vi.spyOn(dataService, 'listMyPendingInvites').mockResolvedValue([
      {
        studentId: 'st-9',
        inviteToken: 'tok-9',
        trainerName: 'Personal Silva',
        trainerCity: 'Niterói',
      },
    ]);
    const accept = vi.spyOn(dataService, 'acceptMyInvite').mockResolvedValue('st-9');

    renderAt('/app/aluno');
    expect(await screen.findByText(/Personal Silva/)).toBeInTheDocument();
    expect(accept).not.toHaveBeenCalled();
    const calls = listStudents.mock.calls.length;
    fireEvent.click(screen.getByRole('button', { name: /Aceitar convite/i }));
    await vi.waitFor(() =>
      expect(accept).toHaveBeenCalledWith(expect.objectContaining({ id: 'al-9' }), 'tok-9')
    );
    await vi.waitFor(() => expect(listStudents.mock.calls.length).toBeGreaterThan(calls));
  });

  it('M14: personal sem internet e sem status em cache não é bloqueado pelo paywall', async () => {
    vi.spyOn(dataService, 'getSessionUser').mockResolvedValue({
      id: 'tr-off',
      role: 'personal',
      fullName: 'Personal Offline',
      email: 'off@personal.com',
      trainerOnboardingCompleted: true,
      cpfRegistered: true,
    });
    const offline = new Error('Sem conexão com a internet.');
    offline.name = 'OfflineError';
    vi.spyOn(dataService, 'getMySubscriptionStatus').mockRejectedValue(offline);
    for (const fn of [
      'listStudents',
      'listExercises',
      'listWorkoutPlans',
      'listCheckins',
      'listAssessments',
      'listPayments',
      'listTrainingRequests',
    ] as const) {
      vi.spyOn(dataService, fn).mockResolvedValue([]);
    }
    renderAt('/app/personal');
    expect(
      await screen.findByRole('heading', { name: /^Painel do Personal$/i })
    ).toBeInTheDocument();
    expect(screen.queryByText(/Ative sua assinatura/i)).not.toBeInTheDocument();
  });

  it('M20: desmarcar o exercício concluído grava concluído=falso e zera as séries', async () => {
    const aluno = {
      id: 'al-1',
      role: 'aluno' as const,
      fullName: 'Aluno',
      email: 'a@x.com',
      studentRecordId: 'st-1',
    };
    vi.spyOn(dataService, 'getSessionUser').mockResolvedValue(aluno);
    vi.spyOn(dataService, 'listStudents').mockResolvedValue([
      {
        id: 'st-1',
        trainerId: 'tr-1',
        userId: 'al-1',
        fullName: 'Aluno',
        email: 'a@x.com',
        phone: '',
        birthDate: '2000-01-01',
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
      },
    ]);
    vi.spyOn(dataService, 'listExercises').mockResolvedValue([
      {
        id: 'ex-1',
        namePt: 'Supino Reto',
        muscleGroup: 'Peito',
        secondaryMuscles: [],
        equipment: 'Barra',
        mediaType: 'svg_fallback',
        stepsPt: [],
        commonMistakesPt: [],
        animationPattern: 'press',
        isCustomUpload: false,
      },
    ]);
    vi.spyOn(dataService, 'listWorkoutPlans').mockResolvedValue([
      {
        id: 'pl-1',
        trainerId: 'tr-1',
        studentId: 'st-1',
        title: 'Ficha',
        objective: '',
        active: true,
        startsAt: '2026-12-01',
        days: [
          {
            id: 'd-1',
            code: 'A',
            name: 'Peito',
            weekdayHint: '',
            sortOrder: 0,
            exercises: [
              {
                id: 'we-1',
                exerciseId: 'ex-1',
                sortOrder: 0,
                sets: 3,
                reps: '12',
                loadKg: 20,
                restSeconds: 60,
              },
            ],
          },
        ],
      },
    ]);
    const { todayIsoLocal } = await import('./lib/dates');
    vi.spyOn(dataService, 'listCheckins').mockResolvedValue([
      {
        id: 'c-1',
        studentId: 'st-1',
        workoutDayId: 'd-1',
        workoutExerciseId: 'we-1',
        exerciseId: 'ex-1',
        performedDate: todayIsoLocal(),
        completed: true,
        actualLoadKg: 20,
        actualReps: '3x12',
        setsCompleted: 3,
        createdAt: 'x',
      },
    ]);
    const upsert = vi
      .spyOn(dataService, 'upsertCheckin')
      .mockImplementation(async (_a, i) => ({ ...i, id: 'c-1', createdAt: 'x' }));
    renderAt('/app/aluno');
    fireEvent.click(await screen.findByRole('button', { name: /^Continuar$/ }));
    fireEvent.click(await screen.findByRole('button', { name: /^Detalhes$/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Desmarcar todas as séries' }));
    await vi.waitFor(() =>
      expect(upsert).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ completed: false, setsCompleted: 0 })
      )
    );
  });

  it('esqueci minha senha: envia o link de redefinição a partir da tela de entrar', async () => {
    const reset = vi.spyOn(dataService, 'sendPasswordReset').mockResolvedValue();
    renderAt('/app/entrar');

    fireEvent.click(await screen.findByRole('button', { name: /Esqueci minha senha/i }));
    expect(screen.queryByLabelText(/^Senha$/i)).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/E-mail/i), { target: { value: 'aluno@exemplo.com' } });
    fireEvent.click(screen.getByRole('button', { name: /Enviar link de redefinição/i }));

    expect(await screen.findByText(/Se houver uma conta com este e-mail/i)).toBeInTheDocument();
    expect(reset).toHaveBeenCalledWith('aluno@exemplo.com');
  });

  it('redefinir senha: link válido permite criar a senha nova e volta para entrar', async () => {
    vi.spyOn(dataService, 'waitForPasswordRecovery').mockResolvedValue('ok');
    renderAt('/app/redefinir-senha');

    const nova = await screen.findByLabelText(/^Nova senha/i);
    fireEvent.change(nova, { target: { value: 'novaSenha123' } });
    fireEvent.change(screen.getByLabelText(/Confirme a nova senha/i), {
      target: { value: 'outraSenha123' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Salvar nova senha/i }));
    expect(await screen.findByText(/confirmação não confere/i)).toBeInTheDocument();

    const complete = vi.spyOn(dataService, 'completePasswordRecovery').mockResolvedValue();
    fireEvent.change(screen.getByLabelText(/Confirme a nova senha/i), {
      target: { value: 'novaSenha123' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Salvar nova senha/i }));
    expect(
      await screen.findByText(/Senha redefinida\. Entre com a nova senha/i)
    ).toBeInTheDocument();
    expect(complete).toHaveBeenCalledWith('novaSenha123', 'novaSenha123');
  });

  it('redefinir senha: link expirado ou usado mostra erro e oferece novo link', async () => {
    vi.spyOn(dataService, 'waitForPasswordRecovery').mockResolvedValue('invalido');
    const complete = vi.spyOn(dataService, 'completePasswordRecovery');
    renderAt('/app/redefinir-senha');

    expect(await screen.findByText(/inválido, já foi usado ou expirou/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Pedir novo link/i })).toBeInTheDocument();
    expect(screen.queryByLabelText(/^Nova senha/i)).not.toBeInTheDocument();
    expect(complete).not.toHaveBeenCalled();
  });

  it('alterar senha logado (aluno): exige senha atual e confirmação', async () => {
    vi.spyOn(dataService, 'getSessionUser').mockResolvedValue({
      id: 'aluno-1',
      role: 'aluno',
      fullName: 'Aluno Teste',
      email: 'aluno@exemplo.com',
      studentRecordId: 'st-1',
    });
    renderAt('/app/aluno/senha');

    fireEvent.change(await screen.findByLabelText(/Senha atual/i), {
      target: { value: 'antiga123' },
    });
    fireEvent.change(screen.getByLabelText(/^Nova senha/i), { target: { value: 'curta' } });
    fireEvent.change(screen.getByLabelText(/Confirme a nova senha/i), {
      target: { value: 'curta' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Salvar nova senha/i }));
    expect(await screen.findByText(/pelo menos 8 caracteres/i)).toBeInTheDocument();

    const change = vi.spyOn(dataService, 'changeMyPassword').mockResolvedValue();
    fireEvent.change(screen.getByLabelText(/^Nova senha/i), { target: { value: 'novaSenha123' } });
    fireEvent.change(screen.getByLabelText(/Confirme a nova senha/i), {
      target: { value: 'novaSenha123' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Salvar nova senha/i }));
    expect(await screen.findByText(/Use a nova senha no próximo acesso/i)).toBeInTheDocument();
    expect(change).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'aluno-1' }),
      'antiga123',
      'novaSenha123',
      'novaSenha123'
    );
  });

  describe('Ver como (admin, somente leitura)', () => {
    const admin = {
      id: 'adm-1',
      role: 'admin' as const,
      fullName: 'Dono FOC Forma',
      email: 'dono@focsmart.com.br',
    };
    const overview = {
      profiles: [
        { ...admin, createdAt: '2026-11-01T10:00:00Z' },
        {
          id: 'tr-1',
          role: 'personal' as const,
          fullName: 'Personal Silva',
          email: 'silva@personal.com',
          trainerOnboardingCompleted: true,
          createdAt: '2026-12-01T10:00:00Z',
        },
        {
          id: 'al-1',
          role: 'aluno' as const,
          fullName: 'Carla Aluna',
          email: 'carla@aluno.com',
          createdAt: '2026-12-05T10:00:00Z',
        },
      ],
      students: [
        {
          id: 'st-1',
          trainerId: 'tr-1',
          userId: 'al-1',
          fullName: 'Carla Aluna',
          email: 'carla@aluno.com',
          phone: '11999990000',
          birthDate: '1995-05-05',
          sex: 'F' as const,
          status: 'ativo' as const,
          planName: 'Online',
          frequencyPerWeek: 3,
          goal: 'Emagrecimento',
          nextAssessmentDue: '2027-01-10',
          inviteStatus: 'ativo' as const,
          lgpdHealthConsent: true,
          lgpdPhotoConsent: false,
          onboardingCompleted: true,
          createdAt: '2026-12-05T10:00:00Z',
        },
      ],
      payments: [],
      subscriptions: [],
      logs: [],
      invoices: [],
      missingTables: [],
    };

    beforeEach(() => {
      window.sessionStorage.clear();
      vi.spyOn(dataService, 'getSessionUser').mockResolvedValue(admin);
      vi.spyOn(dataService, 'getAdminOverview').mockResolvedValue(overview);
      vi.spyOn(dataService, 'listStudents').mockResolvedValue(overview.students);
      vi.spyOn(dataService, 'listExercises').mockResolvedValue([]);
      vi.spyOn(dataService, 'listWorkoutPlans').mockResolvedValue([]);
      vi.spyOn(dataService, 'listCheckins').mockResolvedValue([]);
      vi.spyOn(dataService, 'listAssessments').mockResolvedValue([]);
      vi.spyOn(dataService, 'listPayments').mockResolvedValue([]);
      vi.spyOn(dataService, 'listTrainingRequests').mockResolvedValue([]);
    });

    afterEach(() => {
      dataService.setViewAsReadOnly(false);
      window.sessionStorage.clear();
    });

    it('admin vê como um aluno específico, com banner e sem poder gravar, e volta ao admin', async () => {
      vi.spyOn(dataService, 'getViewAsUser').mockResolvedValue({
        id: 'al-1',
        role: 'aluno',
        fullName: 'Carla Aluna',
        email: 'carla@aluno.com',
        studentRecordId: 'st-1',
      });
      renderAt('/app/admin');

      fireEvent.change(await screen.findByLabelText(/^Papel$/i), { target: { value: 'aluno' } });
      fireEvent.change(screen.getByLabelText(/^Aluno$/i), { target: { value: 'al-1' } });
      fireEvent.click(screen.getByRole('button', { name: /^Ver como$/i }));

      expect(
        await screen.findByText(/Você está vendo como Aluno — modo de teste/i)
      ).toBeInTheDocument();
      expect(screen.getByText(/Carla Aluna/, { selector: 'span' })).toBeInTheDocument();
      expect(dataService.getViewAsUser).toHaveBeenCalledWith(
        expect.objectContaining({ role: 'admin' }),
        'al-1'
      );
      await expect(
        dataService.upsertCheckin(admin, {
          studentId: 'st-1',
          workoutDayId: 'd',
          workoutExerciseId: 'we',
          exerciseId: 'ex',
          performedDate: '2026-12-09',
          completed: true,
          actualLoadKg: 10,
          actualReps: '10',
        })
      ).rejects.toThrow(/somente leitura/i);

      fireEvent.click(within(screen.getByRole('navigation', { name: 'Navegação inferior' })).getByRole('button', { name: 'Mais' }));
      let menu = screen.getByRole('navigation', { name: 'Menu completo' });
      expect(within(menu).queryByRole('button', { name: 'Sair da conta' })).toBeNull();
      expect(within(menu).getByRole('status')).toHaveTextContent(/somente leitura/i);
      fireEvent.keyDown(window, { key: 'Escape' });
      expect(screen.queryByRole('navigation', { name: 'Menu completo' })).toBeNull();
      fireEvent.click(within(screen.getByRole('navigation', { name: 'Navegação inferior' })).getByRole('button', { name: 'Mais' }));
      menu = screen.getByRole('navigation', { name: 'Menu completo' });
      fireEvent.click(within(menu).getByRole('button', { name: 'Voltar ao admin' }));
      expect(await screen.findByRole('heading', { name: /Painel do Dono/i })).toBeInTheDocument();
      expect(screen.queryByText(/modo de teste/i)).not.toBeInTheDocument();
      expect(dataService.isViewAsReadOnly()).toBe(false);
    });

    it('admin vê como personal: painel do personal sem paywall e sem gravar', async () => {
      const subSpy = vi.spyOn(dataService, 'getMySubscriptionStatus');
      vi.spyOn(dataService, 'getViewAsUser').mockResolvedValue({
        id: 'tr-1',
        role: 'personal',
        fullName: 'Personal Silva',
        email: 'silva@personal.com',
        trainerOnboardingCompleted: true,
      });
      renderAt('/app/admin');

      fireEvent.change(await screen.findByLabelText(/^Personal$/i), { target: { value: 'tr-1' } });
      fireEvent.click(screen.getByRole('button', { name: /^Ver como$/i }));

      expect(
        await screen.findByText(/Você está vendo como Personal — modo de teste/i)
      ).toBeInTheDocument();
      expect(
        await screen.findByRole('heading', { name: /^Painel do Personal$/i })
      ).toBeInTheDocument();
      expect(screen.queryByText(/Ative sua assinatura/i)).not.toBeInTheDocument();
      expect(subSpy).not.toHaveBeenCalled();
      await expect(
        dataService.createStudent(
          { id: 'tr-1', role: 'personal', fullName: 'P', email: 'p@x.com' },
          {
            fullName: 'Novo',
            email: 'n@x.com',
            phone: '1',
            birthDate: '2000-01-01',
            sex: 'M',
            status: 'ativo',
            planName: 'x',
            frequencyPerWeek: 3,
            goal: 'x',
            nextAssessmentDue: '2027-01-01',
          }
        )
      ).rejects.toThrow(/somente leitura/i);
    });

    it('personal e aluno não veem o controle Ver como', async () => {
      vi.spyOn(dataService, 'getSessionUser').mockResolvedValue({
        id: 'tr-1',
        role: 'personal',
        fullName: 'Personal Silva',
        email: 'silva@personal.com',
        trainerOnboardingCompleted: true,
      });
      renderAt('/app/admin');
      expect(
        await screen.findByRole('heading', { name: /^Painel do Personal$/i })
      ).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /^Ver como$/i })).not.toBeInTheDocument();
      expect(screen.queryByText(/modo de teste/i)).not.toBeInTheDocument();
    });
  });

  describe('Pós-confirmação do personal: checkout automático do Mercado Pago', () => {
    const newTrainer = {
      id: 'tr-new',
      role: 'personal' as const,
      fullName: 'Personal Novo',
      email: 'novo@personal.com',
      trainerOnboardingCompleted: false,
      cpfRegistered: true,
    };
    const noAccess = {
      isExempt: false,
      hasAccess: false,
      status: 'sem_assinatura' as const,
      planCode: 'personal_ilimitado',
      monthlyAmountCents: 3990,
    };
    const originalLocation = window.location;

    beforeEach(() => {
      vi.spyOn(dataService, 'getSessionUser').mockResolvedValue(newTrainer);
      vi.spyOn(dataService, 'getMySubscriptionStatus').mockResolvedValue(noAccess);
      vi.spyOn(dataService, 'listMyInvoices').mockResolvedValue([]);
      Object.defineProperty(window, 'location', {
        configurable: true,
        value: { ...originalLocation, assign: vi.fn() },
      });
    });

    afterEach(() => {
      Object.defineProperty(window, 'location', { configurable: true, value: originalLocation });
    });

    it('confirmou o e-mail: abre o checkout do Mercado Pago sozinho', async () => {
      const checkout = vi.spyOn(dataService, 'startTrainerCheckout').mockResolvedValue({
        checkoutUrl: 'https://www.mercadopago.com.br/subscriptions/checkout?preapproval_id=abc',
      });
      renderAt('/app/personal/ativar');
      expect(await screen.findByText(/E-mail confirmado/i)).toBeInTheDocument();
      await vi.waitFor(() =>
        expect(window.location.assign).toHaveBeenCalledWith(
          'https://www.mercadopago.com.br/subscriptions/checkout?preapproval_id=abc'
        )
      );
      expect(checkout).toHaveBeenCalledTimes(1);
    });

    it('quem já tem acesso (cortesia/teste) vai direto ao painel, sem Mercado Pago', async () => {
      vi.spyOn(dataService, 'getMySubscriptionStatus').mockResolvedValue({
        ...noAccess,
        hasAccess: true,
        status: 'cortesia',
        planCode: 'cortesia_admin',
        monthlyAmountCents: 0,
      });
      const checkout = vi.spyOn(dataService, 'startTrainerCheckout');
      vi.spyOn(dataService, 'listStudents').mockResolvedValue([]);
      vi.spyOn(dataService, 'listExercises').mockResolvedValue([]);
      vi.spyOn(dataService, 'listWorkoutPlans').mockResolvedValue([]);
      vi.spyOn(dataService, 'listCheckins').mockResolvedValue([]);
      vi.spyOn(dataService, 'listAssessments').mockResolvedValue([]);
      vi.spyOn(dataService, 'listPayments').mockResolvedValue([]);
      vi.spyOn(dataService, 'listTrainingRequests').mockResolvedValue([]);
      renderAt('/app/personal/ativar');
      expect(await screen.findByText(/Bem-vindo\(a\) ao FOC Forma/i)).toBeInTheDocument();
      expect(checkout).not.toHaveBeenCalled();
      expect(window.location.assign).not.toHaveBeenCalled();
    });

    it('checkout não abriu: volta para Minha Assinatura com Tentar de novo, sem perder a conta', async () => {
      const checkout = vi
        .spyOn(dataService, 'startTrainerCheckout')
        .mockResolvedValueOnce({
          checkoutUrl: null,
          message:
            'O Mercado Pago não aceita pagar com o mesmo e-mail da conta que recebe. Use outra conta de e-mail.',
        })
        .mockResolvedValueOnce({ checkoutUrl: 'https://www.mercadopago.com.br/retry' });
      renderAt('/app/personal/ativar');

      // F2: mostra o motivo real, não a mensagem genérica
      expect(
        await screen.findByText(/não aceita pagar com o mesmo e-mail da conta que recebe/i)
      ).toBeInTheDocument();
      expect(screen.queryByText(/Não foi possível abrir o pagamento agora/i)).not.toBeInTheDocument();
      expect(screen.getByRole('heading', { name: /Minha Assinatura/i })).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: /Tentar de novo/i }));
      await vi.waitFor(() =>
        expect(window.location.assign).toHaveBeenCalledWith('https://www.mercadopago.com.br/retry')
      );
      expect(checkout).toHaveBeenCalledTimes(2);
    });
  });
});
