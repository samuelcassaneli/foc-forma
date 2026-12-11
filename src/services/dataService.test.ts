import { describe, expect, it, vi } from 'vitest';
import { dataService } from './dataService';
import type { UserProfile } from '../types/domain';

const studentActor: UserProfile = {
  id: 'user-student-1',
  role: 'aluno',
  fullName: 'Aluno Teste',
  email: 'aluno@exemplo.com',
};

describe('DataService — Regras de Acesso (RBAC) e Guardas Supabase', () => {
  it('não permite fallback demo quando variáveis do Supabase estão ausentes', async () => {
    expect(dataService.isSupabaseReady()).toBe(false);
    expect(await dataService.getSessionUser()).toBeNull();
    await expect(dataService.signIn('teste@exemplo.com', '123456')).rejects.toThrow(
      /não configurado/i
    );
  });

  it('impede perfil aluno de cadastrar aluno, criar exercício próprio ou registrar avaliação', async () => {
    await expect(
      dataService.createStudent(studentActor, {
        fullName: 'Outro Aluno',
        email: 'outro@exemplo.com',
        phone: '(11) 90000-0000',
        birthDate: '1995-01-01',
        sex: 'M',
        status: 'ativo',
        planName: 'Presencial',
        frequencyPerWeek: 3,
        goal: 'Hipertrofia',
        nextAssessmentDue: '2027-02-01',
      })
    ).rejects.toThrow(/personal trainer/i);

    await expect(
      dataService.createCustomExercise(studentActor, {
        namePt: 'Exercício não autorizado',
        muscleGroup: 'Peito',
        secondaryMuscles: [],
        equipment: 'Barra',
        mediaType: 'svg_fallback',
        stepsPt: ['Passo 1'],
        commonMistakesPt: ['Erro 1'],
        animationPattern: 'press',
      })
    ).rejects.toThrow(/personal trainer/i);

    await expect(
      dataService.createAssessment(studentActor, {
        studentId: 'st-1',
        assessedAt: '2026-12-09',
        protocol: 'pollock_3',
        anamnesis: {
          goals: 'Força',
          injuries: 'Nenhuma',
          medications: 'Nenhum',
          activityLevel: 'Intermediário',
          sleepHours: 7,
          parqCleared: true,
        },
        weightKg: 75,
        heightCm: 175,
        circumferences: {},
        skinfolds: { chestMm: 10, abdomenMm: 18, thighMm: 14 },
        recommendations: 'Teste',
      })
    ).rejects.toThrow(/personal trainer/i);
  });
});

describe('DataService — Ações do Admin bloqueadas para personal e aluno', () => {
  const trainerActor: UserProfile = {
    id: 'user-trainer-1',
    role: 'personal',
    fullName: 'Personal Teste',
    email: 'personal@exemplo.com',
  };

  it.each([
    ['aluno', studentActor],
    ['personal', trainerActor],
  ])('recusa todas as ações e leituras de admin para %s', async (_label, actor) => {
    const denied = /administrador/i;
    await expect(dataService.getAdminOverview(actor)).rejects.toThrow(denied);
    await expect(dataService.listUserActivityLogs(actor, { userId: 'x' })).rejects.toThrow(denied);
    await expect(dataService.adminUpdateUser(actor, 'x', { role: 'admin' })).rejects.toThrow(
      denied
    );
    await expect(dataService.adminUpdateStudentRecord(actor, 'x', 'pausado')).rejects.toThrow(
      denied
    );
    await expect(dataService.adminUpdateSubscription(actor, actor.id, 'cortesia')).rejects.toThrow(
      denied
    );
    await expect(dataService.adminDeleteSubscription(actor, 'x')).rejects.toThrow(denied);
    await expect(dataService.adminDeleteUser(actor, 'x')).rejects.toThrow(denied);
    await expect(dataService.adminDeleteStudentRecord(actor, 'x')).rejects.toThrow(denied);
  });
});

