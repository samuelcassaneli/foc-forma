import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { UserProfile } from '../types/domain';

// Conta dupla (CONTA-DUPLA-SPEC.md): supabase falso que registra o que o dataService envia.
const calls: Array<{ table: string; op: string; payload?: unknown; filters: Array<[string, unknown]> }> = [];
let insertResult: { data: unknown; error: unknown } = { data: null, error: null };
let selectRows: unknown[] = [];
let updateError: unknown = null;

function builder(table: string) {
  const entry = { table, op: 'select', payload: undefined as unknown, filters: [] as Array<[string, unknown]> };
  calls.push(entry);
  const b: Record<string, unknown> = {};
  const chain = () => b;
  Object.assign(b, {
    select: chain,
    order: chain,
    limit: chain,
    insert: (payload: unknown) => {
      entry.op = 'insert';
      entry.payload = payload;
      return b;
    },
    update: (payload: unknown) => {
      entry.op = 'update';
      entry.payload = payload;
      return b;
    },
    eq: (col: string, val: unknown) => {
      entry.filters.push([col, val]);
      return b;
    },
    single: async () => insertResult,
    maybeSingle: async () => ({ data: null, error: null }),
    then: (resolve: (v: unknown) => void) =>
      resolve({ data: selectRows, error: entry.op === 'update' ? updateError : null }),
  });
  return b;
}

const fakeClient = {
  from: (table: string) => builder(table),
  rpc: vi.fn(async () => ({ data: null, error: null })),
};

vi.mock('../lib/supabase', () => ({
  isSupabaseConfigured: true,
  getSupabaseClient: () => fakeClient,
  requireSupabaseClient: () => fakeClient,
  RECOVERY_LINK_DETECTED: false,
  AUTH_LINK_ERROR: false,
}));

const { dataService, SELF_CHARGE_MESSAGE, SELF_CONSULTORIA_MESSAGE } = await import('./dataService');
const { asStudentMode } = await import('../context/AuthContext');
const { todayIsoLocal } = await import('../lib/dates');

const PERSONAL: UserProfile = {
  id: 'tr-1',
  role: 'personal',
  fullName: 'Marcos Personal',
  email: 'marcos@x.com',
  ownStudentRecordId: 'st-self',
  ownStudentTrainerId: 'tr-1',
};

const studentInput = {
  fullName: 'Marcos',
  email: '',
  phone: '(11) 99999-0000',
  status: 'ativo' as const,
  planName: 'x',
  frequencyPerWeek: 3,
  goal: 'x',
  nextAssessmentDue: '2027-01-10',
};

beforeEach(() => {
  calls.length = 0;
  selectRows = [];
  updateError = null;
  vi.spyOn(dataService, 'logActivity').mockResolvedValue(undefined as never);
});

describe('conta dupla — cadastro do aluno', () => {
  it('próprio e-mail: ficha nasce vinculada, ativa e sem convite', async () => {
    insertResult = {
      data: { id: 'st-self', trainer_id: 'tr-1', user_id: 'tr-1', full_name: 'Marcos', email: 'marcos@x.com', invite_status: 'ativo' },
      error: null,
    };
    const created = await dataService.createStudent(
      { ...PERSONAL, ownStudentRecordId: undefined },
      { ...studentInput, email: '  Marcos@X.com ' }
    );
    const payload = calls.find((c) => c.op === 'insert')!.payload as Record<string, unknown>;
    expect(payload).toMatchObject({
      trainer_id: 'tr-1',
      user_id: 'tr-1',
      invite_status: 'ativo',
      invite_token: null,
      email: 'marcos@x.com',
    });
    expect(payload).not.toHaveProperty('invited_at');
    expect(created.userId).toBe('tr-1');
  });

  it('e-mail de terceiro: convite normal, sem vínculo', async () => {
    insertResult = {
      data: { id: 'st-2', trainer_id: 'tr-1', user_id: null, full_name: 'Bia', email: 'bia@x.com', invite_status: 'pendente', invite_token: 'tok' },
      error: null,
    };
    await dataService.createStudent(PERSONAL, { ...studentInput, email: 'bia@x.com' });
    const payload = calls.find((c) => c.op === 'insert')!.payload as Record<string, unknown>;
    expect(payload).not.toHaveProperty('user_id');
    expect(payload.invite_status).toBe('pendente');
    expect(typeof payload.invite_token).toBe('string');
  });

  it('conta já é aluna de outro personal: mensagem clara', async () => {
    insertResult = {
      data: null,
      error: { code: '23505', message: 'duplicate key value violates unique constraint "students_user_id_key"' },
    };
    await expect(
      dataService.createStudent({ ...PERSONAL, ownStudentRecordId: undefined }, { ...studentInput, email: 'marcos@x.com' })
    ).rejects.toThrow(/já está vinculada como aluno de outro personal/);
  });
});

