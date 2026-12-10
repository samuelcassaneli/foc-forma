import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  cacheGet,
  cacheSet,
  clearOfflineCache,
  isNetworkError,
  readStoredAuthUser,
} from './offlineStore';
import { dataService } from '../services/dataService';
import type { UserProfile } from '../types/domain';

const aluno: UserProfile = {
  id: 'aluno-off',
  role: 'aluno',
  fullName: 'Aluno Offline',
  email: 'off@exemplo.com',
  studentRecordId: 'st-off',
};

function setOnline(value: boolean) {
  vi.spyOn(window.navigator, 'onLine', 'get').mockReturnValue(value);
}

describe('Offline-first — cache local e fila de check-ins', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.restoreAllMocks());

  it('identifica falha de rede e não confunde com erro de permissão', () => {
    setOnline(true);
    expect(isNetworkError(new TypeError('Failed to fetch'))).toBe(true);
    expect(isNetworkError({ name: 'AuthRetryableFetchError', message: 'x' })).toBe(true);
    expect(isNetworkError({ message: 'permission denied for table students' })).toBe(false);
    setOnline(false);
    expect(isNetworkError({ message: 'qualquer coisa' })).toBe(true);
  });

  it('lê a sessão salva do Supabase Auth sem rede e limpa o cache no logout', () => {
    localStorage.setItem(
      'sb-abc-auth-token',
      JSON.stringify({ access_token: 't', user: { id: 'u1', email: 'a@b.com' } })
    );
    expect(readStoredAuthUser()?.id).toBe('u1');
    cacheSet('u1', 'profile', { id: 'u1' });
    clearOfflineCache();
    expect(cacheGet('u1', 'profile')).toBeNull();
    expect(localStorage.getItem('sb-abc-auth-token')).not.toBeNull();
  });

  it('sem rede, as listas vêm do último cache (ficha, exercícios, check-ins)', async () => {
    cacheSet(aluno.id, 'plans:st-off', [{ id: 'plan-1' }]);
    cacheSet(aluno.id, 'exercises', [{ id: 'ex-1' }]);
    cacheSet(aluno.id, 'checkins:st-off', []);
    setOnline(false);
    expect(await dataService.listWorkoutPlans(aluno, 'st-off')).toEqual([{ id: 'plan-1' }]);
    expect(await dataService.listExercises(aluno)).toEqual([{ id: 'ex-1' }]);
    expect(await dataService.listCheckins(aluno, 'st-off')).toEqual([]);
  });

  it('check-in sem rede entra na fila e aparece na lista; o mais recente substitui', async () => {
    cacheSet(aluno.id, 'checkins:st-off', []);
    setOnline(false);
    const input = {
      studentId: 'st-off',
      workoutDayId: 'day-1',
      workoutExerciseId: 'we-1',
      exerciseId: 'ex-1',
      performedDate: '2026-12-09',
      completed: true,
      actualLoadKg: 20,
      actualReps: '12',
    };
    const saved = await dataService.upsertCheckin(aluno, input);
    expect(saved.id).toMatch(/^offline-/);
    await dataService.upsertCheckin(aluno, { ...input, actualLoadKg: 22.5 });

    const list = await dataService.listCheckins(aluno, 'st-off');
    expect(list).toHaveLength(1);
    expect(list[0].actualLoadKg).toBe(22.5);
    expect(dataService.getPendingCheckins(aluno)).toHaveLength(1);
  });

  it('com a rede de volta, a fila é enviada e esvaziada', async () => {
    setOnline(false);
    await dataService.upsertCheckin(aluno, {
      studentId: 'st-off',
      workoutDayId: 'day-1',
      workoutExerciseId: 'we-2',
      exerciseId: 'ex-2',
      performedDate: '2026-12-09',
      completed: true,
      actualLoadKg: 10,
      actualReps: '10',
    });
    setOnline(true);
    const save = vi
      .spyOn(dataService, 'saveCheckinOnline')
      .mockImplementation(async (_a, input) => ({ ...input, id: 'srv-1', createdAt: 'x' }));
    expect(await dataService.flushPendingCheckins(aluno)).toBe(1);
    expect(save).toHaveBeenCalledTimes(1);
    expect(dataService.getPendingCheckins(aluno)).toHaveLength(0);
  });

  it('A9: sessão encerrada sozinha mantém a fila de check-ins; logout explícito limpa tudo', () => {
    cacheSet('u1', 'profile', { id: 'u1' });
    cacheSet('u1', 'checkin-queue', [{ id: 'q1' }]);
    clearOfflineCache({ keepCheckinQueue: true });
    expect(cacheGet('u1', 'profile')).toBeNull();
    expect(cacheGet('u1', 'checkin-queue')).toEqual([{ id: 'q1' }]);
    clearOfflineCache();
    expect(cacheGet('u1', 'checkin-queue')).toBeNull();
  });

  it('A8: status da assinatura em cache expira em 48 h (o resto em 30 dias)', async () => {
    const personal = { id: 'tr-off', role: 'personal' as const, fullName: 'P', email: 'p@x.com' };
    const old = Date.now() - 49 * 60 * 60 * 1000;
    localStorage.setItem(
      'foc_offline:tr-off:subscription',
      JSON.stringify({ v: { hasAccess: true, status: 'ativo' }, at: old })
    );
    localStorage.setItem('foc_offline:tr-off:students', JSON.stringify({ v: [], at: old }));
    setOnline(false);
    await expect(dataService.getMySubscriptionStatus(personal)).rejects.toThrow(/conexão/i);
    expect(cacheGet('tr-off', 'students')).toEqual([]);
  });

  it('M4: check-in recusado pelo servidor fica guardado com o erro; reenviar ou descartar', async () => {
    setOnline(false);
    const input = {
      studentId: 'st-off',
      workoutDayId: 'day-1',
      workoutExerciseId: 'we-9',
      exerciseId: 'ex-9',
      performedDate: '2026-12-09',
      completed: true,
      actualLoadKg: 10,
      actualReps: '10',
    };
    await dataService.upsertCheckin(aluno, input);
    setOnline(true);
    const save = vi
      .spyOn(dataService, 'saveCheckinOnline')
      .mockRejectedValueOnce(new Error('Sem permissão para registrar este check-in.'));
    expect(await dataService.flushPendingCheckins(aluno)).toBe(0);
    expect(dataService.getFailedCheckins(aluno)).toEqual([
      expect.objectContaining({ error: 'Sem permissão para registrar este check-in.' }),
    ]);
    // Envio automático não repete o recusado; só quando o aluno pede
    expect(await dataService.flushPendingCheckins(aluno)).toBe(0);
    save.mockImplementation(async (_a, i) => ({ ...i, id: 'srv', createdAt: 'x' }));
    expect(await dataService.flushPendingCheckins(aluno, { retryFailed: true })).toBe(1);
    expect(dataService.getPendingCheckins(aluno)).toHaveLength(0);

    setOnline(false);
    await dataService.upsertCheckin(aluno, { ...input, workoutExerciseId: 'we-10' });
    setOnline(true);
    save.mockRejectedValueOnce(new Error('recusado'));
    await dataService.flushPendingCheckins(aluno);
    dataService.discardFailedCheckins(aluno);
    expect(dataService.getPendingCheckins(aluno)).toHaveLength(0);
  });

  it('M1: check-in com carga negativa ou RPE fora de 1-10 é recusado', async () => {
    setOnline(false);
    const input = {
      studentId: 'st-off',
      workoutDayId: 'day-1',
      workoutExerciseId: 'we-1',
      exerciseId: 'ex-1',
      performedDate: '2026-12-09',
      completed: true,
      actualLoadKg: -1,
      actualReps: '10',
    };
    await expect(dataService.upsertCheckin(aluno, input)).rejects.toThrow(/negativa/);
    await expect(
      dataService.upsertCheckin(aluno, { ...input, actualLoadKg: 10, rpe: 11 })
    ).rejects.toThrow(/RPE/);
  });

  it('M12: sem espaço no aparelho, o check-in offline avisa em vez de fingir que salvou', async () => {
    setOnline(false);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('cota', 'QuotaExceededError');
    });
    await expect(
      dataService.upsertCheckin(aluno, {
        studentId: 'st-off',
        workoutDayId: 'day-1',
        workoutExerciseId: 'we-q',
        exerciseId: 'ex-1',
        performedDate: '2026-12-09',
        completed: true,
        actualLoadKg: 10,
        actualReps: '10',
      })
    ).rejects.toThrow(/Sem espaço no aparelho/);
  });

  it('M13: check-in online substitui o pendente do mesmo dia e envia o resto da fila', async () => {
    const base = {
      studentId: 'st-off',
      workoutDayId: 'day-1',
      exerciseId: 'ex-1',
      performedDate: '2026-12-09',
      completed: true,
      actualLoadKg: 10,
      actualReps: '10',
    };
    setOnline(false);
    await dataService.upsertCheckin(aluno, { ...base, workoutExerciseId: 'we-a' });
    await dataService.upsertCheckin(aluno, { ...base, workoutExerciseId: 'we-b' });
    setOnline(true);
    const saved: string[] = [];
    vi.spyOn(dataService, 'saveCheckinOnline').mockImplementation(async (_a, i) => {
      saved.push(`${i.workoutExerciseId}:${i.actualLoadKg}`);
      return { ...i, id: 'srv', createdAt: 'x' };
    });
    await dataService.upsertCheckin(aluno, {
      ...base,
      workoutExerciseId: 'we-a',
      actualLoadKg: 30,
    });
    await vi.waitFor(() => expect(dataService.getPendingCheckins(aluno)).toHaveLength(0));
    expect(saved).toEqual(['we-a:30', 'we-b:10']);
  });
});
