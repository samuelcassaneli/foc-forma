import { afterEach, expect, it, vi } from 'vitest';
import { shareAssessmentFile, assessmentWhatsAppUrl } from './assessmentShare';
afterEach(() => vi.unstubAllGlobals());
it('compartilha o arquivo PDF real, sem converter em link', async () => {
 const share = vi.fn().mockResolvedValue(undefined);
 vi.stubGlobal('navigator', { canShare: () => true, share });
 const file = new File(['%PDF-1.3'], 'avaliacao.pdf', { type: 'application/pdf' });
 expect(await shareAssessmentFile(file)).toBe('shared');
 expect(share).toHaveBeenCalledWith(expect.objectContaining({ files: [file] }));
});
it('sem suporte orienta fallback; cancelar não baixa nem abre WhatsApp', async () => {
 const file = new File(['%PDF-1.3'], 'avaliacao.pdf');
 vi.stubGlobal('navigator', {});
 expect(await shareAssessmentFile(file)).toBe('fallback');
 vi.stubGlobal('navigator', { canShare: () => true, share: () => Promise.reject(new DOMException('', 'AbortError')) });
 expect(await shareAssessmentFile(file)).toBe('cancelled');
});
it('falha de compartilhamento permite fallback e normaliza telefone brasileiro', async () => {
 vi.stubGlobal('navigator', { canShare: () => true, share: () => Promise.reject(new Error('unsupported')) });
 expect(await shareAssessmentFile(new File(['pdf'], 'a.pdf'))).toBe('fallback');
 expect(assessmentWhatsAppUrl('(11) 99999-0000')).toContain('wa.me/5511999990000?text=');
 expect(assessmentWhatsAppUrl('')).toContain('wa.me/?text=');
});
