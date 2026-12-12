import { beforeEach, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ auth: vi.fn(), admin: vi.fn(), send: vi.fn(), configured: vi.fn() }));
vi.mock('../_shared/supabase.ts', () => ({ getAuthedProfile: mocks.auth, getAdminClient: mocks.admin }));
vi.mock('../_shared/email.ts', async (original) => ({ ...await original<typeof import('../_shared/email.ts')>(), sendEmail: mocks.send, isEmailConfigured: mocks.configured }));
vi.stubGlobal('Deno', { serve: vi.fn(), env: { get: () => undefined } });
const { handleAssessmentEmail } = await import('./index.ts');
const id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
let assessments: Record<string, unknown>[];
let students: Record<string, unknown>[];
beforeEach(() => {
 vi.clearAllMocks();
 mocks.auth.mockResolvedValue({ user: { id: 'trainer' }, profile: { role: 'personal', full_name: 'Personal QA' } });
 mocks.send.mockResolvedValue({ sent: true, id: 'simulated' }); mocks.configured.mockReturnValue(true);
 assessments = [{ id, trainer_id: 'trainer', student_id: 'student', assessed_at: '2026-12-12', created_at: '2026-12-12T12:00:00Z', weight_kg: 70 }];
 students = [{ id: 'student', trainer_id: 'trainer', full_name: 'QA', email: 'qa@example.invalid', invite_token: 'trusted_token', user_id: null }];
 mocks.admin.mockReturnValue({ from: (table: string) => {
   let rows = table === 'students' ? students : assessments;
   const q = { select: () => q, eq: (key: string, value: unknown) => { rows = rows.filter(r => r[key] === value); return q; },
    lte: () => q, order: () => q, maybeSingle: async () => ({ data: rows[0] || null }),
    then: (resolve: (v: unknown) => unknown) => Promise.resolve({ data: rows }).then(resolve) };
   return q;
 } });
});
const request = (body: unknown = { assessmentId: id }) => new Request('https://local.invalid', { method: 'POST', body: JSON.stringify(body) });
it('ignora destino, conteúdo e convite forjados; usa apenas banco autorizado', async () => {
 const response = await handleAssessmentEmail(request({ assessmentId: id, email: 'attacker@example.invalid', inviteToken: 'forged', recommendations: 'FORGED' }));
 expect(response.status).toBe(200);
 expect(mocks.send).toHaveBeenCalledWith('qa@example.invalid', expect.any(String), expect.stringContaining('/convite/trusted_token'), undefined);
 expect(mocks.send.mock.calls[0][2]).not.toContain('FORGED');
});
it.each(['assessment', 'student'])('nega %s de outro personal antes de enviar', async target => {
 (target === 'assessment' ? assessments : students)[0].trainer_id = 'other';
 expect((await handleAssessmentEmail(request())).status).toBe(404);
 expect(mocks.send).not.toHaveBeenCalled();
});
it('nega usuário anônimo e aluno', async () => {
 mocks.auth.mockResolvedValue(null); expect((await handleAssessmentEmail(request())).status).toBe(401);
 mocks.auth.mockResolvedValue({ user: { id: 'trainer' }, profile: { role: 'aluno' } });
 expect((await handleAssessmentEmail(request())).status).toBe(403); expect(mocks.admin).not.toHaveBeenCalled();
});
it('rejeita PDF inválido, corpo nulo, payload acima do limite e e-mail ausente', async () => {
 expect((await handleAssessmentEmail(request({ assessmentId: id, pdfBase64: btoa('not pdf') }))).status).toBe(400);
 expect((await handleAssessmentEmail(request(null))).status).toBe(400);
 expect((await handleAssessmentEmail(request({ assessmentId: id, pdfBase64: 'A'.repeat(2_810_001) }))).status).toBe(413);
 students[0].email = null; expect((await handleAssessmentEmail(request())).status).toBe(400);
 expect(mocks.send).not.toHaveBeenCalled();
});
it('propaga falha do provedor e envia anexo validado sem nome arbitrário', async () => {
 mocks.send.mockResolvedValue({ sent: false });
 const pdf = btoa('%PDF-1.3\n%%EOF');
 expect((await handleAssessmentEmail(request({ assessmentId: id, pdfBase64: pdf }))).status).toBe(502);
 expect(mocks.send.mock.calls[0][3]).toEqual([{ filename: 'avaliacao-fisica.pdf', content: pdf }]);
});
it('indica configuração ausente sem chamar provedor', async () => {
 mocks.configured.mockReturnValue(false);
 expect(await (await handleAssessmentEmail(request())).json()).toEqual({ sent: false, reason: 'email_not_configured' });
 expect(mocks.send).not.toHaveBeenCalled();
});
