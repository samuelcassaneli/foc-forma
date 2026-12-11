import { useEffect, useState, type FormEvent } from 'react';
import { Camera, CheckCircle2, HeartPulse, MapPin, ShieldCheck, Smartphone } from 'lucide-react';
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
import { Button, Card, Field, StatusBadge, TextInput } from './ui';
import { PwaInstallStep } from './PwaInstallStep';
import { useToast } from './ToastProvider';

const GOAL_OPTIONS = ['Emagrecer', 'Hipertrofia', 'Condicionamento', 'Saúde'] as const;
const OTHER_GOAL = 'Outro';

interface StudentOnboardingWizardProps {
  actor: UserProfile;
  student: Student;
  onCompleted: (updated: Student) => void;
}

function initialGoal(goal: string): { choice: string; other: string } {
  const g = goal.trim();
  if (!g) return { choice: '', other: '' };
  if ((GOAL_OPTIONS as readonly string[]).includes(g)) return { choice: g, other: '' };
  return { choice: OTHER_GOAL, other: g };
}

export function StudentOnboardingWizard({
  actor,
  student,
  onCompleted,
}: StudentOnboardingWizardProps) {
  const toast = useToast();
  const [installStep, setInstallStep] = useState(false);
  const [trainerSummary, setTrainerSummary] = useState<LinkedTrainerSummary | null>(null);
  const [savedStudent, setSavedStudent] = useState<Student | null>(null);

  // Nunca valor inventado: vem da ficha, do que o próprio aluno já informou, ou vazio
  const [birthDate, setBirthDate] = useState(student.birthDate || actor.birthDate || '');
  const [sex, setSex] = useState<Sex | ''>(student.sex || actor.sex || '');
  const initial = initialGoal(student.goal || '');
  const [goalChoice, setGoalChoice] = useState(initial.choice);
  const [goalOther, setGoalOther] = useState(initial.other);

  // PAR-Q em uma pergunta
  const [parqAnswer, setParqAnswer] = useState<'sim' | 'nao' | ''>(
    student.onboardingData ? (student.onboardingData.parqCleared ? 'nao' : 'sim') : ''
  );
  const [parqNote, setParqNote] = useState(student.onboardingData?.medicalRestrictions ?? '');

  // Opcionais (Mais detalhes)
  const [experienceLevel, setExperienceLevel] = useState<
    StudentOnboardingData['experienceLevel']
  >(student.onboardingData?.experienceLevel);
  const [weightKg, setWeightKg] = useState(
    student.onboardingData?.weightKg ? String(student.onboardingData.weightKg) : ''
  );
  const [heightCm, setHeightCm] = useState(
    student.onboardingData?.heightCm ? String(student.onboardingData.heightCm) : ''
  );
  const [medications, setMedications] = useState(student.onboardingData?.medications ?? '');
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

  const handleSaveOnboarding = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!birthDate || !sex) {
      setError('Informe sua data de nascimento e o sexo biológico.');
      return;
    }
    if (!isPlausibleBirthDate(birthDate)) {
      setError(BIRTH_DATE_INVALID_MESSAGE);
      return;
    }
    if (!parqAnswer) {
      setError('Responda a pergunta de saúde (Sim ou Não).');
      return;
    }
    if (!healthConsent) {
      setError('O consentimento LGPD para dados de saúde é obrigatório para iniciar seus treinos.');
      return;
    }

    const goal = goalChoice === OTHER_GOAL ? goalOther.trim() : goalChoice;
    const parqCleared = parqAnswer === 'nao';
    const previous = student.onboardingData;

    setSaving(true);
    try {
      const onboardingData: StudentOnboardingData = {
        experienceLevel,
        availableDays: previous?.availableDays ?? [],
        preferredTime: previous?.preferredTime,
        trainingLocation: previous?.trainingLocation,
        weightKg: weightKg ? Number(weightKg.replace(',', '.')) : undefined,
        heightCm: heightCm ? Number(heightCm.replace(',', '.')) : undefined,
        injuries: previous?.injuries ?? '',
        medications: medications.trim(),
        medicalRestrictions: parqCleared ? '' : parqNote.trim(),
        parqCleared,
        notes: notes.trim() || undefined,
      };

      const updated = await dataService.completeStudentOnboarding(actor, student.id, {
        phone: student.phone || '',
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

      if (isPwaStandalone()) {
        onCompleted(updated);
      } else {
        setInstallStep(true);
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

  const choiceClass = (active: boolean) =>
    `min-h-11 rounded-full border px-4 text-sm font-medium transition-colors active:scale-[0.98] ${
      active
        ? 'border-[#0E7482] bg-[#0E7482] text-white shadow-[var(--shadow-card)]'
        : 'border-[#dce1de] bg-white text-[#4a5058] hover:border-[#0E7482] hover:text-[#16181C]'
    }`;

  return (
    <div className="foc-enter mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#16181C] sm:text-3xl">
          Bem-vindo(a), {student.fullName}
        </h1>
        <p className="mt-1 text-sm text-[#4a5058]">
          Poucas informações e você já começa a treinar.
        </p>
      </div>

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

      <Card className="p-6">
        {installStep ? (
          <PwaInstallStep audience="aluno" onDone={finishAll} onSkip={finishAll} />
        ) : (
          <form onSubmit={handleSaveOnboarding} className="space-y-5" noValidate>
            <h2 className="font-display text-lg font-bold text-[#16181C]">Seu perfil de treino</h2>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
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
            </div>

            <div>
              <p className="mb-2 text-sm font-medium text-[#16181C]">Qual é o seu objetivo?</p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                {[...GOAL_OPTIONS, OTHER_GOAL].map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    aria-pressed={goalChoice === opt}
                    onClick={() => setGoalChoice(opt)}
                    className={choiceClass(goalChoice === opt)}
                  >
                    {opt}
                  </button>
                ))}
              </div>
              {goalChoice === OTHER_GOAL && (
                <div className="mt-3">
                  <Field label="Conte seu objetivo" htmlFor="ob-goal-other">
                    <TextInput
                      id="ob-goal-other"
                      value={goalOther}
                      onChange={(e) => setGoalOther(e.target.value)}
                      placeholder="Ex.: alívio de dores, preparação para corrida"
                    />
                  </Field>
                </div>
              )}
            </div>

            <div>
              <div className="mb-2 flex items-center gap-2 text-[#0E7482]">
                <HeartPulse className="h-4 w-4" aria-hidden="true" />
                <p className="text-sm font-medium text-[#16181C]">
                  Algum médico já disse que você tem problema de coração, pressão, dor no peito ou
                  outra condição que limite exercício?
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  aria-pressed={parqAnswer === 'nao'}
                  onClick={() => setParqAnswer('nao')}
                  className={choiceClass(parqAnswer === 'nao')}
                >
                  Não
                </button>
                <button
                  type="button"
                  aria-pressed={parqAnswer === 'sim'}
                  onClick={() => setParqAnswer('sim')}
                  className={choiceClass(parqAnswer === 'sim')}
                >
                  Sim
                </button>
              </div>
              {parqAnswer === 'sim' && (
                <div className="mt-3">
                  <Field label="Conte rapidamente (opcional)" htmlFor="ob-parq-note">
                    <TextInput
                      id="ob-parq-note"
                      value={parqNote}
                      onChange={(e) => setParqNote(e.target.value)}
                      placeholder="Ex.: hipertensão controlada, recomendação cardiológica"
                    />
                  </Field>
                </div>
              )}
            </div>

            <details className="rounded-lg border border-[#dce1de] bg-[#f7f8f7] p-3">
              <summary className="cursor-pointer text-sm font-semibold text-[#16181C]">
                Mais detalhes (opcional)
              </summary>
              <div className="mt-4 space-y-4">
                <div>
                  <p className="mb-2 text-sm font-medium text-[#16181C]">Experiência com treino</p>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    {(['Iniciante', 'Intermediário', 'Avançado'] as const).map((lvl) => (
                      <button
                        key={lvl}
                        type="button"
                        onClick={() => setExperienceLevel(lvl)}
                        className={choiceClass(experienceLevel === lvl)}
                      >
                        {lvl}
                      </button>
                    ))}
                  </div>
                </div>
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
                    />
                  </Field>
                </div>
                <Field label="Medicamentos de uso contínuo" htmlFor="ob-meds">
                  <TextInput
                    id="ob-meds"
                    value={medications}
                    onChange={(e) => setMedications(e.target.value)}
                  />
                </Field>
                <Field label="Algo mais para seu personal?" htmlFor="ob-notes">
                  <TextInput
                    id="ob-notes"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                  />
                </Field>
              </div>
            </details>

            <div className="space-y-3 rounded-xl border border-[#b7e6ec] bg-[#f2fafb] p-4">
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

            <div className="flex justify-end pt-2">
              <Button type="submit" variant="primary" disabled={saving}>
                {isPwaStandalone() ? (
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Smartphone className="h-4 w-4" aria-hidden="true" />
                )}
                {saving ? 'Salvando...' : 'Começar a treinar'}
              </Button>
            </div>
          </form>
        )}
      </Card>
    </div>
  );
}
