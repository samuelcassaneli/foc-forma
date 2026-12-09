import { beforeEach, describe, expect, it } from 'vitest';
import { dataService, resetDemoStore } from './dataService';

describe('DataService — Isolamento de Acesso (RBAC/RLS), LGPD e Persistência', () => {
  beforeEach(() => {
    resetDemoStore();
  });

  it('inicia em modo demo local quando variáveis do Supabase não estão configuradas', () => {
    expect(dataService.isSupabaseReady()).toBe(false);
  });

  it('isola dados entre personal e aluno (aluno vê apenas os próprios dados)', async () => {
    const trainer = await dataService.signIn('personal@focforma.demo', 'demo123');
    const trainerStudents = await dataService.listStudents(trainer);
    expect(trainerStudents).toHaveLength(3);

    const camilaUser = await dataService.signIn('camila@focforma.demo', 'demo123');
    const camilaStudents = await dataService.listStudents(camilaUser);
    expect(camilaStudents).toHaveLength(1);
    expect(camilaStudents[0].id).toBe('demo-student-camila');

    // Camila tenta acessar avaliações e treinos do Lucas -> bloqueado (lista vazia)
    const lucasAssessmentsFromCamila = await dataService.listAssessments(
      camilaUser,
      'demo-student-lucas'
    );
    expect(lucasAssessmentsFromCamila).toHaveLength(0);

    const lucasPlansFromCamila = await dataService.listWorkoutPlans(
      camilaUser,
      'demo-student-lucas'
    );
    expect(lucasPlansFromCamila).toHaveLength(0);
  });

  it('bloqueia fotos de evolução sem consentimento explícito LGPD e libera após autorização', async () => {
    const trainer = await dataService.signIn('personal@focforma.demo', 'demo123');

    await expect(
      dataService.createAssessment(trainer, {
        studentId: 'demo-student-lucas',
        assessedAt: '2026-12-09',
        protocol: 'pollock_3',
        anamnesis: {
          goals: 'Hipertrofia',
          injuries: 'Nenhuma',
          medications: 'Nenhum',
          activityLevel: 'Intermediário',
          sleepHours: 7,
          parqCleared: true,
        },
        weightKg: 82.8,
        heightCm: 179,
        circumferences: { waistCm: 84, hipCm: 99 },
        skinfolds: { chestMm: 11, abdomenMm: 20, thighMm: 15 },
        recommendations: 'Manter ciclo.',
        photos: [{ angle: 'frente', dataUrl: 'data:image/svg+xml;utf8,<svg/>' }],
      })
    ).rejects.toThrow(/LGPD/);

    // Aluno Lucas autoriza explicitamente dados de saúde e fotos
    const lucasUser = await dataService.signIn('lucas@focforma.demo', 'demo123');
    const updated = await dataService.recordLgpdConsent(lucasUser, 'demo-student-lucas', {
      healthConsent: true,
      photoConsent: true,
    });
    expect(updated.lgpdPhotoConsent).toBe(true);

    // Agora o personal consegue registrar avaliação com foto
    const created = await dataService.createAssessment(trainer, {
      studentId: 'demo-student-lucas',
      assessedAt: '2026-12-09',
      protocol: 'pollock_3',
      anamnesis: {
        goals: 'Hipertrofia',
        injuries: 'Nenhuma',
        medications: 'Nenhum',
        activityLevel: 'Intermediário',
        sleepHours: 7,
        parqCleared: true,
      },
      weightKg: 82.8,
      heightCm: 179,
      circumferences: { waistCm: 84, hipCm: 99 },
      skinfolds: { chestMm: 11, abdomenMm: 20, thighMm: 15 },
      recommendations: 'Manter ciclo.',
      photos: [{ angle: 'frente', dataUrl: 'data:image/svg+xml;utf8,<svg/>' }],
    });
    expect(created.photos).toHaveLength(1);
    expect(created.photos[0].consentVerified).toBe(true);
  });

  it('registra check-in de treino do aluno e impede aluno de criar exercício próprio', async () => {
    const camila = await dataService.signIn('camila@focforma.demo', 'demo123');
    const checkin = await dataService.upsertCheckin(camila, {
      studentId: 'demo-student-camila',
      workoutDayId: 'day-camila-a',
      workoutExerciseId: 'wex-c-a1',
      exerciseId: 'ex-leg-press-45',
      performedDate: '2026-12-09',
      completed: true,
      actualLoadKg: 115,
      actualReps: '4x12',
      rpe: 8,
    });
    expect(checkin.actualLoadKg).toBe(115);

    const list = await dataService.listCheckins(camila, 'demo-student-camila');
    expect(list.some((c) => c.id === checkin.id)).toBe(true);

    await expect(
      dataService.createCustomExercise(camila, {
        namePt: 'Teste não autorizado',
        muscleGroup: 'Peito',
        secondaryMuscles: [],
        equipment: 'Barra',
        mediaType: 'svg_fallback',
        stepsPt: ['Passo 1'],
        commonMistakesPt: ['Erro 1'],
        animationPattern: 'press',
      })
    ).rejects.toThrow(/personal trainer/i);
  });
});
