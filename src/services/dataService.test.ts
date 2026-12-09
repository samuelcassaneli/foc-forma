import { describe, expect, it } from 'vitest';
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
    await expect(dataService.adminUpdateUser(actor, 'x', { role: 'admin' })).rejects.toThrow(denied);
    await expect(dataService.adminUpdateStudentRecord(actor, 'x', 'pausado')).rejects.toThrow(denied);
    await expect(
      dataService.adminUpdateSubscription(actor, actor.id, 'cortesia')
    ).rejects.toThrow(denied);
    await expect(dataService.adminDeleteSubscription(actor, 'x')).rejects.toThrow(denied);
    await expect(dataService.adminDeleteUser(actor, 'x')).rejects.toThrow(denied);
    await expect(dataService.adminDeleteStudentRecord(actor, 'x')).rejects.toThrow(denied);
  });
});