describe('Cadastro do personal — CPF e CREF (migração 009)', () => {
  const base = {
    fullName: 'Personal Teste',
    email: 'personal@exemplo.com',
    password: 'senha-segura-1',
    cref: '012345-G/SP',
    cpf: '529.982.247-25',
    cpfConsent: true,
  };

  it('rejeita CPF inválido antes de chamar o servidor', async () => {
    await expect(dataService.signUpPersonal({ ...base, cpf: '111.111.111-11' })).rejects.toThrow(
      /CPF inválido/i
    );
    await expect(dataService.signUpPersonal({ ...base, cpf: '529.982.247-24' })).rejects.toThrow(
      /CPF inválido/i
    );
  });

  it('exige consentimento LGPD do CPF', async () => {
    await expect(dataService.signUpPersonal({ ...base, cpfConsent: false })).rejects.toThrow(
      /Autorize o uso do CPF/i
    );
  });

  it('rejeita CREF vazio ou com formato inválido', async () => {
    for (const cref of ['', 'abc', '000000-G/SP', '12345-X/SP', '12345-G/XX', '1234567']) {
      await expect(dataService.signUpPersonal({ ...base, cref })).rejects.toThrow(/CREF/);
    }
  });

  it('traduz os erros do banco em mensagens claras e nunca mostra o erro técnico', () => {
    const map = (m: string) =>
      dataService.mapSignupError(m, 'Não foi possível criar sua conta.').message;
    expect(map('CPF_INVALIDO: informe um CPF válido')).toBe('CPF inválido, confira os números.');
    expect(map('CPF_DUPLICADO: este CPF já possui uma conta.')).toMatch(
      /^Este CPF já tem uma conta/
    );
    expect(map('CPF_CONSENTIMENTO: autorize')).toBe('Autorize o uso do CPF para continuar.');
    expect(map('CREF_INVALIDO: formato')).toBe('CREF inválido, use o formato 012345-G/UF.');
    // M15: o Auth esconde o motivo da trigger — mensagem neutra, sem afirmar CPF duplicado
    expect(map('Database error saving new user')).toMatch(
      /^Não foi possível criar a conta com estes dados/
    );
    expect(map('database error querying schema')).toBe('Não foi possível criar sua conta.');
    for (const raw of ['Database error saving new user', 'database error x']) {
      expect(map(raw)).not.toMatch(/database error/i);
    }
  });

  it('CPF inválido é recusado no front antes de chamar o Supabase (personal e aluno)', async () => {
    await expect(dataService.signUpPersonal({ ...base, cpf: '123.456.789-00' })).rejects.toThrow(
      'CPF inválido, confira os números.'
    );
    await expect(
      dataService.signUpStudentFree({
        fullName: 'Aluno',
        email: 'a@exemplo.com',
        password: 'senha-segura-1',
        cpf: '123.456.789-00',
        cpfConsent: true,
      })
    ).rejects.toThrow('CPF inválido, confira os números.');
  });

  it('onboarding recusa CREF inválido e CPF inválido do personal antigo', async () => {
    const trainer: UserProfile = {
      id: 'tr-1',
      role: 'personal',
      fullName: 'Personal',
      email: 'p@exemplo.com',
    };
    const input = {
      fullName: 'Personal',
      bio: '',
      specialties: [],
      serviceMode: 'online' as const,
      city: 'São Paulo',
      publicSlug: 'personal',
      publicProfileEnabled: true,
      discoverableInDirectory: true,
    };
    await expect(
      dataService.completeTrainerOnboarding(trainer, { ...input, cref: 'lixo' })
    ).rejects.toThrow(/CREF/);
    await expect(dataService.registerMyCpf(trainer, '123.456.789-00', true)).rejects.toThrow(
      /CPF inválido/i
    );
  });
});

describe('Cortesia — ações exclusivas do admin', () => {
  const admin: UserProfile = { id: 'adm', role: 'admin', fullName: 'Dono', email: 'd@x.com' };
  const personal: UserProfile = { id: 'p', role: 'personal', fullName: 'P', email: 'p@x.com' };

  it('personal e aluno não pré-concedem nem trocam para cortesia', async () => {
    for (const actor of [personal, studentActor]) {
      await expect(dataService.adminCreateCourtesyGrant(actor, 'a@b.com')).rejects.toThrow(
        /administrador/i
      );
      await expect(dataService.adminListCourtesyGrants(actor)).rejects.toThrow(/administrador/i);
      await expect(dataService.adminRevokeCourtesyGrant(actor, 'g1')).rejects.toThrow(
        /administrador/i
      );
      await expect(dataService.adminSetCourtesy(actor, 'tr-1')).rejects.toThrow(/administrador/i);
    }
  });

  it('trocar para cortesia vai pela Edge Function que cancela o Mercado Pago, não pela RPC', async () => {
    const setCourtesy = vi
      .spyOn(dataService, 'adminSubscriptionAction')
      .mockResolvedValue('cancelado');
    const rpc = vi.spyOn(dataService, 'adminRpc').mockResolvedValue();
    await dataService.adminUpdateSubscription(admin, 'tr-1', 'cortesia');
    expect(setCourtesy).toHaveBeenCalledWith(admin, 'tr-1', 'cortesia');
    expect(rpc).not.toHaveBeenCalled();
    await dataService.adminUpdateSubscription(admin, 'tr-1', 'trial');
    expect(rpc).toHaveBeenCalledWith(admin, 'admin_update_subscription', expect.anything());
    vi.restoreAllMocks();
  });
});

