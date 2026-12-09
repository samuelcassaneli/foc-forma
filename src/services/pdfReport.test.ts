import { describe, expect, it } from 'vitest';
import { calculateBodyComposition } from '../domain/assessment';
import type { PhysicalAssessment, Student } from '../types/domain';
import { buildAssessmentPdfDocument } from './pdfReport';

describe('Gerador de Relatório PDF de Avaliação Física', () => {
  it('gera PDF válido com comparação entre avaliação atual e anterior', () => {
    const student: Student = {
      id: 'st-1',
      trainerId: 'tr-1',
      fullName: 'Aluna Exemplo',
      email: 'aluna@exemplo.com',
      phone: '(11) 99999-0000',
      birthDate: '1995-04-18',
      sex: 'F',
      status: 'ativo',
      planName: 'Acompanhamento Híbrido',
      frequencyPerWeek: 4,
      goal: 'Recomposição corporal',
      nextAssessmentDue: '2027-01-10',
      lgpdHealthConsent: true,
      lgpdPhotoConsent: false,
      createdAt: '2026-09-10T10:00:00Z',
    };

    const previous: PhysicalAssessment = {
      id: 'ass-1',
      trainerId: 'tr-1',
      studentId: student.id,
      assessedAt: '2026-09-12',
      protocol: 'pollock_3',
      anamnesis: {
        goals: 'Recomposição corporal',
        injuries: 'Nenhuma',
        medications: 'Nenhum',
        activityLevel: 'Iniciante',
        sleepHours: 7,
        parqCleared: true,
      },
      weightKg: 66.4,
      heightCm: 165,
      circumferences: { waistCm: 75.5, hipCm: 101 },
      skinfolds: { tricepsMm: 21, suprailiacMm: 22, thighMm: 28 },
      composition: calculateBodyComposition({
        weightKg: 66.4,
        heightCm: 165,
        ageYears: 31,
        sex: 'F',
        protocol: 'pollock_3',
        skinfolds: { tricepsMm: 21, suprailiacMm: 22, thighMm: 28 },
        circumferences: { waistCm: 75.5, hipCm: 101 },
      }),
      recommendations: 'Iniciar adaptação 4x/semana.',
      photos: [],
      createdAt: '2026-09-12T10:00:00Z',
    };

    const current: PhysicalAssessment = {
      ...previous,
      id: 'ass-2',
      assessedAt: '2026-11-18',
      weightKg: 64.2,
      circumferences: { waistCm: 71.5, hipCm: 100.5 },
      skinfolds: { tricepsMm: 17, suprailiacMm: 16, thighMm: 24 },
      composition: calculateBodyComposition({
        weightKg: 64.2,
        heightCm: 165,
        ageYears: 31,
        sex: 'F',
        protocol: 'pollock_3',
        skinfolds: { tricepsMm: 17, suprailiacMm: 16, thighMm: 24 },
        circumferences: { waistCm: 71.5, hipCm: 100.5 },
      }),
      recommendations: 'Avançar progressão de carga.',
    };

    const doc = buildAssessmentPdfDocument({
      student,
      current,
      previous,
      trainerName: 'Personal Responsável',
      trainerCref: '000000-G/SP',
    });

    const output = doc.output('arraybuffer');
    expect(output.byteLength).toBeGreaterThan(1500);
    const header = new TextDecoder().decode(new Uint8Array(output).slice(0, 8));
    expect(header.startsWith('%PDF-')).toBe(true);
  });
});
