import { afterEach, expect, it, vi } from 'vitest';
import { buildAssessmentEmail, validatePdfAttachment } from './assessmentEmail.ts';
vi.stubGlobal('Deno', { env: { get: () => undefined } });
afterEach(() => vi.clearAllMocks());
const student = { full_name: 'Ana <QA>', user_id: null, invite_status: 'pendente', invite_token: 'safe_token' };
const current = { assessed_at: '2026-12-12', weight_kg: 70, bmi: 24.2, body_fat_percent: 20, lean_mass_kg: 56, fat_mass_kg: 14, waist_hip_ratio: 0.8, circ_waist_cm: 80, circ_hip_cm: 100, recommendations: '<script>alert(1)</script>\nContinuar.' };
it('usa layout, escapa nomes/recomendações e mostra variações em unidades corretas', () => {
 const html = buildAssessmentEmail(student, 'Personal QA', current, { ...current, weight_kg: 72, body_fat_percent: 22 });
 expect(html).toContain('Ana &lt;QA&gt;'); expect(html).not.toContain('<script>');
 expect(html).toContain('-2,00 kg'); expect(html).toContain('-2,00 pp');
 expect(html).toContain('/app/convite/safe_token'); expect(html).toContain('Aceitar convite e ver no app');
 expect(html).toContain('#35C8D8');
});
it('conta ativa vai às avaliações; primeira avaliação não inventa variação', () => {
 const html = buildAssessmentEmail({ ...student, user_id: 'active' }, 'QA', current);
 expect(html).toContain('/app/aluno/avaliacoes'); expect(html).not.toContain('/convite/');
 expect(html).toContain('Primeira avaliação'); expect(html).not.toContain('NaN');
});
it('rejeita anexo inválido/grande e aceita somente base64 de PDF até 2 MB', () => {
 expect(validatePdfAttachment(undefined)).toBeUndefined();
 expect(() => validatePdfAttachment(btoa('<html>'))).toThrow();
 expect(() => validatePdfAttachment('A'.repeat(2_800_004))).toThrow();
 expect(validatePdfAttachment(btoa('%PDF-1.3\n%%EOF'))).toEqual({ filename: 'avaliacao-fisica.pdf', content: btoa('%PDF-1.3\n%%EOF') });
});