describe('Senha — validações antes de chamar o Supabase Auth', () => {
  it('alterar senha recusa senha atual vazia, nova curta, confirmação diferente e senha igual', async () => {
    await expect(
      dataService.changeMyPassword(studentActor, '', 'novaSenha1', 'novaSenha1')
    ).rejects.toThrow(/senha atual/i);
    await expect(
      dataService.changeMyPassword(studentActor, 'atual123', 'curta', 'curta')
    ).rejects.toThrow(/8 caracteres/);
    await expect(
      dataService.changeMyPassword(studentActor, 'atual123', 'novaSenha1', 'outra123')
    ).rejects.toThrow(/não confere/);
    await expect(
      dataService.changeMyPassword(studentActor, 'mesmaSenha1', 'mesmaSenha1', 'mesmaSenha1')
    ).rejects.toThrow(/diferente da atual/);
  });

  it('redefinição recusa senha curta ou sem confirmação igual', async () => {
    await expect(dataService.completePasswordRecovery('curta', 'curta')).rejects.toThrow(
      /8 caracteres/
    );
    await expect(dataService.completePasswordRecovery('novaSenha1', 'novaSenha2')).rejects.toThrow(
      /não confere/
    );
  });

  it('esqueci minha senha recusa e-mail inválido', async () => {
    await expect(dataService.sendPasswordReset('nao-e-email')).rejects.toThrow(/e-mail válido/i);
  });

  it('mensagens de erro de senha do Auth em pt-BR', () => {
    expect(
      dataService.mapPasswordError('New password should be different from the old password.')
        .message
    ).toMatch(/diferente da atual/);
    expect(
      dataService.mapPasswordError('Password should be at least 6 characters').message
    ).toMatch(/Senha fraca/);
  });
});

describe('Ver como — exclusivo do admin', () => {
  it('personal e aluno não carregam perfil de outro usuário', async () => {
    const personal: UserProfile = { id: 'p', role: 'personal', fullName: 'P', email: 'p@x.com' };
    for (const actor of [personal, studentActor]) {
      await expect(dataService.getViewAsUser(actor, 'qualquer')).rejects.toThrow(/administrador/i);
    }
  });
});

describe('A2/A11 — cobrança e exclusão pelo admin', () => {
  const admin: UserProfile = { id: 'adm', role: 'admin', fullName: 'Dono', email: 'd@x.com' };

  it('cancelar, inadimplente e excluir assinatura passam pela Edge Function (cancela no MP)', async () => {
    const action = vi.spyOn(dataService, 'adminSubscriptionAction').mockResolvedValue('cancelado');
    const rpc = vi.spyOn(dataService, 'adminRpc').mockResolvedValue();
    await dataService.adminUpdateSubscription(admin, 'tr-1', 'cancelado');
    await dataService.adminUpdateSubscription(admin, 'tr-1', 'inadimplente');
    await dataService.adminDeleteSubscription(admin, 'tr-1');
    expect(action.mock.calls.map((c) => c[2])).toEqual(['cancelado', 'inadimplente', 'excluir']);
    expect(rpc).not.toHaveBeenCalled();
    vi.restoreAllMocks();
  });

  it('excluir personal cancela a assinatura no MP antes de apagar o usuário; aluno vai direto', async () => {
    const order: string[] = [];
    vi.spyOn(dataService, 'adminSubscriptionAction').mockImplementation(async () => {
      order.push('mp');
      return 'cancelado';
    });
    vi.spyOn(dataService, 'adminRpc').mockImplementation(async (_a, fn) => {
      order.push(fn);
    });
    await dataService.adminDeleteUser(admin, 'tr-1', 'personal');
    await dataService.adminDeleteUser(admin, 'al-1', 'aluno');
    expect(order).toEqual(['mp', 'admin_delete_user', 'admin_delete_user']);
    vi.restoreAllMocks();
  });

  it('personal/aluno não listam contas sem perfil', async () => {
    await expect(dataService.adminListAuthOrphans(studentActor)).rejects.toThrow(/administrador/i);
  });

  it('cadastro repetido (identities vazio) não vira "Conta criada"', () => {
    expect(() => dataService.assertNotRepeatedSignup({ identities: [] })).toThrow(
      /Essa conta já existe/
    );
    expect(() => dataService.assertNotRepeatedSignup({ identities: [{}] })).not.toThrow();
    expect(() => dataService.assertNotRepeatedSignup({})).not.toThrow();
  });
});

