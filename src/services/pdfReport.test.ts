import { describe, expect, it } from 'vitest';
import { createDemoAssessments, DEMO_STUDENTS } from '../data/demoSeed';
import { buildAssessmentPdfDocument } from './pdfReport';

describe('Gerador de Relatório PDF de Avaliação Física', () => {
  it('gera PDF válido com comparação entre avaliação atual e anterior', () => {
    const camila = DEMO_STUDENTS[0];
    const assessments = createDemoAssessments().filter((a) => a.studentId === camila.id);
    const [first, second] = assessments; // first = set, second = nov

    const doc = buildAssessmentPdfDocument({
      student: camila,
      current: second,
      previous: first,
      trainerName: 'Rafael Mendes (DEMO)',
      trainerCref: '048291-G/SP',
    });

    const output = doc.output('arraybuffer');
    expect(output.byteLength).toBeGreaterThan(1500);
    const header = new TextDecoder().decode(new Uint8Array(output).slice(0, 8));
    expect(header.startsWith('%PDF-')).toBe(true);
  });
});
