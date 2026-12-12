import { afterEach, expect, it, vi } from 'vitest';
import { sendEmail } from './email.ts';
import { jsPDF } from 'jspdf';
import { validatePdfAttachment } from './assessmentEmail.ts';
afterEach(() => vi.unstubAllGlobals());
it('transporta PDF real do jsPDF em base64 mantendo o remetente dos convites', async () => {
 vi.stubGlobal('Deno', { env: { get: (key: string) => key === 'RESEND_API_KEY' ? 'fake-api-key' : undefined } });
 const fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ id: 'simulated' }) });
 vi.stubGlobal('fetch', fetch);
 const pdf = new jsPDF(); pdf.text('Dados ficticios', 10, 10);
 const attachment = validatePdfAttachment(pdf.output('datauristring').split(',')[1])!;
 expect(await sendEmail('qa@example.invalid', 'QA', '<p>QA</p>', [attachment])).toEqual({ sent: true, id: 'simulated' });
 const payload = JSON.parse(fetch.mock.calls[0][1].body);
 expect(payload.from).toBe('FOC Forma <nao-responda@focsmart.com.br>');
 expect(payload.to).toEqual(['qa@example.invalid']);
 expect(atob(payload.attachments[0].content)).toContain('Dados ficticios');
});
it('e-mails existentes continuam sem attachments; falha do provedor não vira sucesso', async () => {
 vi.stubGlobal('Deno', { env: { get: () => 'fake' } });
 const fetch = vi.fn().mockResolvedValue({ ok: false, status: 429, json: async () => ({ message: 'rate limited' }) });
 vi.stubGlobal('fetch', fetch);
 expect((await sendEmail('qa@example.invalid', 'QA', '<p>QA</p>')).sent).toBe(false);
 expect(JSON.parse(fetch.mock.calls[0][1].body)).not.toHaveProperty('attachments');
});