describe('A5 — validação da ficha antes de salvar', () => {
  const trainer: UserProfile = { id: 'tr', role: 'personal', fullName: 'T', email: 't@x.com' };
  const base = {
    id: '',
    trainerId: 'tr',
    studentId: 'st',
    title: 'Ficha A',
    objective: '',
    active: true,
    startsAt: '2026-12-10',
    days: [
      {
        id: 'd1',
        code: 'A',
        name: 'Peito',
        weekdayHint: '',
        sortOrder: 0,
        exercises: [
          {
            id: 'w1',
            exerciseId: 'e1',
            sortOrder: 0,
            sets: 3,
            reps: '12',
            loadKg: 20,
            restSeconds: 60,
          },
        ],
      },
    ],
  };

  it('recusa ficha sem título, sem exercícios, com carga negativa ou descanso curto', async () => {
    const bad = (patch: (p: typeof base) => void) => {
      const p = structuredClone(base);
      patch(p);
      return dataService.saveWorkoutPlan(trainer, p);
    };
    await expect(bad((p) => (p.title = '  '))).rejects.toThrow(/título/);
    await expect(bad((p) => (p.days[0].exercises = []))).rejects.toThrow(/pelo menos um exercício/);
    await expect(bad((p) => (p.days[0].exercises[0].loadKg = -1))).rejects.toThrow(/negativa/);
    await expect(bad((p) => (p.days[0].exercises[0].restSeconds = 5))).rejects.toThrow(
      /15 segundos/
    );
    await expect(bad((p) => (p.days[0].exercises[0].sets = 0))).rejects.toThrow(/1 série/);
  });
});

describe('M7/M8 — vínculo só com aceite', () => {
  it('personal não aceita convite de aluno e não lista convites', async () => {
    const personal: UserProfile = { id: 'p', role: 'personal', fullName: 'P', email: 'p@x.com' };
    await expect(dataService.acceptMyInvite(personal, 'tok')).rejects.toThrow(/aluno/);
    expect(await dataService.listMyPendingInvites(personal)).toEqual([]);
  });
});

describe('M22 — cortesia pendente de quem já tem conta', () => {
  it('aplica pela Edge Function (cancela o MP) e só depois marca a concessão', async () => {
    const admin: UserProfile = { id: 'adm', role: 'admin', fullName: 'Dono', email: 'd@x.com' };
    const order: string[] = [];
    vi.spyOn(dataService, 'adminSubscriptionAction').mockImplementation(async (_a, _id, action) => {
      order.push(`edge:${action}`);
      return 'cancelado';
    });
    vi.spyOn(dataService, 'adminRpc').mockImplementation(async (_a, fn) => {
      order.push(fn);
    });
    await dataService.adminApplyPendingCourtesyGrant(admin, 'g1', 'tr-1');
    expect(order).toEqual(['edge:cortesia', 'admin_redeem_courtesy_grant']);
    vi.restoreAllMocks();
  });
});

