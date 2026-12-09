import { useState } from 'react';
import { Camera, CheckCircle2, Lock, ShieldCheck } from 'lucide-react';
import { dataService } from '../services/dataService';
import type { Student, UserProfile } from '../types/domain';
import { Button, formatDatePtBr, StatusBadge } from './ui';

export function LgpdPrivacyPanel({
  actor,
  student,
  onUpdated,
  blocking = false,
}: {
  actor: UserProfile;
  student: Student;
  onUpdated: (updated: Student) => void;
  blocking?: boolean;
}) {
  const [healthConsent, setHealthConsent] = useState(student.lgpdHealthConsent);
  const [photoConsent, setPhotoConsent] = useState(student.lgpdPhotoConsent);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSave = async () => {
    setError(null);
    setSavedMsg(null);
    if (blocking && !healthConsent) {
      setError(
        'Para acompanhar treinos e avaliações físicas no aplicativo, é necessário autorizar o tratamento dos seus dados de saúde.'
      );
      return;
    }
    setSaving(true);
    try {
      const updated = await dataService.recordLgpdConsent(actor, student.id, {
        healthConsent,
        photoConsent,
      });
      onUpdated(updated);
      setSavedMsg('Preferências de privacidade e consentimento LGPD registradas com sucesso.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar consentimento.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="rounded-xl border border-[#dce1de] bg-white p-6 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h2 className="font-display text-xl font-bold text-[#16181C]">
            {blocking
              ? 'Termo de Consentimento LGPD — Dados de Saúde'
              : 'Privacidade e Consentimento LGPD'}
          </h2>
          <p className="max-w-2xl text-sm text-[#4a5058]">
            Seus dados físicos (anamnese, medidas, composição corporal e histórico de cargas) são
            dados pessoais sensíveis (Lei nº 13.709/2018 — LGPD). Eles ficam acessíveis somente a
            você e ao seu personal trainer, sem compartilhamento com terceiros.
          </p>
        </div>
        <StatusBadge tone={student.lgpdHealthConsent ? 'success' : 'warning'}>
          {student.lgpdHealthConsent ? 'Consentimento ativo' : 'Consentimento pendente'}
        </StatusBadge>
      </div>

      <div className="space-y-3">
        <label className="flex items-start gap-3.5 rounded-lg border border-[#dce1de] bg-[#f7f8f7] p-4">
          <input
            type="checkbox"
            checked={healthConsent}
            onChange={(e) => setHealthConsent(e.target.checked)}
            className="mt-1 h-5 w-5 accent-[#0E7482]"
          />
          <div className="space-y-1 text-sm">
            <span className="flex items-start gap-2 font-semibold text-[#16181C]">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#0E7482]" aria-hidden="true" />
              Autorizo o tratamento dos meus dados de saúde (Obrigatório)
            </span>
            <p className="text-xs leading-relaxed text-[#4a5058]">
              Inclui apenas o mínimo necessário para prescrição de treinos e avaliação física
              (anamnese, peso, altura, circunferências, dobras cutâneas e evolução de cargas).
            </p>
            {student.lgpdHealthConsentAt && (
              <p className="text-xs text-[#157F4C]">
                Registrado em {formatDatePtBr(student.lgpdHealthConsentAt)}
              </p>
            )}
          </div>
        </label>

        <label className="flex items-start gap-3.5 rounded-lg border border-[#dce1de] bg-[#f7f8f7] p-4">
          <input
            type="checkbox"
            checked={photoConsent}
            onChange={(e) => setPhotoConsent(e.target.checked)}
            className="mt-1 h-5 w-5 accent-[#0E7482]"
          />
          <div className="space-y-1 text-sm">
            <span className="flex items-start gap-2 font-semibold text-[#16181C]">
              <Camera className="mt-0.5 h-4 w-4 shrink-0 text-[#0E7482]" aria-hidden="true" />
              Autorizo o armazenamento privado de fotos de evolução (Opcional)
            </span>
            <p className="text-xs leading-relaxed text-[#4a5058]">
              Fotos de acompanhamento (frente, lateral e costas) ficam em armazenamento privado e
              só podem ser enviadas pelo seu personal se esta autorização estiver ativa. Você pode
              revogar a qualquer momento.
            </p>
            {student.lgpdPhotoConsentAt && (
              <p className="text-xs text-[#157F4C]">
                Autorizado em {formatDatePtBr(student.lgpdPhotoConsentAt)}
              </p>
            )}
          </div>
        </label>
      </div>

      {error && (
        <p role="alert" className="rounded-lg bg-[#fdecec] px-3.5 py-2.5 text-sm text-[#B92B27]">
          {error}
        </p>
      )}
      {savedMsg && (
        <p className="inline-flex items-center gap-2 rounded-lg bg-[#e7f5ee] px-3.5 py-2.5 text-sm text-[#157F4C]">
          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
          {savedMsg}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#dce1de] pt-4">
        <span className="inline-flex items-center gap-1.5 text-xs text-[#4a5058]">
          <Lock className="h-3.5 w-3.5" aria-hidden="true" />
          Isolamento por perfil garantido via Row Level Security (RLS)
        </span>
        <Button type="button" variant="primary" disabled={saving} onClick={handleSave}>
          {saving ? 'Salvando...' : blocking ? 'Confirmar e acessar meus treinos' : 'Salvar preferências LGPD'}
        </Button>
      </div>
    </section>
  );
}
