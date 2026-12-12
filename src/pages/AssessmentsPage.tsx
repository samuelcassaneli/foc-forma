import { AssessmentActions } from '../components/AssessmentActions';
import { Collapse } from '../components/Motion';
import { isPlausibleBirthDate } from '../domain/birthDate';
import { useEffect, useMemo, useState, useRef, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Camera,
  CheckCircle2,
  ClipboardCheck,
  FileDown,
  Lock,
  Plus,
  ShieldAlert,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../components/ToastProvider';
import { EmptyStudentState } from '../components/EmptyStudentState';
import {
  calculateAge,
  formatAgeSex,
  calculateBodyComposition,
  compareAssessments,
  getRequiredSkinfoldFields,
} from '../domain/assessment';
import { dataService } from '../services/dataService';
import { downloadAssessmentPdf } from '../services/pdfReport';
import type {
  AssessmentProtocol,
  Circumferences,
  PhotoAngle,
  PhysicalAssessment,
  Skinfolds,
  Student,
} from '../types/domain';
import {
  PageSkeleton,
  ErrorState,
  Button,
  Card,
  EmptyState,
  Field,
  formatDatePtBr,
  ICON_STROKE,
  SelectInput,
  StatusBadge,
  TextArea,
  TextInput,
} from '../components/ui';
import { todayIsoLocal } from '../lib/dates';

export function AssessmentsPage() {
  const { user } = useAuth();
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const isTrainer = user?.role === 'personal';

  const [students, setStudents] = useState<Student[]>([]);
  const [loadingDetails, setLoadingDetails] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const loadSeq = useRef(0);
  const [loadingStudents, setLoadingStudents] = useState(true);
  const [selectedStudentId, setSelectedStudentId] = useState<string>(
    searchParams.get('aluno') || ''
  );
  const [assessments, setAssessments] = useState<PhysicalAssessment[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Estado do formulário de nova avaliação
  const [assessedAt, setAssessedAt] = useState(todayIsoLocal());
  const [protocol, setProtocol] = useState<AssessmentProtocol>('pollock_3');
  const [weightKg, setWeightKg] = useState(70);
  const [heightCm, setHeightCm] = useState(170);
  const [circ, setCirc] = useState<Circumferences>({
    chestCm: 92,
    waistCm: 78,
    abdomenCm: 83,
    hipCm: 98,
    rightArmCm: 31,
    leftArmCm: 31,
    rightThighCm: 56,
    leftThighCm: 56,
    calfCm: 36,
  });
  const [skinfolds, setSkinfolds] = useState<Skinfolds>({
    chestMm: 12,
    midaxillaryMm: 14,
    tricepsMm: 16,
    subscapularMm: 14,
    abdomenMm: 20,
    suprailiacMm: 16,
    thighMm: 22,
  });
  const [goals, setGoals] = useState('Evolução de composição corporal e força');
  const [injuries, setInjuries] = useState('Sem restrições atuais');
  const [medications, setMedications] = useState('Nenhum');
  const [activityLevel, setActivityLevel] =
    useState<PhysicalAssessment['anamnesis']['activityLevel']>('Intermediário');
  const [sleepHours, setSleepHours] = useState(7.5);
  const [parqCleared, setParqCleared] = useState(true);
  const [recommendations, setRecommendations] = useState('');
  const [photoFiles, setPhotoFiles] = useState<Partial<Record<PhotoAngle, File>>>({});

  useEffect(() => {
    if (!user) return;
    setLoadingStudents(true);
    dataService
      .listStudents(user)
      .then((list) => {
        setStudents(list);
        const fromUrl = searchParams.get('aluno');
        const valid = fromUrl && list.some((s) => s.id === fromUrl) ? fromUrl : list[0]?.id || '';
        setSelectedStudentId(valid);
      })
      .catch(() => setLoadError(true))
      .finally(() => setLoadingStudents(false));
  }, [user]);

  const loadAssessments = async (studentId: string) => {
    if (!user || !studentId) return;
    const seq = ++loadSeq.current;
    setLoadingDetails(true); setLoadError(false);
    try {
      const list = await dataService.listAssessments(user, studentId);
      if (seq === loadSeq.current) setAssessments(list);
    } catch { if (seq === loadSeq.current) setLoadError(true); }
    finally { if (seq === loadSeq.current) setLoadingDetails(false); }
  };

  useEffect(() => {
    if (selectedStudentId) {
      loadAssessments(selectedStudentId);
    }
  }, [user, selectedStudentId]);

  const selectedStudent = students.find((s) => s.id === selectedStudentId) ?? null;

  // Sem nascimento/sexo informados pelo aluno não há cálculo (nunca valor inventado)
  // (data implausível, ex.: hoje, conta como não informada)
  const missingBirthSex = Boolean(
    selectedStudent &&
      (!selectedStudent.birthDate ||
        !selectedStudent.sex ||
        !isPlausibleBirthDate(selectedStudent.birthDate, assessedAt))
  );
  const livePreview = useMemo(() => {
    if (!selectedStudent || !selectedStudent.birthDate || !selectedStudent.sex || missingBirthSex) {
      return null;
    }
    const age = calculateAge(selectedStudent.birthDate, assessedAt);
    return calculateBodyComposition({
      weightKg,
      heightCm,
      ageYears: age,
      sex: selectedStudent.sex,
      protocol,
      skinfolds,
      circumferences: circ,
    });
  }, [selectedStudent, assessedAt, weightKg, heightCm, protocol, skinfolds, circ, missingBirthSex]);

  const requiredFields = selectedStudent?.sex
    ? getRequiredSkinfoldFields(protocol, selectedStudent.sex)
    : [];

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || !selectedStudent) return;
    setError(null);
    setFeedback(null);
    setSaving(true);
    try {
      const photos = (Object.entries(photoFiles) as Array<[PhotoAngle, File | undefined]>)
        .filter(([, f]) => Boolean(f))
        .map(([angle, file]) => ({ angle, file: file! }));

      await dataService.createAssessment(user, {
        studentId: selectedStudent.id,
        assessedAt,
        protocol,
        anamnesis: {
          goals,
          injuries,
          medications,
          activityLevel,
          sleepHours,
          parqCleared,
        },
        weightKg,
        heightCm,
        circumferences: circ,
        skinfolds,
        recommendations,
        photos,
      });

      await loadAssessments(selectedStudent.id);
      setShowForm(false);
      setPhotoFiles({});
      setRecommendations('');
      const msg =
        'Avaliação física registrada com composição corporal calculada e pronta para PDF.';
      setFeedback(msg);
      toast.success('Avaliação física salva', msg);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao registrar avaliação.';
      setError(msg);
      toast.error('Não foi possível salvar a avaliação', msg);
    } finally {
      setSaving(false);
    }
  };

  const handleToggleNewAssessment = () => {
    setError(null);
    if (!selectedStudent) {
      toast.warning(
        'Cadastre um aluno primeiro',
        'Vincule ou cadastre pelo menos um aluno antes de registrar uma avaliação física.'
      );
      return;
    }
    setShowForm((prev) => !prev);
  };

  const handleExportPdf = (assessment: PhysicalAssessment, idx: number) => {
    if (!selectedStudent || !user) return;
    const previous = assessments[idx + 1];
    downloadAssessmentPdf({
      student: selectedStudent,
      current: assessment,
      previous,
      trainerName: isTrainer ? user.fullName : 'Personal Responsável FOC Forma',
      trainerCref: user.cref,
    });
    toast.success('Relatório PDF gerado', 'O download do relatório da avaliação foi iniciado.');
  };

  if (loadingStudents || loadingDetails) return <PageSkeleton label="Carregando avaliações..." />;
  if (loadError) return <ErrorState title="Não foi possível carregar as avaliações." onRetry={() => window.location.reload()} />;
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-ink sm:text-3xl">
            {isTrainer ? 'Avaliação Física Completa' : 'Minhas Avaliações Físicas'}
          </h1>
          <p className="mt-1 text-sm text-ink-secondary">
            {isTrainer
              ? 'Anamnese, circunferências, protocolo Jackson & Pollock (3 ou 7 dobras), fotos autorizadas e relatório PDF.'
              : 'Resultados da sua composição corporal, comparação histórica e relatório PDF para download.'}
          </p>
        </div>

        {isTrainer && (
          <Button
            type="button"
            variant={showForm ? 'secondary' : 'primary'}
            onClick={handleToggleNewAssessment}
          >
            {showForm ? (
              <>
                <X className="h-4 w-4" strokeWidth={ICON_STROKE} aria-hidden="true" />
                Fechar formulário
              </>
            ) : (
              <>
                <Plus className="h-4 w-4" strokeWidth={ICON_STROKE} aria-hidden="true" />
                Nova avaliação
              </>
            )}
          </Button>
        )}
      </div>

      {/* Aviso claro quando o Personal ainda não possui alunos vinculados */}
      {isTrainer && !loadingStudents && students.length === 0 && (
        <EmptyStudentState
          title="Nenhum aluno vinculado para avaliar"
          description="Para realizar uma nova avaliação física (anamnese, medidas e protocolo Pollock 3/7), primeiro cadastre um aluno na aba Alunos."
          actionLabel="Cadastrar primeiro aluno"
        />
      )}

      {/* Seletor de aluno (somente Personal) */}
      {isTrainer && students.length > 0 && (
        <div className="max-w-md">
          <Field label="Selecionar aluno" htmlFor="ass-student">
            <SelectInput
              id="ass-student"
              value={selectedStudentId}
              onChange={(e) => {
                setSelectedStudentId(e.target.value);
                setSearchParams({ aluno: e.target.value });
              }}
            >
              {students.map((st) => (
                <option key={st.id} value={st.id}>
                  {st.fullName} ({st.sex === 'F' ? 'Feminino' : 'Masculino'})
                </option>
              ))}
            </SelectInput>
          </Field>
        </div>
      )}

      {feedback && (
        <div
          role="status"
          className="inline-flex w-full items-center gap-2 rounded-control border border-success-line bg-success-soft px-4 py-3 text-sm text-success"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          {feedback}
        </div>
      )}

      {/* Formulário de Nova Avaliação Física (Personal) */}
      <Collapse open={Boolean(isTrainer && showForm && selectedStudent)}>{isTrainer && showForm && selectedStudent && (<form
          onSubmit={handleSubmit}
          className="foc-enter space-y-6 rounded-card border border-line bg-surface p-5 shadow-card sm:p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
            <div>
              <h2 className="font-display text-lg font-bold text-ink">
                Nova avaliação — {selectedStudent.fullName}
              </h2>
              <p className="text-xs text-ink-secondary">
                {formatAgeSex(selectedStudent.birthDate, selectedStudent.sex, assessedAt)}
              </p>
              {missingBirthSex && (
                <p role="alert" className="mt-2 rounded-control bg-warning-soft p-2 text-xs text-warning">
                  Falta a data de nascimento ou o sexo (ou a data está incorreta). O aluno informa no
                  onboarding dele; sem
                  esses dados não dá para calcular a composição corporal.
                </p>
              )}
            </div>
            <StatusBadge tone={selectedStudent.lgpdPhotoConsent ? 'brand' : 'warning'}>
              {selectedStudent.lgpdPhotoConsent
                ? 'Fotos LGPD autorizadas'
                : 'Fotos bloqueadas (sem consentimento LGPD)'}
            </StatusBadge>
          </div>

          {/* 1. Dados gerais + Protocolo */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="Data da avaliação" htmlFor="ass-date">
              <TextInput
                id="ass-date"
                type="date"
                required
                value={assessedAt}
                onChange={(e) => setAssessedAt(e.target.value)}
              />
            </Field>
            <Field label="Protocolo de dobras" htmlFor="ass-protocol">
              <SelectInput
                id="ass-protocol"
                value={protocol}
                onChange={(e) => setProtocol(e.target.value as AssessmentProtocol)}
              >
                <option value="pollock_3">Jackson &amp; Pollock 3 dobras</option>
                <option value="pollock_7">Jackson &amp; Pollock 7 dobras</option>
              </SelectInput>
            </Field>
            <Field label="Peso (kg)" htmlFor="ass-weight">
              <TextInput
                id="ass-weight"
                type="number"
                step={0.1}
                min={30}
                max={250}
                required
                value={weightKg}
                onChange={(e) => setWeightKg(Number(e.target.value))}
              />
            </Field>
            <Field label="Altura (cm)" htmlFor="ass-height">
              <TextInput
                id="ass-height"
                type="number"
                step={0.5}
                min={120}
                max={230}
                required
                value={heightCm}
                onChange={(e) => setHeightCm(Number(e.target.value))}
              />
            </Field>
          </div>

          {/* 2. Anamnese */}
          <div className="space-y-3 border-t border-line pt-4">
            <h3 className="font-display text-sm font-bold text-ink">Anamnese</h3>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <Field label="Objetivos" htmlFor="an-goals">
                <TextInput id="an-goals" value={goals} onChange={(e) => setGoals(e.target.value)} />
              </Field>
              <Field label="Lesões / Restrições articulares" htmlFor="an-inj">
                <TextInput
                  id="an-inj"
                  value={injuries}
                  onChange={(e) => setInjuries(e.target.value)}
                />
              </Field>
              <Field label="Medicamentos em uso" htmlFor="an-med">
                <TextInput
                  id="an-med"
                  value={medications}
                  onChange={(e) => setMedications(e.target.value)}
                />
              </Field>
              <Field label="Nível atual de atividade" htmlFor="an-lvl">
                <SelectInput
                  id="an-lvl"
                  value={activityLevel}
                  onChange={(e) =>
                    setActivityLevel(
                      e.target.value as PhysicalAssessment['anamnesis']['activityLevel']
                    )
                  }
                >
                  <option value="Sedentário">Sedentário</option>
                  <option value="Iniciante">Iniciante</option>
                  <option value="Intermediário">Intermediário</option>
                  <option value="Avançado">Avançado</option>
                </SelectInput>
              </Field>
              <Field label="Horas médias de sono" htmlFor="an-sleep">
                <TextInput
                  id="an-sleep"
                  type="number"
                  step={0.5}
                  min={3}
                  max={14}
                  value={sleepHours}
                  onChange={(e) => setSleepHours(Number(e.target.value))}
                />
              </Field>
              <div className="flex items-end pb-2">
                <label className="inline-flex items-center gap-2 text-sm text-ink">
                  <input
                    type="checkbox"
                    checked={parqCleared}
                    onChange={(e) => setParqCleared(e.target.checked)}
                    className="h-4 w-4 accent-brand-ink"
                  />
                  PAR-Q sem restrição para exercício
                </label>
              </div>
            </div>
          </div>

          {/* 3. Dobras Cutâneas (dinâmicas por protocolo + sexo) */}
          <div className="space-y-3 border-t border-line pt-4">
            <h3 className="font-display text-sm font-bold text-ink">
              Dobras Cutâneas ({protocol === 'pollock_7' ? '7 dobras' : '3 dobras'})
            </h3>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {requiredFields.map((field) => (
                <Field key={field.key} label={field.label} htmlFor={`sf-${field.key}`}>
                  <TextInput
                    id={`sf-${field.key}`}
                    type="number"
                    step={0.5}
                    min={2}
                    max={80}
                    required
                    value={skinfolds[field.key] ?? 0}
                    onChange={(e) =>
                      setSkinfolds((prev) => ({
                        ...prev,
                        [field.key]: Number(e.target.value),
                      }))
                    }
                  />
                </Field>
              ))}
            </div>
          </div>

          {/* 4. Circunferências */}
          <div className="space-y-3 border-t border-line pt-4">
            <h3 className="font-display text-sm font-bold text-ink">Circunferências (cm)</h3>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              {(
                [
                  ['chestCm', 'Tórax'],
                  ['waistCm', 'Cintura'],
                  ['abdomenCm', 'Abdômen'],
                  ['hipCm', 'Quadril'],
                  ['rightArmCm', 'Braço Dir.'],
                  ['leftArmCm', 'Braço Esq.'],
                  ['rightThighCm', 'Coxa Dir.'],
                  ['leftThighCm', 'Coxa Esq.'],
                  ['calfCm', 'Panturrilha'],
                ] as Array<[keyof Circumferences, string]>
              ).map(([key, label]) => (
                <Field key={key} label={`${label} (cm)`} htmlFor={`circ-${key}`}>
                  <TextInput
                    id={`circ-${key}`}
                    type="number"
                    step={0.5}
                    min={10}
                    max={200}
                    value={circ[key] ?? ''}
                    onChange={(e) =>
                      setCirc((prev) => ({
                        ...prev,
                        [key]: e.target.value ? Number(e.target.value) : undefined,
                      }))
                    }
                  />
                </Field>
              ))}
            </div>
          </div>

          {/* Prévia em Tempo Real da Composição Corporal */}
          {livePreview && (
            <div className="rounded-card bg-ink p-4 text-canvas">
              <p className="text-xs font-medium text-brand">
                Prévia calculada em tempo real (Siri + Jackson &amp; Pollock)
              </p>
              <div className="mt-3 grid grid-cols-2 gap-4 sm:grid-cols-4 tabular-nums">
                <div>
                  <p className="text-xs text-ink-faint">IMC</p>
                  <p className="font-display text-xl font-bold">{livePreview.bmi}</p>
                  <p className="text-[11px] text-ink-faint">{livePreview.bmiClassification}</p>
                </div>
                <div>
                  <p className="text-xs text-ink-faint">% de Gordura</p>
                  <p className="font-display text-xl font-bold text-brand">
                    {livePreview.bodyFatPercent}%
                  </p>
                  <p className="text-[11px] text-ink-faint">{livePreview.bodyFatClassification}</p>
                </div>
                <div>
                  <p className="text-xs text-ink-faint">Massa Magra</p>
                  <p className="font-display text-xl font-bold">{livePreview.leanMassKg} kg</p>
                  <p className="text-[11px] text-ink-faint">
                    Gorda: {livePreview.fatMassKg} kg
                  </p>
                </div>
                <div>
                  <p className="text-xs text-ink-faint">Relação Cintura/Quadril</p>
                  <p className="font-display text-xl font-bold">
                    {livePreview.waistHipRatio ?? '—'}
                  </p>
                  <p className="text-[11px] text-ink-faint">
                    Risco: {livePreview.waistHipRisk ?? '—'}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* 5. Fotos de Evolução (Guarda LGPD) */}
          <div className="space-y-3 border-t border-line pt-4">
            <h3 className="flex items-center gap-2 font-display text-sm font-bold text-ink">
              <Camera className="h-4 w-4 text-brand-ink" aria-hidden="true" />
              Fotos de Evolução (LGPD)
            </h3>
            {!selectedStudent.lgpdPhotoConsent ? (
              <div className="flex items-start gap-3 rounded-control border border-warning-line bg-warning-soft p-4 text-xs text-warning">
                <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <p className="font-semibold">Envio de fotos bloqueado por privacidade (LGPD)</p>
                  <p className="mt-0.5">
                    Este aluno ainda não autorizou o armazenamento de fotos de evolução na tela
                    &quot;Privacidade LGPD&quot; do acesso dele. A avaliação pode ser salva
                    normalmente sem fotos.
                  </p>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {(['frente', 'lateral', 'costas'] as PhotoAngle[]).map((angle) => (
                  <label
                    key={angle}
                    className="flex min-h-14 cursor-pointer flex-col justify-center rounded-control border border-dashed border-border-strong bg-surface-subtle px-3.5 py-2.5 text-xs hover:border-brand-ink"
                  >
                    <span className="font-semibold capitalize text-ink">
                      Foto — {angle}
                    </span>
                    <span className="truncate text-ink-secondary">
                      {photoFiles[angle]?.name || 'Selecionar imagem (opcional)'}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) =>
                        setPhotoFiles((prev) => ({
                          ...prev,
                          [angle]: e.target.files?.[0],
                        }))
                      }
                      className="sr-only"
                    />
                  </label>
                ))}
              </div>
            )}
          </div>

          {/* 6. Recomendações */}
          <Field label="Recomendações do personal para o relatório PDF" htmlFor="ass-rec">
            <TextArea
              id="ass-rec"
              rows={3}
              required
              value={recommendations}
              onChange={(e) => setRecommendations(e.target.value)}
              placeholder="Descreva prioridades de treino, progressão de carga e orientações até a próxima reavaliação..."
            />
          </Field>

          {error && (
            <p role="alert" className="rounded-control bg-danger-soft px-3.5 py-2.5 text-sm text-danger">
              {error}
            </p>
          )}

          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setShowForm(false)}>
              Cancelar
            </Button>
            <Button type="submit" variant="primary" disabled={saving || missingBirthSex}>
              {saving ? 'Salvando avaliação...' : 'Registrar avaliação física'}
            </Button>
          </div>
        </form>)}</Collapse>

      {/* Histórico de Avaliações */}
      {isTrainer && students.length === 0 ? null : assessments.length === 0 ? (
        <Card className="px-4 py-6">
          <EmptyState
            icon={ClipboardCheck}
            title="Nenhuma avaliação física registrada ainda."
            description={
              isTrainer
                ? 'Clique em "Nova avaliação" para registrar anamnese, dobras cutâneas e gerar o primeiro relatório PDF.'
                : 'Assim que seu personal registrar sua avaliação física, os resultados e o PDF aparecerão aqui.'
            }
          />
        </Card>
      ) : (
        <div className="space-y-4">
          {assessments.map((assessment, idx) => {
            const prev = assessments[idx + 1];
            const delta = compareAssessments(assessment, prev);
            return (
              <article
                key={assessment.id}
                className="space-y-4 rounded-card border border-line bg-surface p-5 shadow-card"
              >
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-display text-lg font-bold text-ink">
                        Avaliação de {formatDatePtBr(assessment.assessedAt)}
                      </h2>
                      <StatusBadge tone="brand">
                        {assessment.protocol === 'pollock_7' ? 'Pollock 7 dobras' : 'Pollock 3 dobras'}
                      </StatusBadge>
                      {idx === 0 && <StatusBadge tone="success">Mais recente</StatusBadge>}
                    </div>
                    <p className="mt-0.5 text-xs text-ink-secondary">
                      Nível: {assessment.anamnesis.activityLevel} · Sono:{' '}
                      {assessment.anamnesis.sleepHours}h · PAR-Q:{' '}
                      {assessment.anamnesis.parqCleared ? 'Liberado' : 'Atenção'}
                    </p>
                  </div>

                  {isTrainer && selectedStudent && user ? <AssessmentActions
                    actor={user} student={selectedStudent} current={assessment} previous={prev}
                    onStudentUpdated={updated => setStudents(list => list.map(s => s.id === updated.id ? updated : s))}
                  /> : (<Button
                    type="button"
                    variant="dark"
                    onClick={() => handleExportPdf(assessment, idx)}
                    className="min-h-10 px-3.5 text-xs"
                  >
                    <FileDown className="h-4 w-4" aria-hidden="true" />
                    Exportar Relatório PDF
                  </Button>)}
                </div>

                {/* Indicadores da avaliação com variação vs anterior */}
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 tabular-nums">
                  <div className="rounded-control border border-line bg-surface-subtle p-3">
                    <p className="text-xs text-ink-secondary">Peso</p>
                    <p className="mt-1 font-display text-xl font-bold text-ink">
                      {assessment.weightKg.toFixed(1)} kg
                    </p>
                    {delta && (
                      <p className="text-xs text-brand-ink">
                        {delta.weightDeltaKg > 0 ? '+' : ''}
                        {delta.weightDeltaKg} kg vs anterior
                      </p>
                    )}
                  </div>

                  <div className="rounded-control border border-line bg-surface-subtle p-3">
                    <p className="text-xs text-ink-secondary">Gordura corporal</p>
                    <p className="mt-1 font-display text-xl font-bold text-ink">
                      {assessment.composition.bodyFatPercent.toFixed(1)}%
                    </p>
                    <p className="text-xs text-ink-secondary">
                      {assessment.composition.bodyFatClassification}
                      {delta
                        ? ` (${delta.bodyFatDeltaPercent > 0 ? '+' : ''}${delta.bodyFatDeltaPercent} pp)`
                        : ''}
                    </p>
                  </div>

                  <div className="rounded-control border border-line bg-surface-subtle p-3">
                    <p className="text-xs text-ink-secondary">Massa magra</p>
                    <p className="mt-1 font-display text-xl font-bold text-ink">
                      {assessment.composition.leanMassKg.toFixed(1)} kg
                    </p>
                    {delta && (
                      <p className="text-xs text-success">
                        {delta.leanMassDeltaKg > 0 ? '+' : ''}
                        {delta.leanMassDeltaKg} kg vs anterior
                      </p>
                    )}
                  </div>

                  <div className="rounded-control border border-line bg-surface-subtle p-3">
                    <p className="text-xs text-ink-secondary">IMC / Cintura</p>
                    <p className="mt-1 font-display text-xl font-bold text-ink">
                      {assessment.composition.bmi.toFixed(1)}
                    </p>
                    <p className="text-xs text-ink-secondary">
                      Cintura: {assessment.circumferences.waistCm ?? '—'} cm
                    </p>
                  </div>
                </div>

                {/* Recomendações do personal */}
                <div className="rounded-control bg-surface-subtle p-3.5 text-xs text-ink border border-line">
                  <p className="font-semibold">Recomendações do personal:</p>
                  <p className="mt-1 leading-relaxed text-ink-secondary">
                    {assessment.recommendations}
                  </p>
                </div>

                {/* Fotos se houver e com consentimento ativo */}
                {assessment.photos.length > 0 && selectedStudent?.lgpdPhotoConsent && (
                  <div className="space-y-2">
                    <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-secondary">
                      <Lock className="h-3.5 w-3.5 text-brand-ink" aria-hidden="true" />
                      Fotos privadas desta avaliação (consentimento LGPD verificado)
                    </p>
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                      {assessment.photos.map((photo) => (
                        <figure
                          key={photo.id}
                          className="overflow-hidden rounded-control border border-border bg-ink"
                        >
                          <img
                            src={photo.url}
                            alt={`Foto de evolução (${photo.angle}) em ${formatDatePtBr(photo.takenAt)}`}
                            className="h-56 w-full object-contain bg-ink"
                          />
                          <figcaption className="px-3 py-1.5 text-xs capitalize text-ink-faint">
                            {photo.angle} · {formatDatePtBr(photo.takenAt)}
                          </figcaption>
                        </figure>
                      ))}
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