describe('conta dupla — bom senso na própria ficha', () => {
  it('não cria cobrança para a própria ficha', async () => {
    await expect(
      dataService.createPayment(PERSONAL, {
        studentId: 'st-self',
        referenceMonth: '2026-12',
        description: 'x',
        amountCents: 100,
        dueDate: '2026-12-20',
      })
    ).rejects.toThrow(SELF_CHARGE_MESSAGE);
    expect(calls.some((c) => c.op === 'insert')).toBe(false);
  });

  it('não agenda consultoria consigo (nem como aluno, nem como personal)', async () => {
    const asAluno = asStudentMode(PERSONAL);
    await expect(
      dataService.solicitarConsultoria(asAluno, { personalId: 'tr-1', dataHora: '2027-01-01T10:00:00Z', modo: 'online', objetivo: 'teste' })
    ).rejects.toThrow(SELF_CONSULTORIA_MESSAGE);
    await expect(
      dataService.agendarConsultoriaParaAluno(PERSONAL, { studentId: 'st-self', dataHora: '2027-01-01T10:00:00Z', modo: 'online', objetivo: 'teste' })
    ).rejects.toThrow(SELF_CONSULTORIA_MESSAGE);
    expect(fakeClient.rpc).not.toHaveBeenCalled();
  });
});

describe('conta dupla — modo aluno', () => {
  it('modo aluno vira role aluno com a ficha vinculada, sem mudar a conta', () => {
    const asAluno = asStudentMode(PERSONAL);
    expect(asAluno).toMatchObject({ id: 'tr-1', role: 'aluno', accountRole: 'personal', studentRecordId: 'st-self', selfCoached: true });
    expect(PERSONAL.role).toBe('personal');
    expect(asStudentMode({ ...PERSONAL, ownStudentTrainerId: 'tr-9' }).selfCoached).toBe(false);
  });

  it('guarda de aluno aceita personal em modo aluno (nascimento/sexo dele mesmo)', async () => {
    const asAluno = asStudentMode(PERSONAL);
    await expect(dataService.updateMyBasicData(PERSONAL, { birthDate: '1993-05-01', sex: 'M' })).rejects.toThrow(
      /Apenas o aluno/
    );
    const updated = await dataService.updateMyBasicData(asAluno, { birthDate: '1993-05-01', sex: 'M' });
    expect(updated.birthDate).toBe('1993-05-01');
  });

  it('leituras do modo aluno filtram pela própria ficha (o RLS de personal vê todos os alunos dele)', async () => {
    const asAluno = asStudentMode(PERSONAL);
    await dataService.listWorkoutPlans(asAluno);
    await dataService.listCheckinsOnline(asAluno, 'st-outro');
    await dataService.listPayments(asAluno);
    await dataService.listStudents(asAluno);
    const byTable = (t: string) => calls.filter((c) => c.table === t).flatMap((c) => c.filters);
    expect(byTable('workout_plans')).toContainEqual(['student_id', 'st-self']);
    expect(byTable('workout_checkins')).toContainEqual(['student_id', 'st-self']);
    expect(byTable('workout_checkins')).not.toContainEqual(['student_id', 'st-outro']);
    expect(byTable('student_payments')).toContainEqual(['student_id', 'st-self']);
    expect(byTable('students')).toContainEqual(['user_id', 'tr-1']);
    // Personal no modo personal: sem filtro forçado
    calls.length = 0;
    await dataService.listWorkoutPlans(PERSONAL);
    expect(byTable('workout_plans')).toEqual([]);
  });
});