describe('DataService — Consultoria agendada', () => {
  const trainer: UserProfile = { id: 'tr-1', role: 'personal', fullName: 'Paula', email: 'p@x.com' };

  it('solicitar chama a RPC e dispara o aviso; papéis errados são recusados antes do banco', async () => {
    const rpc = vi.spyOn(dataService, 'consultoriaRpc').mockResolvedValue('c-1');
    const notify = vi.spyOn(dataService, 'notifyConsultoria').mockResolvedValue(undefined);
    const id = await dataService.solicitarConsultoria(studentActor, {
      personalId: 'tr-1',
      dataHora: '2026-12-20T21:00:00.000Z',
      modo: 'online',
      objetivo: '  hipertrofia  ',
    });
    expect(id).toBe('c-1');
    expect(rpc).toHaveBeenCalledWith('solicitar_consultoria', {
      p_personal_id: 'tr-1',
      p_data_hora: '2026-12-20T21:00:00.000Z',
      p_modo: 'online',
      p_objetivo: 'hipertrofia',
    });
    expect(notify).toHaveBeenCalledWith('c-1');

    await dataService.confirmarConsultoria(trainer, 'c-1', { link: ' https://meet.google.com/x ' });
    expect(rpc).toHaveBeenLastCalledWith('confirmar_consultoria', {
      p_id: 'c-1',
      p_link: 'https://meet.google.com/x',
      p_local: null,
    });
    expect(notify).toHaveBeenCalledTimes(2);

    rpc.mockClear();
    await expect(
      dataService.solicitarConsultoria(trainer, {
        personalId: 'tr-1',
        dataHora: '2026-12-20T21:00:00.000Z',
        modo: 'online',
        objetivo: 'x',
      })
    ).rejects.toThrow(/conta de aluno/);
    await expect(dataService.confirmarConsultoria(studentActor, 'c-1', {})).rejects.toThrow(/personal/);
    await expect(dataService.concluirConsultoria(studentActor, 'c-1')).rejects.toThrow(/personal/);
    await expect(dataService.recusarConsultoria(trainer, 'c-1', ' ')).rejects.toThrow(/mensagem/);
    expect(rpc).not.toHaveBeenCalled();
    rpc.mockRestore();
    notify.mockRestore();
  });
});

describe('DataService — F5: nunca inventar nascimento/sexo do aluno', () => {
  const trainer: UserProfile = { id: 'tr-1', role: 'personal', fullName: 'Paula', email: 'p@x.com' };

  it('Criar treino a partir da consultoria cadastra o aluno sem nascimento nem sexo', async () => {
    vi.spyOn(dataService, 'listStudents').mockResolvedValue([]);
    const create = vi.spyOn(dataService, 'createStudent').mockImplementation(async (_a, input) => ({
      ...(input as any),
      id: 'st-1',
      trainerId: 'tr-1',
      lgpdHealthConsent: false,
      lgpdPhotoConsent: false,
      createdAt: '2026-12-11',
    }));
    vi.spyOn(dataService, 'sendStudentActivationEmail').mockResolvedValue(undefined);
    await dataService.ensureStudentForConsultoria(trainer, {
      id: 'c-1', personalId: 'tr-1', alunoId: 'al-1', alunoNome: 'Ana', alunoEmail: 'ana@x.com',
      personalNome: 'Paula', dataHora: '2026-12-20T21:00:00Z', duracaoMin: 30, modo: 'online',
      status: 'realizada', objetivo: 'hipertrofia', criadoPor: 'aluno', createdAt: '2026-12-11',
    });
    const payload = create.mock.calls[0][1] as Record<string, unknown>;
    expect(payload.birthDate).toBeUndefined();
    expect(payload.sex).toBeUndefined();
    vi.restoreAllMocks();
  });

  it('onboarding e avaliação recusam nascimento/sexo ausentes (sem valor padrão)', async () => {
    await expect(
      dataService.updateMyBasicData(studentActor, { birthDate: '', sex: 'F' })
    ).rejects.toThrow(/nascimento/);
    await expect(
      dataService.updateMyBasicData(studentActor, { birthDate: '1999-01-01', sex: '' as never })
    ).rejects.toThrow(/sexo/);
    vi.spyOn(dataService, 'getStudentById').mockResolvedValue({
      id: 'st-1', trainerId: 'tr-1', fullName: 'Ana', email: 'a@x.com', phone: '',
      status: 'ativo', planName: 'x', frequencyPerWeek: 3, goal: 'x', nextAssessmentDue: '',
      inviteStatus: 'ativo', lgpdHealthConsent: true, lgpdPhotoConsent: false, createdAt: '2026-12-11',
    } as never);
    await expect(
      dataService.createAssessment(trainer, { studentId: 'st-1', assessedAt: '2026-12-11' } as never)
    ).rejects.toThrow(/Falta a data de nascimento ou o sexo/);
    vi.restoreAllMocks();
  });
});

