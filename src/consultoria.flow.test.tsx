import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ToastProvider } from './components/ToastProvider';
import { AppRoutes } from './App';
import { dataService } from './services/dataService';
import { isoToLocalInput } from './domain/consultoria';
import type { Consultoria, Student, UserProfile } from './types/domain';

// Fluxo de consultoria agendada (foc-forma-consultoria.md) com um "banco" em memória que segue
// as mesmas regras das RPCs da migração 024 (status, dono, link https).

const ALUNO: UserProfile = {
  id: 'al-1',
  role: 'aluno',
  fullName: 'Ana Souza',
  email: 'ana@x.com',
  birthDate: '1998-03-10',
  sex: 'F',
};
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
  userId: 'al-2',
  fullName: 'Bruno Aluno',
  email: 'bruno@x.com',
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
};

let db: Consultoria[] = [];
let students: Student[] = [];
let seq = 0;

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

function setupFakeBackend() {
  vi.spyOn(dataService, 'isSupabaseReady').mockReturnValue(true);
  vi.spyOn(dataService, 'getMySubscriptionStatus').mockResolvedValue({
    isExempt: false,
    hasAccess: true,
    status: 'ativo',
    planCode: 'personal_ilimitado',
    monthlyAmountCents: 3990,
  });
  vi.spyOn(dataService, 'getPublicTrainerProfile').mockResolvedValue({
    id: 'tr-1',
    fullName: 'Paula Lima',
    publicSlug: 'paula',
    specialties: [],
    serviceMode: 'hibrido',
    monthlyPriceCents: null,
    discoverableInDirectory: true,
    ratingAvg: 0,
    ratingCount: 0,
  });
  vi.spyOn(dataService, 'listPublicTrainerReviews').mockResolvedValue([]);
  vi.spyOn(dataService, 'getMyTrainerSummary').mockResolvedValue(null);
  vi.spyOn(dataService, 'listStudents').mockImplementation(async () => students);
  vi.spyOn(dataService, 'listExercises').mockResolvedValue([]);
  vi.spyOn(dataService, 'listWorkoutTemplates').mockResolvedValue([]);
  vi.spyOn(dataService, 'listWorkoutPlans').mockResolvedValue([]);
  vi.spyOn(dataService, 'listCheckins').mockResolvedValue([]);
  vi.spyOn(dataService, 'notifyConsultoria').mockResolvedValue(undefined);

  // RLS: cada um só vê as próprias
  vi.spyOn(dataService, 'listConsultorias').mockImplementation(async (actor) =>
    db.filter((c) => (actor.role === 'personal' ? c.personalId : c.alunoId) === actor.id)
  );
  vi.spyOn(dataService, 'solicitarConsultoria').mockImplementation(async (actor, input) => {
    const id = `c-${++seq}`;
    db.push({
      id,
      personalId: input.personalId,
      alunoId: actor.id,
      alunoNome: actor.fullName,
      alunoEmail: actor.email,
      personalNome: 'Paula Lima',
      dataHora: input.dataHora,
      duracaoMin: 30,
      modo: input.modo,
      status: 'solicitada',
      objetivo: input.objetivo,
      criadoPor: 'aluno',
      createdAt: new Date().toISOString(),
    });
    return id;
  });
  const own = (actor: UserProfile, id: string) => {
    const c = db.find((x) => x.id === id && x.personalId === actor.id);
    if (!c) throw new Error('Consultoria não encontrada.');
    return c;
  };
  vi.spyOn(dataService, 'confirmarConsultoria').mockImplementation(async (actor, id, sala) => {
    const c = own(actor, id);
    if (c.status !== 'solicitada') throw new Error('status');
    if (c.modo === 'online' && !/^https:\/\//.test(sala.link ?? '')) throw new Error('link');
    Object.assign(c, { status: 'confirmada', linkReuniao: sala.link, local: sala.local });
  });
  vi.spyOn(dataService, 'recusarConsultoria').mockImplementation(async (actor, id, msg, sug) => {
    Object.assign(own(actor, id), {
      status: 'recusada',
      respostaPersonal: msg,
      horarioSugerido: sug ?? undefined,
    });
  });
  vi.spyOn(dataService, 'cancelarConsultoria').mockImplementation(async (actor, id, motivo) => {
    const c = db.find((x) => x.id === id && (x.personalId === actor.id || x.alunoId === actor.id))!;
    Object.assign(c, { status: 'cancelada', canceladoPor: actor.id, motivoCancelamento: motivo });
  });
  vi.spyOn(dataService, 'concluirConsultoria').mockImplementation(async (actor, id, notas) => {
    Object.assign(own(actor, id), { status: 'realizada', anotacoesPersonal: notas });
  });
  vi.spyOn(dataService, 'agendarConsultoriaParaAluno').mockImplementation(async (actor, input) => {
    const st = students.find((s) => s.id === input.studentId)!;
    const id = `c-${++seq}`;
    db.push({
      id,
      personalId: actor.id,
      alunoId: st.userId!,
      alunoNome: st.fullName,
      alunoEmail: st.email,
      personalNome: actor.fullName,
      dataHora: input.dataHora,
      duracaoMin: 30,
      modo: input.modo,
      status: 'confirmada',
      linkReuniao: input.link,
      local: input.local,
      objetivo: input.objetivo,
      criadoPor: 'personal',
      createdAt: new Date().toISOString(),
    });
    return id;
  });
  vi.spyOn(dataService, 'ensureStudentForConsultoria').mockImplementation(async (_actor, c) => {
    const student: Student = {
      ...STUDENT,
      id: 'st-novo',
      userId: undefined,
      fullName: c.alunoNome,
      email: c.alunoEmail,
      birthDate: undefined,
      sex: undefined,
    };
    students = [...students, student];
    return { student, created: true };
  });
}

const inHours = (h: number) => isoToLocalInput(new Date(Date.now() + h * 3_600_000).toISOString());

describe('Consultoria agendada — fluxo completo', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    db = [];
    students = [STUDENT];
    seq = 0;
    setupFakeBackend();
  });

  it('aluno novo agenda pelo perfil público -> personal confirma com link -> Entrar -> realizada -> Criar treino abre o builder com o aluno', async () => {
    // 1. Aluno (conta grátis) agenda pelo perfil público
    renderAs(ALUNO, '/app/p/paula');
    fireEvent.click(await screen.findByRole('button', { name: /Agendar consultoria/i }));
    fireEvent.change(screen.getByLabelText(/Data e horário/i), { target: { value: inHours(48) } });
    fireEvent.change(screen.getByLabelText(/Modo/i), { target: { value: 'online' } });
    fireEvent.change(screen.getByLabelText(/Seu objetivo/i), {
      target: { value: 'hipertrofia, iniciante' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Pedir consultoria/i }));
    expect(await screen.findByText(/Consultoria pedida para Paula Lima/i)).toBeInTheDocument();
    expect(db).toHaveLength(1);
    expect(db[0]).toMatchObject({ status: 'solicitada', alunoId: 'al-1', personalId: 'tr-1' });

    // Sem link antes da confirmação
    renderAs(ALUNO, '/app/aluno/consultorias');
    const pedido = await screen.findByRole('article', { name: /Consultoria com Paula Lima/i });
    expect(within(pedido).getByText(/Aguardando confirmação/i)).toBeInTheDocument();
    expect(within(pedido).queryByText(/Entrar na consultoria/i)).not.toBeInTheDocument();

    // 2. Personal vê o pedido pendente na aba dele e confirma colando o link
    renderAs(PERSONAL, '/app/personal/consultorias');
    const card = await screen.findByRole('article', { name: /Consultoria com Ana Souza/i });
    fireEvent.click(within(card).getByRole('button', { name: /^Confirmar$/i }));
    fireEvent.change(within(card).getByLabelText(/Link da sala/i), {
      target: { value: 'meet.google.com/sem-https' },
    });
    fireEvent.click(within(card).getByRole('button', { name: /Confirmar consultoria/i }));
    expect(await within(card).findByText(/começando com https/i)).toBeInTheDocument();
    fireEvent.change(within(card).getByLabelText(/Link da sala/i), {
      target: { value: 'https://meet.google.com/abc-defg-hij' },
    });
    fireEvent.click(within(card).getByRole('button', { name: /Confirmar consultoria/i }));
    await waitFor(() => expect(db[0].status).toBe('confirmada'));
    expect(db[0].linkReuniao).toBe('https://meet.google.com/abc-defg-hij');
    fireEvent.click(await screen.findByRole('tab', { name: /Próximas \(1\)/i }));
    // Daqui a 48 h: botão ainda travado
    const proxima = await screen.findByRole('article', { name: /Consultoria com Ana Souza/i });
    expect(within(proxima).getByRole('button', { name: /Entrar na consultoria/i })).toBeDisabled();

    // 3. Na hora marcada (10 min antes): aluno e personal veem o botão Entrar com o link
    db[0].dataHora = new Date(Date.now() + 10 * 60_000).toISOString();
    renderAs(ALUNO, '/app/aluno/consultorias');
    fireEvent.click(await screen.findByRole('tab', { name: /Próximas \(1\)/i }));
    const entrarAluno = await screen.findByRole('link', { name: /Entrar na consultoria/i });
    expect(entrarAluno).toHaveAttribute('href', 'https://meet.google.com/abc-defg-hij');
    expect(entrarAluno).toHaveAttribute('target', '_blank');

    renderAs(PERSONAL, '/app/personal/consultorias');
    fireEvent.click(await screen.findByRole('tab', { name: /Próximas \(1\)/i }));
    expect(await screen.findByRole('link', { name: /Entrar na consultoria/i })).toHaveAttribute(
      'href',
      'https://meet.google.com/abc-defg-hij'
    );

    // 4. Personal marca como realizada com anotações e usa o atalho Criar treino
    fireEvent.click(screen.getByRole('button', { name: /Marcar como realizada/i }));
    fireEvent.change(screen.getByLabelText(/Anotações rápidas/i), {
      target: { value: 'Foco em pernas, 3x por semana' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Salvar como realizada/i }));
    await waitFor(() => expect(db[0].status).toBe('realizada'));
    fireEvent.click(await screen.findByRole('tab', { name: /Histórico \(1\)/i }));
    fireEvent.click(await screen.findByRole('button', { name: /Criar treino para este aluno/i }));

    // Builder de treino abre com o aluno da consultoria selecionado
    const select = (await screen.findByLabelText(/^Aluno$/i)) as HTMLSelectElement;
    await waitFor(() => expect(select.value).toBe('st-novo'));
    expect(screen.getByDisplayValue(/Ana Souza/)).toBeInTheDocument();
    expect(dataService.ensureStudentForConsultoria).toHaveBeenCalledWith(
      PERSONAL,
      expect.objectContaining({ id: 'c-1', status: 'realizada' })
    );
  });

  it('recusa com sugestão de horário: aluno vê a mensagem e pede no horário sugerido; cancelamento funciona', async () => {
    db.push({
      id: 'c-9',
      personalId: 'tr-1',
      alunoId: 'al-1',
      alunoNome: 'Ana Souza',
      alunoEmail: 'ana@x.com',
      personalNome: 'Paula Lima',
      dataHora: new Date(Date.now() + 24 * 3_600_000).toISOString(),
      duracaoMin: 30,
      modo: 'presencial',
      status: 'solicitada',
      objetivo: 'emagrecimento',
      criadoPor: 'aluno',
      createdAt: new Date().toISOString(),
    });

    renderAs(PERSONAL, '/app/personal/consultorias');
    const card = await screen.findByRole('article', { name: /Consultoria com Ana Souza/i });
    fireEvent.click(within(card).getByRole('button', { name: /Recusar ou sugerir horário/i }));
    fireEvent.click(within(card).getByRole('button', { name: /Enviar resposta/i }));
    expect(await within(card).findByText(/Escreva uma mensagem/i)).toBeInTheDocument();
    fireEvent.change(within(card).getByLabelText(/Mensagem para o aluno/i), {
      target: { value: 'Nesse dia não consigo. Pode ser quinta?' },
    });
    fireEvent.change(within(card).getByLabelText(/Sugerir outro horário/i), {
      target: { value: inHours(72) },
    });
    fireEvent.click(within(card).getByRole('button', { name: /Enviar resposta/i }));
    await waitFor(() => expect(db[0].status).toBe('recusada'));

    renderAs(ALUNO, '/app/aluno/consultorias');
    fireEvent.click(await screen.findByRole('tab', { name: /Histórico \(1\)/i }));
    expect(await screen.findByText(/Pode ser quinta\?/i)).toBeInTheDocument();
    expect(screen.getByText(/Horário sugerido:/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Pedir no horário sugerido/i }));
    expect((screen.getByLabelText(/Data e horário/i) as HTMLInputElement).value).toBe(inHours(72));
    // F4: mantém o modo (presencial) e o objetivo do pedido original
    expect(screen.getByLabelText(/Modo/i)).toHaveValue('presencial');
    expect(screen.getByLabelText(/Seu objetivo/i)).toHaveValue('emagrecimento');
    fireEvent.click(screen.getByRole('button', { name: /Pedir consultoria/i }));
    await waitFor(() => expect(db).toHaveLength(2));
    expect(db[1]).toMatchObject({ modo: 'presencial', objetivo: 'emagrecimento' });
    expect(db[1].status).toBe('solicitada');

    // Aluno cancela o novo pedido
    const novo = await screen.findByRole('article', { name: /Consultoria com Paula Lima/i });
    fireEvent.click(within(novo).getByRole('button', { name: /^Cancelar$/i }));
    fireEvent.change(within(novo).getByLabelText(/Motivo/i), { target: { value: 'Imprevisto' } });
    fireEvent.click(within(novo).getByRole('button', { name: /Cancelar consultoria/i }));
    await waitFor(() => expect(db[1].status).toBe('cancelada'));
    expect(db[1]).toMatchObject({ canceladoPor: 'al-1', motivoCancelamento: 'Imprevisto' });
  });

  it('aluno existente agenda com o próprio personal pelo app; personal agenda direto para um aluno (já confirmada)', async () => {
    vi.spyOn(dataService, 'getMyTrainerSummary').mockResolvedValue({
      id: 'tr-1',
      fullName: 'Paula Lima',
      specialties: [],
    });
    renderAs(ALUNO, '/app/aluno/consultorias');
    fireEvent.click(await screen.findByRole('button', { name: /Agendar consultoria com meu personal/i }));
    fireEvent.change(screen.getByLabelText(/Data e horário/i), { target: { value: inHours(30) } });
    fireEvent.change(screen.getByLabelText(/Seu objetivo/i), { target: { value: 'revisão do treino' } });
    fireEvent.click(screen.getByRole('button', { name: /Pedir consultoria/i }));
    await waitFor(() => expect(db).toHaveLength(1));
    expect(db[0]).toMatchObject({ personalId: 'tr-1', status: 'solicitada' });

    renderAs(PERSONAL, '/app/personal/consultorias');
    fireEvent.click(await screen.findByRole('button', { name: /Agendar para um aluno/i }));
    const form = await screen.findByRole('form', { name: /Agendar consultoria para um aluno/i });
    expect(within(form).getByLabelText(/^Aluno$/i)).toHaveValue('st-1');
    fireEvent.change(within(form).getByLabelText(/Data e horário/i), { target: { value: inHours(50) } });
    fireEvent.change(within(form).getByLabelText(/Link da sala/i), {
      target: { value: 'https://zoom.us/j/123' },
    });
    fireEvent.change(within(form).getByLabelText(/Objetivo/i), { target: { value: 'avaliação' } });
    fireEvent.click(within(form).getByRole('button', { name: /Agendar consultoria/i }));
    await waitFor(() => expect(db).toHaveLength(2));
    expect(db[1]).toMatchObject({
      status: 'confirmada',
      alunoId: 'al-2',
      criadoPor: 'personal',
      linkReuniao: 'https://zoom.us/j/123',
    });
    expect(await screen.findByRole('article', { name: /Consultoria com Bruno Aluno/i })).toBeInTheDocument();
  });

  it('visitante sem login no perfil público é levado a entrar (e volta ao perfil) ou criar conta', async () => {
    cleanup();
    vi.spyOn(dataService, 'getSessionUser').mockResolvedValue(null);
    render(
      <ToastProvider>
        <AuthProvider>
          <MemoryRouter initialEntries={['/app/p/paula']}>
            <AppRoutes />
          </MemoryRouter>
        </AuthProvider>
      </ToastProvider>
    );
    fireEvent.click(await screen.findByRole('button', { name: /Agendar consultoria/i }));
    expect(screen.getByRole('link', { name: /^Entrar$/i })).toHaveAttribute(
      'href',
      '/app/entrar?voltar=%2Fapp%2Fp%2Fpaula'
    );
    expect(screen.getByRole('link', { name: /Criar conta grátis/i })).toHaveAttribute(
      'href',
      '/app/cadastro?voltar=%2Fapp%2Fp%2Fpaula'
    );
  });

  it('F1: aluno sem personal abre Privacidade e vê o cartão de notificações', async () => {
    vi.spyOn(dataService, 'listStudents').mockResolvedValue([]);
    vi.spyOn(dataService, 'getNotificationPreferences').mockResolvedValue({
      pushEnabled: true,
      treinoFinalizado: true,
      lembreteTreino: true,
      pagamento: true,
      convite: true,
    });
    renderAs(ALUNO, '/app/aluno/privacidade');
    expect(await screen.findByRole('heading', { name: /Privacidade e LGPD/i })).toBeInTheDocument();
    expect(await screen.findByText(/Notificações/)).toBeInTheDocument();
    expect(
      await screen.findByText(/aparecem aqui quando você estiver vinculado a um personal/i)
    ).toBeInTheDocument();
  });

  it('F3: link de confirmação do aluno avisa "E-mail confirmado" e, com sessão aberta, volta ao perfil público', async () => {
    cleanup();
    vi.spyOn(dataService, 'getSessionUser').mockResolvedValue(null);
    render(
      <ToastProvider>
        <AuthProvider>
          <MemoryRouter initialEntries={['/app/entrar?confirmado=1&voltar=%2Fapp%2Fp%2Fpaula']}>
            <AppRoutes />
          </MemoryRouter>
        </AuthProvider>
      </ToastProvider>
    );
    expect(await screen.findByText(/E-mail confirmado\. Entre com sua senha/i)).toBeInTheDocument();

    // Sessão já aberta pelo link: segue direto ao perfil público, sem pedir a senha
    renderAs(ALUNO, '/app/entrar?confirmado=1&voltar=%2Fapp%2Fp%2Fpaula');
    expect(await screen.findByRole('heading', { name: /Paula Lima/i })).toBeInTheDocument();

    // Destino externo é ignorado
    renderAs(ALUNO, '/app/entrar?voltar=https%3A%2F%2Fevil.example');
    await waitFor(() => expect(screen.queryByText(/Entrar no FOC Forma/i)).not.toBeInTheDocument());
    expect(screen.getAllByText(/Meu Treino/i).length).toBeGreaterThan(0);
  });

  it('F5: aluno sem personal informa nascimento e sexo antes de usar o app (campos vazios, nada pré-preenchido)', async () => {
    const semDados: UserProfile = { id: 'al-5', role: 'aluno', fullName: 'Caio Novo', email: 'caio@x.com' };
    const update = vi
      .spyOn(dataService, 'updateMyBasicData')
      .mockResolvedValue({ ...semDados, birthDate: '2000-02-29', sex: 'M' });
    renderAs(semDados, '/app/aluno/consultorias');
    const form = await screen.findByRole('form', { name: /Seus dados/i });
    expect(within(form).getByLabelText(/Data de nascimento/i)).toHaveValue('');
    expect(within(form).getByLabelText(/Sexo biológico/i)).toHaveValue('');
    fireEvent.click(within(form).getByRole('button', { name: /Salvar e continuar/i }));
    await new Promise((r) => setTimeout(r, 50));
    expect(update).not.toHaveBeenCalled(); // vazio não salva (campos obrigatórios)
    fireEvent.change(within(form).getByLabelText(/Data de nascimento/i), { target: { value: '2000-02-29' } });
    fireEvent.change(within(form).getByLabelText(/Sexo biológico/i), { target: { value: 'M' } });
    fireEvent.click(within(form).getByRole('button', { name: /Salvar e continuar/i }));
    await waitFor(() =>
      expect(update).toHaveBeenCalledWith(semDados, { birthDate: '2000-02-29', sex: 'M' })
    );
  });

  it('F5: aluno vindo da consultoria aparece para o personal com nascimento e sexo "não informado"', async () => {
    students = [{ ...STUDENT, id: 'st-cons', userId: undefined, birthDate: undefined, sex: undefined, fullName: 'Ana Souza' }];
    vi.spyOn(dataService, 'listTrainingRequests').mockResolvedValue([]);
    renderAs(PERSONAL, '/app/personal/alunos');
    expect(await screen.findByText(/Nascimento não informado · Sexo não informado/i)).toBeInTheDocument();
    expect(screen.queryByText(/1995/)).not.toBeInTheDocument();
  });

  it('Consultorias: no Mais do personal e na barra inferior do aluno', async () => {
    renderAs(PERSONAL, '/app/personal/consultorias');
    let bar = await screen.findByRole('navigation', { name: /Navegação inferior/i });
    // Barra do personal: Início, Alunos, Treinos + Mais; Consultoria fica no Mais (seção Agenda)
    expect(within(bar).getAllByRole('link')).toHaveLength(3);
    fireEvent.click(within(bar).getByRole('button', { name: /Mais/i }));
    const menu = await screen.findByRole('navigation', { name: /Menu completo/i });
    expect(
      within(within(menu).getByRole('region', { name: 'Agenda' })).getByRole('link', { name: /Consultorias/i })
    ).toHaveAttribute('href', '/app/personal/consultorias');

    renderAs(ALUNO, '/app/aluno/consultorias');
    bar = await screen.findByRole('navigation', { name: /Navegação inferior/i });
    expect(within(bar).getByRole('link', { name: /Consultoria/i })).toHaveAttribute(
      'href',
      '/app/aluno/consultorias'
    );
    expect(within(bar).getAllByRole('link')).toHaveLength(3);
  });
});