describe('nascimento "Não sei" (NASCIMENTO-NAO-SEI-SPEC)', () => {
  const okRow = { data: { id: 'st-9', trainer_id: 'tr-1', user_id: null, full_name: 'Bia', email: 'bia@x.com' }, error: null };

  it('"Não sei" grava null; data válida grava; hoje/futuro barrados antes do banco', async () => {
    insertResult = okRow;
    await dataService.createStudent(PERSONAL, { ...studentInput, email: 'bia@x.com' });
    expect((calls.find((c) => c.op === 'insert')!.payload as Record<string, unknown>).birth_date).toBeNull();

    calls.length = 0;
    await dataService.createStudent(PERSONAL, { ...studentInput, email: 'bia@x.com', birthDate: '1993-05-01' });
    expect((calls.find((c) => c.op === 'insert')!.payload as Record<string, unknown>).birth_date).toBe('1993-05-01');

    calls.length = 0;
    for (const bad of [todayIsoLocal(), '2099-01-01', '1900-01-02']) {
      await expect(
        dataService.createStudent(PERSONAL, { ...studentInput, email: 'bia@x.com', birthDate: bad })
      ).rejects.toThrow(/Confira a data de nascimento.*Não sei/);
    }
    expect(calls.some((c) => c.op === 'insert')).toBe(false);
  });

  it('aluno também não grava nascimento = hoje (dados básicos)', async () => {
    await expect(
      dataService.updateMyBasicData(asStudentMode(PERSONAL), { birthDate: todayIsoLocal(), sex: 'M' })
    ).rejects.toThrow(/Confira a data de nascimento/);
  });
});

describe('aluno sem e-mail (SIMPLIFICACAO-SPEC / migração 028)', () => {
  it('cadastro só com nome + WhatsApp grava e-mail nulo e gera link de convite', async () => {
    insertResult = { data: { id: 'st-7', trainer_id: 'tr-1', user_id: null, full_name: 'Bruno', email: null, invite_token: 'x' }, error: null };
    const created = await dataService.createStudent(PERSONAL, { ...studentInput, email: '   ' });
    const payload = calls.find((c) => c.op === 'insert')!.payload as Record<string, unknown>;
    expect(payload.email).toBeNull();
    expect(typeof payload.invite_token).toBe('string');
    expect(payload).not.toHaveProperty('user_id');
    expect(created.email).toBe('');
  });

  it('e-mail malformado é recusado com mensagem clara', async () => {
    await expect(
      dataService.createStudent(PERSONAL, { ...studentInput, email: 'bruno@' })
    ).rejects.toThrow(/E-mail inválido/);
  });
});

describe('updateStudent — e-mail (Fase 2, item 9)', () => {
  const stBase = {
    id: 'st-9', trainerId: 'tr-1', fullName: 'Bia', email: '', phone: '', status: 'ativo' as const,
    planName: 'x', frequencyPerWeek: 3, goal: 'x', nextAssessmentDue: '2027-01-01',
    lgpdHealthConsent: false, lgpdPhotoConsent: false, createdAt: '2026-12-01',
  };
  const updates = () => calls.filter((c) => c.op === 'update');

  it('sem conta: normaliza o e-mail e grava', async () => {
    vi.spyOn(dataService, 'getStudentById').mockResolvedValue(stBase);
    await dataService.updateStudent(PERSONAL, 'st-9', { email: '  Bia@X.com ' });
    expect((updates()[0].payload as Record<string, unknown>).email).toBe('bia@x.com');
  });

  it('vazio grava null; formato inválido é recusado', async () => {
    vi.spyOn(dataService, 'getStudentById').mockResolvedValue({ ...stBase, email: 'a@x.com' });
    await dataService.updateStudent(PERSONAL, 'st-9', { email: '  ' });
    expect((updates()[0].payload as Record<string, unknown>).email).toBeNull();
    await expect(dataService.updateStudent(PERSONAL, 'st-9', { email: 'bia@' })).rejects.toThrow(/e-mail válido/);
  });

  it('com conta: recusa alterar o e-mail e não grava', async () => {
    vi.spyOn(dataService, 'getStudentById').mockResolvedValue({ ...stBase, userId: 'u-1', email: 'a@x.com' });
    await expect(dataService.updateStudent(PERSONAL, 'st-9', { email: 'novo@x.com' })).rejects.toThrow(/já tem conta/);
    expect(updates()).toHaveLength(0);
  });

  it('e-mail duplicado (23505) vira mensagem clara', async () => {
    vi.spyOn(dataService, 'getStudentById').mockResolvedValue(stBase);
    updateError = { code: '23505', message: 'duplicate key' };
    await expect(dataService.updateStudent(PERSONAL, 'st-9', { email: 'dup@x.com' })).rejects.toThrow(
      'Você já tem um aluno com este e-mail.'
    );
  });
});
