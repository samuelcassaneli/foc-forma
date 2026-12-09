import { describe, expect, it } from 'vitest';
import {
  calculateAge,
  calculateBmi,
  calculateBodyComposition,
  compareAssessments,
  getRequiredSkinfoldFields,
} from './assessment';
import type { PhysicalAssessment } from '../types/domain';

describe('Cálculos de Avaliação Física (Pollock 3/7, IMC, RCQ)', () => {
  it('calcula idade corretamente considerando mês e dia', () => {
    expect(calculateAge('1994-05-20', '2026-12-09')).toBe(32);
    expect(calculateAge('1994-12-20', '2026-12-09')).toBe(31);
  });

  it('calcula IMC e classifica de acordo com faixas clínicas em pt-BR', () => {
    expect(calculateBmi(75, 175)).toEqual({
      bmi: 24.49,
      classification: 'Peso adequado',
    });
    expect(calculateBmi(92, 175)).toEqual({
      bmi: 30.04,
      classification: 'Obesidade grau I',
    });
  });

  it('calcula composição corporal masculina por Jackson & Pollock 3 dobras', () => {
    const res = calculateBodyComposition({
      weightKg: 82,
      heightCm: 178,
      ageYears: 30,
      sex: 'M',
      protocol: 'pollock_3',
      skinfolds: { chestMm: 12, abdomenMm: 22, thighMm: 16 },
      circumferences: { waistCm: 84, hipCm: 98 },
    });

    expect(res.skinfoldSumMm).toBe(50);
    expect(res.bodyFatPercent).toBeGreaterThan(12);
    expect(res.bodyFatPercent).toBeLessThan(18);
    expect(res.fatMassKg + res.leanMassKg).toBeCloseTo(82, 1);
    expect(res.waistHipRatio).toBe(0.86);
    expect(res.waistHipRisk).toBe('Baixo');
  });

  it('calcula composição corporal feminina por Jackson & Pollock 7 dobras', () => {
    const res = calculateBodyComposition({
      weightKg: 64,
      heightCm: 165,
      ageYears: 28,
      sex: 'F',
      protocol: 'pollock_7',
      skinfolds: {
        chestMm: 10,
        midaxillaryMm: 12,
        tricepsMm: 16,
        subscapularMm: 13,
        abdomenMm: 18,
        suprailiacMm: 15,
        thighMm: 22,
      },
      circumferences: { waistCm: 71, hipCm: 99 },
    });

    expect(res.skinfoldSumMm).toBe(106);
    expect(res.bodyFatPercent).toBeGreaterThan(18);
    expect(res.bodyFatPercent).toBeLessThan(26);
    expect(res.leanMassKg).toBeGreaterThan(46);
  });

  it('retorna os campos corretos de dobras conforme protocolo e sexo', () => {
    expect(getRequiredSkinfoldFields('pollock_3', 'M')).toHaveLength(3);
    expect(getRequiredSkinfoldFields('pollock_3', 'F').map((f) => f.key)).toEqual([
      'tricepsMm',
      'suprailiacMm',
      'thighMm',
    ]);
    expect(getRequiredSkinfoldFields('pollock_7', 'M')).toHaveLength(7);
  });

  it('compara avaliação atual com a anterior corretamente', () => {
    const base: PhysicalAssessment = {
      id: 'a1',
      trainerId: 't1',
      studentId: 's1',
      assessedAt: '2026-10-01',
      protocol: 'pollock_3',
      anamnesis: {
        goals: 'Hipertrofia',
        injuries: 'Nenhuma',
        medications: 'Nenhum',
        activityLevel: 'Intermediário',
        sleepHours: 7,
        parqCleared: true,
      },
      weightKg: 84,
      heightCm: 178,
      circumferences: { waistCm: 88, hipCm: 99 },
      skinfolds: { chestMm: 15, abdomenMm: 26, thighMm: 18 },
      composition: {
        bmi: 26.51,
        bmiClassification: 'Sobrepeso',
        bodyDensity: 1.058,
        bodyFatPercent: 18.2,
        bodyFatClassification: 'Moderado',
        fatMassKg: 15.29,
        leanMassKg: 68.71,
        skinfoldSumMm: 59,
      },
      recommendations: 'Treino 4x',
      photos: [],
      createdAt: '2026-10-01T10:00:00Z',
    };

    const current: PhysicalAssessment = {
      ...base,
      id: 'a2',
      assessedAt: '2026-12-01',
      weightKg: 82.5,
      circumferences: { waistCm: 84, hipCm: 98 },
      composition: {
        ...base.composition,
        bmi: 26.04,
        bodyFatPercent: 15.4,
        fatMassKg: 12.71,
        leanMassKg: 69.79,
      },
    };

    const delta = compareAssessments(current, base);
    expect(delta).toEqual({
      weightDeltaKg: -1.5,
      bodyFatDeltaPercent: -2.8,
      leanMassDeltaKg: 1.08,
      fatMassDeltaKg: -2.58,
      bmiDelta: -0.47,
      waistDeltaCm: -4,
    });
  });
});
