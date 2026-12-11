import { useEffect, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  CheckCircle2,
  HeartPulse,
  MapPin,
  ShieldCheck,
  Smartphone,
  UserCheck,
} from 'lucide-react';
import { dataService } from '../services/dataService';
import { BIRTH_DATE_INVALID_MESSAGE, isPlausibleBirthDate } from '../domain/birthDate';
import { isPwaStandalone } from '../hooks/usePwaInstall';
import type {
  LinkedTrainerSummary,
  Sex,
  Student,
  StudentOnboardingData,
  UserProfile,
} from '../types/domain';
import { Button, Field, StatusBadge, TextInput } from './ui';
import { PwaInstallStep } from './PwaInstallStep';
import { useToast } from './ToastProvider';
import { PhoneInput } from './PhoneInput';
import { assertValidPhone } from '../domain/phone';

const WEEKDAYS = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'] as const;

interface StudentOnboardingWizardProps {
  actor: UserProfile;
  student: Student;
  onCompleted: (updated: Student) => void;
}

export function StudentOnboardingWizard({
  actor,
  student,
  onCompleted,
}: StudentOnboardingWizardProps) {
  const toast = useToast();
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [trainerSummary, setTrainerSummary] = useState<LinkedTrainerSummary | null>(null);
  const [savedStudent, setSavedStudent] = useState<Student | null>(null);

  // Etapa 1 — Boas-vindas + Quem convidou + Dados & Objetivo
  const [phone, setPhone] = useState(student.phone || '');
  // F5: nunca valor inventado — vem da ficha, do que o próprio aluno já informou, ou vazio
  const [birthDate, setBirthDate] = useState(student.birthDate || actor.birthDate || '');
  const [sex, setSex] = useState<Sex | ''>(student.sex || actor.sex || '');
  const [weightKg, setWeightKg] = useState(
    student.onboardingData?.weightKg ? String(student.onboardingData.weightKg) : ''
  );
  const [heightCm, setHeightCm] = useState(
    student.onboardingData?.heightCm ? String(student.onboardingData.heightCm) : ''
  );
  const [goal, setGoal] = useState(student.goal || '');

  // Etapa 2 — Experiência & Disponibilidade
  const [experienceLevel, setExperienceLevel] = useState<
    StudentOnboardingData['experienceLevel']
  >(student.onboardingData?.experienceLevel ?? 'Iniciante');
  const [availableDays, setAvailableDays] = useState<string[]>(
    student.onboardingData?.availableDays?.length
      ? student.onboardingData.availableDays
      : ['Seg', 'Qua', 'Sex']
  );
  const [preferredTime, setPreferredTime] = useState<StudentOnboardingData['preferredTime']>(
    student.onboardingData?.preferredTime ?? 'Noite'
  );
  const [trainingLocation, setTrainingLocation] = useState<
    StudentOnboardingData['trainingLocation']
  >(student.onboardingData?.trainingLocation ?? 'Academia');

  // Etapa 3 — Saúde / PAR-Q & LGPD
  const [injuries, setInjuries] = useState(student.onboardingData?.injuries ?? '');
  const [medications, setMedications] = useState(student.onboardingData?.medications ?? '');
  const [medicalRestrictions, setMedicalRestrictions] = useState(
    student.onboardingData?.medicalRestrictions ?? ''
  );
  const [parqCleared, setParqCleared] = useState(student.onboardingData?.parqCleared ?? true);
  const [notes, setNotes] = useState(student.onboardingData?.notes ?? '');
  const [healthConsent, setHealthConsent] = useState(student.lgpdHealthConsent);
  const [photoConsent, setPhotoConsent] = useState(student.lgpdPhotoConsent);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    dataService
      .getMyTrainerSummary(actor)
      .then(setTrainerSummary)
      .catch(() => setTrainerSummary(null));
  }, [actor]);

  const toggleDay = (day: string) => {
    setAvailableDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]
    );
  };

  const handleSaveOnboarding = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!healthConsent) {
      setError('O consentimento LGPD para dados de saúde é obrigatório para iniciar seus treinos.');
      return;
    }

    setSaving(true);
    try {
      assertValidPhone(phone, { required: true });
    } catch (err) {
      setSaving(false);
      setError(err instanceof Error ? err.message : 'Telefone inválido.');
      return;
    }

    try {
      const onboardingData: StudentOnboardingData = {
        experienceLevel,
        availableDays,
        preferredTime,
        trainingLocation,
        weightKg: weightKg ? Number(weightKg.replace(',', '.')) : undefined,
        heightCm: heightCm ? Number(heightCm.replace(',', '.')) : undefined,
        injuries: injuries.trim(),
        medications: medications.trim(),
        medicalRestrictions: medicalRestrictions.trim(),
        parqCleared,
        notes: notes.trim() || undefined,
      };

      if (!birthDate || !sex) {
        throw new Error('Informe sua data de nascimento e o sexo biológico.');
      }
      if (!isPlausibleBirthDate(birthDate)) {
        throw new Error(BIRTH_DATE_INVALID_MESSAGE);
      }
      const updated = await dataService.completeStudentOnboarding(actor, student.id, {
        phone,
        birthDate,
        sex,
        goal,
        onboardingData,
        healthConsent,
        photoConsent,
      });

      setSavedStudent(updated);
      toast.success(
        'Perfil salvo com sucesso',
        'Seu personal já recebeu o resumo para montar seu 1º treino e avaliação.'
      );

      // Se já estiver rodando como PWA instalado (display-mode: standalone), pula o passo de instalação
      if (isPwaStandalone()) {
        onCompleted(updated);
      } else {
        setStep(4);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao salvar seu onboarding.';
      setError(msg);
      toast.error('Erro no onboarding', msg);
    } finally {
      setSaving(false);
    }
  };

  const finishAll = () => {
    onCompleted(savedStudent ?? student);
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#16181C] sm:text-3xl">
          Bem-vindo(a), {student.fullName}
        </h1>
        <p className="mt-1 text-sm text-[#4a5058]">
          Complete seu onboarding para que seu personal prescreva o 1º treino e a avaliação física
          com segurança.
        </p>
      </div>

      {/* Card mostrando quem convidou / acompanha o aluno */}
      {trainerSummary && (
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#b7e6ec] bg-[#f2fafb] p-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full border border-[#b7e6ec] bg-[#16181C] text-sm font-bold text-[#35C8D8]">
              {trainerSummary.avatarUrl ? (
                <img
                  src={trainerSummary.avatarUrl}
                  alt={trainerSummary.fullName}
                  className="h-full w-full object-cover"
                />
              ) : (
                trainerSummary.fullName.slice(0, 2).toUpperCase()
              )}
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-[#0E7482]">
                Seu personal trainer no FOC Forma
              </p>
              <p className="truncate font-display text-sm font-bold text-[#16181C]">
                {trainerSummary.fullName}
              </p>
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#4a5058]">
                {trainerSummary.cref && <span>CREF {trainerSummary.cref}</span>}
                {trainerSummary.city && (
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3 w-3 text-[#0E7482]" aria-hidden="true" />
                    {trainerSummary.city}
                  </span>
                )}
              </div>
            </div>
          </div>
          <StatusBadge tone="brand">Vínculo ativo</StatusBadge>
        </section>
      )}

      {/* Barra de progresso das 4 etapas */}
      <ol
        aria-label="Etapas do onboarding"
        className="grid grid-cols-2 gap-2 rounded-xl border border-[#dce1de] bg-white p-2 sm:grid-cols-4"
      >
        {[
          { num: 1 as const, label: '1. Dados e meta' },
          { num: 2 as const, label: '2. Rotina' },
          { num: 3 as const, label: '3. Saúde e LGPD' },
          { num: 4 as const, label: '4. Instalar app' },
        ].map((item) => (
          <li key={item.num}>
            <button
              type="button"
              disabled={item.num === 4 && !savedStudent}
              onClick={() => {
                if (item.num <= 3 || savedStudent) setStep(item.num);
              }}
              className={`flex min-h-10 w-full items-center justify-center rounded-lg px-2 text-xs font-semibold transition-colors ${
                step === item.num
                  ? 'bg-[#16181C] text-white'
                  : step > item.num
                    ? 'bg-[#e6f7f9] text-[#0E7482]'
                    : 'text-[#4a5058] hover:bg-[#f2f4f3] disabled:opacity-50'
              }`}
            >
              {item.label}
            </button>
          </li>
        ))}
      </ol>

      <div className="rounded-xl border border-[#dce1de] bg-white p-6">
        {step === 1 && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-[#0E7482]">
              <UserCheck className="h-5 w-5" aria-hidden="true" />
              <h2 className="font-display text-lg font-bold text-[#16181C]">
                Dados pessoais e objetivo principal
              </h2>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="WhatsApp / Telefone" htmlFor="ob-phone">
                <PhoneInput
                  id="ob-phone"
                  required
                  value={phone}
                  onChange={setPhone}
                  placeholder="(11) 99999-9999"
                />
              </Field>
              <Field label="Data de nascimento" htmlFor="ob-birth">
                <TextInput
                  id="ob-birth"
                  type="date"
                  required
                  value={birthDate}
                  onChange={(e) => setBirthDate(e.target.value)}
                />
              </Field>
              <Field label="Sexo biológico (referência para protocolos)" htmlFor="ob-sex">
                <select
                  id="ob-sex"
                  value={sex}
                  onChange={(e) => setSex(e.target.value as Sex | '')}
                  required
                  className="min-h-11 w-full rounded-lg border border-[#c3cbc6] bg-white px-3 py-2 text-sm text-[#16181C]"
                >
                  <option value="">Selecione</option>
                  <option value="F">Feminino</option>
                  <option value="M">Masculino</option>
                </select>
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Peso atual (kg)" htmlFor="ob-weight">
                  <TextInput
                    id="ob-weight"
                    type="number"
                    step="0.1"
                    min={25}
                    max={300}
                    value={weightKg}
                    onChange={(e) => setWeightKg(e.target.value)}
                    placeholder="Ex.: 72"
                  />
                </Field>
                <Field label="Altura (cm)" htmlFor="ob-height">
                  <TextInput
                    id="ob-height"
                    type="number"
                    min={100}
                    max={240}
                    value={heightCm}
                    onChange={(e) => setHeightCm(e.target.value)}
                    placeholder="Ex.: 175"
                  />
                </Field>
              </div>
            </div>

            <Field label="Qual é o seu principal objetivo agora?" htmlFor="ob-goal">
              <TextInput
                id="ob-goal"
                required
                value={goal}
                onChange={(e) => setGoal(e.target.value)}
                placeholder="Ex.: Hipertrofia, perda de gordura, condicionamento, alívio de dores..."
              />
            </Field>

            <div className="flex justify-end pt-2">
              <Button
                type="button"
                variant="dark"
                onClick={() => {
                  // Nascimento e sexo são do aluno: obrigatórios aqui, sem valor padrão
                  if (!birthDate || !sex) {
                    setError('Informe sua data de nascimento e o sexo biológico para continuar.');
                    return;
                  }
                  // Seletor de data abre em hoje: nascimento = hoje/futuro/idade absurda é engano
                  if (!isPlausibleBirthDate(birthDate)) {
                    setError(BIRTH_DATE_INVALID_MESSAGE);
                    return;
                  }
                  setError(null);
                  setStep(2);
                }}
              >
                Continuar para rotina
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
            {error && (
              <p role="alert" className="text-sm font-medium text-[#B92B27]">
                {error}
              </p>
            )}
          </div>
        )}

        {step === 2 && (
          <div className="space-y-5">
            <h2 className="font-display text-lg font-bold text-[#16181C]">
              Experiência e disponibilidade de treino
            </h2>

            <div>
              <p className="mb-2 text-sm font-medium text-[#16181C]">
                Nível atual de experiência com musculação / treinos
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                {(['Iniciante', 'Intermediário', 'Avançado'] as const).map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => setExperienceLevel(lvl)}
                    className={`min-h-11 rounded-lg border px-3 text-sm font-medium transition-colors ${
                      experienceLevel === lvl
                        ? 'border-[#0E7482] bg-[#e6f7f9] text-[#0E7482]'
                        : 'border-[#dce1de] bg-white text-[#4a5058] hover:text-[#16181C]'
                    }`}
                  >
                    {lvl}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="mb-2 text-sm font-medium text-[#16181C]">
                Dias disponíveis na semana ({availableDays.length} selecionados)
              </p>
              <div className="flex flex-wrap gap-2">
                {WEEKDAYS.map((day) => {
                  const selected = availableDays.includes(day);
                  return (
                    <button
                      key={day}
                      type="button"
                      onClick={() => toggleDay(day)}
                      className={`min-h-11 min-w-12 rounded-lg border px-3 text-xs font-semibold transition-colors ${
                        selected
                          ? 'border-[#16181C] bg-[#16181C] text-white'
                          : 'border-[#dce1de] bg-white text-[#4a5058] hover:text-[#16181C]'
                      }`}
                    >
                      {day}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Horário preferido" htmlFor="ob-time">
                <select
                  id="ob-time"
                  value={preferredTime}
                  onChange={(e) =>
                    setPreferredTime(e.target.value as StudentOnboardingData['preferredTime'])
                  }
                  className="min-h-11 w-full rounded-lg border border-[#c3cbc6] bg-white px-3 py-2 text-sm text-[#16181C]"
                >
                  <option value="Manhã">Manhã</option>
                  <option value="Tarde">Tarde</option>
                  <option value="Noite">Noite</option>
                  <option value="Flexível">Horário flexível</option>
                </select>
              </Field>
              <Field label="Onde você vai treinar?" htmlFor="ob-loc">
                <select
                  id="ob-loc"
                  value={trainingLocation}
                  onChange={(e) =>
                    setTrainingLocation(
                      e.target.value as StudentOnboardingData['trainingLocation']
                    )
                  }
                  className="min-h-11 w-full rounded-lg border border-[#c3cbc6] bg-white px-3 py-2 text-sm text-[#16181C]"
                >
                  <option value="Academia">Academia completa</option>
                  <option value="Condomínio">Academia de condomínio</option>
                  <option value="Em casa">Em casa</option>
                  <option value="Híbrido">Híbrido (academia + casa)</option>
                </select>
              </Field>
            </div>

            <div className="flex justify-between pt-2">
              <Button type="button" variant="secondary" onClick={() => setStep(1)}>
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Voltar
              </Button>
              <Button type="button" variant="dark" onClick={() => setStep(3)}>
                Continuar para saúde e LGPD
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
          </div>
        )}

        {step === 3 && (
          <form onSubmit={handleSaveOnboarding} className="space-y-5">
            <div className="flex items-center gap-2 text-[#0E7482]">
              <HeartPulse className="h-5 w-5" aria-hidden="true" />
              <h2 className="font-display text-lg font-bold text-[#16181C]">
                Saúde, lesões (PAR-Q) e Termo LGPD
              </h2>
            </div>

            <div className="grid grid-cols-1 gap-4">
              <Field
                label="Possui alguma lesão, cirurgia recente ou dor articular?"
                htmlFor="ob-injuries"
              >
                <TextInput
                  id="ob-injuries"
                  value={injuries}
                  onChange={(e) => setInjuries(e.target.value)}
                  placeholder="Ex.: Condromalácia no joelho direito, dor lombar... ou 'Nenhuma'"
                />
              </Field>
              <Field label="Faz uso de medicamentos contínuos?" htmlFor="ob-meds">
                <TextInput
                  id="ob-meds"
                  value={medications}
                  onChange={(e) => setMedications(e.target.value)}
                  placeholder="Informe se houver, ou deixe em branco"
                />
              </Field>
              <Field
                label="Alguma restrição médica para atividade física (PAR-Q)?"
                htmlFor="ob-restr"
              >
                <TextInput
                  id="ob-restr"
                  value={medicalRestrictions}
                  onChange={(e) => setMedicalRestrictions(e.target.value)}
                  placeholder="Ex.: Hipertensão controlada, recomendação cardiológica..."
                />
              </Field>
              <Field label="Mais algum detalhe útil para seu personal?" htmlFor="ob-notes">
                <TextInput
                  id="ob-notes"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Ex.: Preferência por treinos de até 50 minutos"
                />
              </Field>
            </div>

            <label className="flex items-start gap-3 rounded-lg border border-[#dce1de] bg-[#f7f8f7] p-3.5 text-xs text-[#16181C]">
              <input
                type="checkbox"
                checked={parqCleared}
                onChange={(e) => setParqCleared(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[#0E7482]"
              />
              <span>
                Declaro estar apto(a) à prática de atividade física segundo o questionário PAR-Q
                (desmarque caso precise de avaliação médica prévia).
              </span>
            </label>

            {/* Consentimento LGPD — Dados de Saúde e Fotos */}
            <div className="rounded-xl border border-[#b7e6ec] bg-[#f2fafb] p-4 space-y-3">
              <div className="flex items-center gap-2 text-sm font-bold text-[#16181C]">
                <ShieldCheck className="h-4 w-4 text-[#0E7482]" aria-hidden="true" />
                Termo de Consentimento LGPD — Dados de Saúde
              </div>
              <label className="flex items-start gap-3 text-xs text-[#16181C]">
                <input
                  type="checkbox"
                  checked={healthConsent}
                  onChange={(e) => setHealthConsent(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-[#0E7482]"
                />
                <span>
                  <strong>Obrigatório:</strong> autorizo o tratamento dos meus dados sensíveis de
                  saúde (anamnese, avaliações físicas e histórico de treinos) exclusivamente pelo
                  meu personal trainer no FOC Forma, conforme a LGPD (Lei 13.709/2018), sem
                  compartilhamento com terceiros.
                </span>
              </label>

              <label className="flex items-start gap-3 text-xs text-[#16181C]">
                <input
                  type="checkbox"
                  checked={photoConsent}
                  onChange={(e) => setPhotoConsent(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-[#0E7482]"
                />
                <span className="flex items-start gap-1.5">
                  <Camera
                    className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0E7482]"
                    aria-hidden="true"
                  />
                  <span>
                    <strong>Opcional:</strong> autorizo o armazenamento privado de fotos de evolução
                    (frente/lateral/costas) visíveis apenas para mim e meu personal. Posso revogar a
                    qualquer momento em Privacidade LGPD.
                  </span>
                </span>
              </label>
            </div>

            {error && (
              <p role="alert" className="text-sm font-medium text-[#B92B27]">
                {error}
              </p>
            )}

            <div className="flex justify-between pt-2">
              <Button type="button" variant="secondary" onClick={() => setStep(2)}>
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Voltar
              </Button>
              <Button type="submit" variant="primary" disabled={saving}>
                {isPwaStandalone() ? (
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Smartphone className="h-4 w-4" aria-hidden="true" />
                )}
                {saving
                  ? 'Salvando...'
                  : isPwaStandalone()
                    ? 'Concluir onboarding e liberar acesso'
                    : 'Salvar e ir para instalar app'}
              </Button>
            </div>
          </form>
        )}

        {step === 4 && (
          <PwaInstallStep audience="aluno" onDone={finishAll} onSkip={finishAll} />
        )}
      </div>
    </div>
  );
}
