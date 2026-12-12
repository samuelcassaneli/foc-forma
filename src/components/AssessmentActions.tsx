import { useId, useRef, useState } from 'react';
import { FileDown, Mail, Share2 } from 'lucide-react';
import type { PhysicalAssessment, Student, UserProfile } from '../types/domain';
import { buildAssessmentPdfDocument } from '../services/pdfReport';
import { assessmentWhatsAppUrl, shareAssessmentFile } from '../services/assessmentShare';
import { dataService } from '../services/dataService';
import { Button, Field, TextInput } from './ui';
import { ConfirmDialog } from './admin/ConfirmDialog';
import { PresenceBoundary } from './Motion';
import { useToast } from './ToastProvider';

export function AssessmentActions({ actor, student, current, previous, onStudentUpdated }: {
  actor: UserProfile; student: Student; current: PhysicalAssessment; previous?: PhysicalAssessment;
  onStudentUpdated: (student: Student) => void;
}) {
  const toast = useToast();
  const emailId = useId();
  const [email, setEmail] = useState(student.email || '');
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const locked = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const [fallback, setFallback] = useState(false);
  const filename = `foc-forma-avaliacao-${student.fullName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${current.assessedAt}.pdf`;
  const pdf = () => buildAssessmentPdfDocument({ student, current, previous, trainerName: actor.fullName, trainerCref: actor.cref });
  const download = () => {
    try { pdf().save(filename); toast.success('Relatório PDF gerado', 'O download foi iniciado.'); }
    catch { toast.error('Não foi possível gerar o PDF', 'Tente novamente.'); }
  };
  const send = async () => {
    if (locked.current) return;
    const normalized = email.trim().toLowerCase();
    if (normalized.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) { setError('Digite um e-mail válido.'); return; }
    locked.current = true; setBusy(true); setError(null);
    let saved = false;
    try {
      const content = pdf().output('datauristring').split(',')[1];
      if (content.length > 2_800_000) throw new Error('O PDF excede 2 MB. Baixe o relatório e envie pelo WhatsApp.');
      if (normalized !== (student.email || '').trim().toLowerCase()) {
        const updated = await dataService.updateStudent(actor, student.id, { email: normalized });
        onStudentUpdated(updated); saved = true;
      }
      await dataService.sendAssessmentEmail(current.id, content);
      setOpen(false); toast.success('Avaliação enviada por e-mail', `Enviada para ${normalized}, com o PDF em anexo.`);
    } catch (err) {
      const message = `${saved ? 'E-mail salvo na ficha. ' : ''}${err instanceof Error ? err.message : 'Não foi possível enviar. Tente novamente.'}`;
      setError(message); toast.error('Avaliação não enviada', message);
    } finally { setBusy(false); locked.current = false; }
  };
  const share = async () => {
    if (locked.current) return;
    locked.current = true; setBusy(true); setFallback(false);
    try {
      // Synchronous generation preserves the browser user activation required by Web Share.
      const file = new File([pdf().output('blob')], filename, { type: 'application/pdf' });
      const outcome = await shareAssessmentFile(file);
      if (outcome === 'fallback') {
        setFallback(true); download();
        window.open(assessmentWhatsAppUrl(student.phone || ''), '_blank', 'noopener,noreferrer');
      }
      else if (outcome === 'shared') toast.success('Compartilhamento aberto', 'Escolha o WhatsApp para concluir o envio do PDF.');
    } catch { toast.error('Não foi possível gerar o PDF', 'Tente novamente.'); }
    finally { locked.current = false; setBusy(false); }
  };
  return <div className="w-full space-y-3">
    <div className="flex flex-wrap gap-2">
      <Button type="button" variant="dark" onClick={download} disabled={busy}><FileDown className="h-4 w-4" aria-hidden="true" />Exportar Relatório PDF</Button>
      <Button type="button" variant="secondary" disabled={busy} onClick={() => { setEmail(student.email || ''); setError(null); setOpen(true); }}><Mail className="h-4 w-4" aria-hidden="true" />Enviar por e-mail</Button>
      <Button type="button" variant="secondary" disabled={busy} onClick={share}><Share2 className="h-4 w-4" aria-hidden="true" />Enviar pelo WhatsApp</Button>
    </div>
    <p className="text-xs text-ink-secondary">No celular, escolha o WhatsApp na lista de aplicativos para enviar o PDF.</p>
    {fallback && <div role="status" className="foc-enter rounded-control border border-line bg-surface-subtle p-3 text-sm text-ink">
      <p>PDF baixado. Neste navegador, é preciso anexar o arquivo baixado manualmente na conversa.</p>
      <a className="mt-2 inline-flex min-h-11 items-center font-semibold text-brand-ink underline" href={assessmentWhatsAppUrl(student.phone || '')} target="_blank" rel="noopener noreferrer">Abrir WhatsApp e anexar o PDF</a>
      <p className="text-xs text-ink-secondary">{student.phone ? 'O texto da mensagem já está pronto.' : 'Escolha a conversa do aluno no WhatsApp.'}</p>
    </div>}
    <PresenceBoundary>{open && <ConfirmDialog title="Enviar avaliação por e-mail" confirmLabel="Confirmar envio" busy={busy} error={error} onCancel={() => setOpen(false)} onConfirm={send} description={<>
      <p>Confirme o endereço de {student.fullName}. O relatório inclui os dados da avaliação e o PDF em anexo.</p>
      <Field label={student.email ? 'E-mail do aluno' : 'Qual o e-mail do aluno?'} htmlFor={emailId}>
        <TextInput id={emailId} type="email" autoComplete="email" maxLength={254} value={email} disabled={busy || Boolean(student.userId)} onChange={e => setEmail(e.target.value)} />
      </Field>
      <p className="text-xs">{student.userId ? 'Este é o e-mail da conta ativa. Para trocar, o aluno precisa atualizar o endereço da própria conta.' : 'Se você alterar o endereço, ele será salvo na ficha do aluno antes do envio.'}</p>
    </>} />}</PresenceBoundary>
  </div>;
}
