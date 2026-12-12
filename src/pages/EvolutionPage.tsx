import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Camera, Lock, TrendingUp } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { computeGamificationSummary } from '../domain/gamification';
import { EmptyStudentState } from '../components/EmptyStudentState';
import { GamificationBadgesPanel } from '../components/GamificationBadgesPanel';
import { dataService } from '../services/dataService';
import type {
  Exercise,
  PhotoAngle,
  PhysicalAssessment,
  Student,
  WorkoutCheckin,
} from '../types/domain';
import { Card, Field, formatDatePtBr, StatusBadge, SelectInput, Chip, EmptyState } from '../components/ui';

// Cores dos tokens do sistema (Recharts nao le classes Tailwind).
const CHART = {
  grid: '#e3e8e6',
  axis: '#646c75',
  ink: '#16181C',
  brand: '#0E7482',
  positive: '#157F4C',
  warning: '#9A5B00',
};
const TOOLTIP_STYLE = {
  background: '#ffffff',
  border: '1px solid #e3e8e6',
  borderRadius: 12,
  boxShadow: '0 10px 30px -12px rgba(22,24,28,0.25)',
  fontSize: 12,
  color: '#16181C',
};

export function EvolutionPage() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const isTrainer = user?.role === 'personal';

  const [students, setStudents] = useState<Student[]>([]);
  const [loadingStudents, setLoadingStudents] = useState(true);
  const [selectedStudentId, setSelectedStudentId] = useState<string>(
    searchParams.get('aluno') || ''
  );
  const [assessments, setAssessments] = useState<PhysicalAssessment[]>([]);
  const [checkins, setCheckins] = useState<WorkoutCheckin[]>([]);
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [selectedExerciseId, setSelectedExerciseId] = useState<string>('');
  const [selectedAngle, setSelectedAngle] = useState<PhotoAngle>('frente');

  useEffect(() => {
    if (!user) return;
    Promise.all([dataService.listStudents(user), dataService.listExercises(user)])
      .then(([stList, exList]) => {
        setStudents(stList);
        setExercises(exList);
        const fromUrl = searchParams.get('aluno');
        const valid = fromUrl && stList.some((s) => s.id === fromUrl) ? fromUrl : stList[0]?.id || '';
        setSelectedStudentId(valid);
      })
      .finally(() => setLoadingStudents(false));
  }, [user]);

  useEffect(() => {
    if (!user || !selectedStudentId) return;
    Promise.all([
      dataService.listAssessments(user, selectedStudentId),
      dataService.listCheckins(user, selectedStudentId),
    ]).then(([assList, chkList]) => {
      setAssessments(assList);
      setCheckins(chkList);
      const uniqueExIds = Array.from(new Set(chkList.map((c) => c.exerciseId)));
      setSelectedExerciseId(uniqueExIds[0] ?? '');
    });
  }, [user, selectedStudentId]);

  const selectedStudent = students.find((s) => s.id === selectedStudentId) ?? null;
  const exerciseMap = useMemo(() => new Map(exercises.map((e) => [e.id, e])), [exercises]);

  // Ordem cronológica crescente para os gráficos
  const chronoAssessments = useMemo(
    () => [...assessments].sort((a, b) => a.assessedAt.localeCompare(b.assessedAt)),
    [assessments]
  );

  const bodyChartData = useMemo(
    () =>
      chronoAssessments.map((a) => ({
        data: formatDatePtBr(a.assessedAt),
        peso: a.weightKg,
        massaMagra: a.composition.leanMassKg,
        gorduraPct: a.composition.bodyFatPercent,
      })),
    [chronoAssessments]
  );

  const circChartData = useMemo(
    () =>
      chronoAssessments.map((a) => ({
        data: formatDatePtBr(a.assessedAt),
        cintura: a.circumferences.waistCm ?? null,
        abdomen: a.circumferences.abdomenCm ?? null,
        quadril: a.circumferences.hipCm ?? null,
      })),
    [chronoAssessments]
  );

  const trackedExerciseIds = useMemo(
    () => Array.from(new Set(checkins.filter((c) => c.completed).map((c) => c.exerciseId))),
    [checkins]
  );

  const loadChartData = useMemo(() => {
    if (!selectedExerciseId) return [];
    return checkins
      .filter((c) => c.completed && c.exerciseId === selectedExerciseId)
      .sort((a, b) => a.performedDate.localeCompare(b.performedDate))
      .map((c) => ({
        data: formatDatePtBr(c.performedDate),
        cargaKg: c.actualLoadKg,
      }));
  }, [checkins, selectedExerciseId]);

  // Fotos antes e depois por ângulo (somente se consentimento LGPD ativo)
  const anglePhotos = useMemo(() => {
    if (!selectedStudent?.lgpdPhotoConsent) return [];
    return chronoAssessments
      .flatMap((a) => a.photos)
      .filter((p) => p.angle === selectedAngle && p.consentVerified);
  }, [chronoAssessments, selectedAngle, selectedStudent]);

  const beforePhoto = anglePhotos[0] ?? null;
  const afterPhoto = anglePhotos.length > 1 ? anglePhotos[anglePhotos.length - 1] : null;

  const gamification = useMemo(
    () => computeGamificationSummary({ checkins, assessments }),
    [checkins, assessments]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">
            {isTrainer ? 'Evolução dos Alunos' : 'Minha Evolução'}
          </h1>
          <p className="mt-1 text-sm text-ink-secondary">
            Acompanhamento gráfico de composição corporal, circunferências, progressão de cargas e
            comparativo antes e depois.
          </p>
        </div>
        {selectedStudent && (
          <StatusBadge tone="brand">
            <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" />
            {assessments.length} {assessments.length === 1 ? 'avaliação' : 'avaliações'}
          </StatusBadge>
        )}
      </div>

      {isTrainer && !loadingStudents && students.length === 0 ? (
        <EmptyStudentState
          title="Nenhum aluno cadastrado para acompanhar evolução"
          description="Cadastre seu primeiro aluno e registre check-ins ou avaliações físicas para visualizar os gráficos de progresso."
          actionLabel="Cadastrar primeiro aluno"
        />
      ) : (
      <>
      {isTrainer && students.length > 0 && (
        <div className="max-w-md">
          <Field label="Selecionar aluno" htmlFor="evo-student">
            <SelectInput
              id="evo-student"
              value={selectedStudentId}
              onChange={(e) => {
                setSelectedStudentId(e.target.value);
                setSearchParams({ aluno: e.target.value });
              }}
            >
              {students.map((st) => (
                <option key={st.id} value={st.id}>
                  {st.fullName}
                </option>
              ))}
            </SelectInput>
          </Field>
        </div>
      )}

      {/* Conquistas, Medalhas e Sequência de Treinos */}
      <GamificationBadgesPanel summary={gamification} />

      {/* Gráficos de Composição Corporal e Perimetria */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card as="section" className="p-5 space-y-4">
          <div>
            <h2 className="font-display text-lg font-bold text-ink">
              Peso, Massa Magra e % de Gordura
            </h2>
            <p className="text-xs text-ink-secondary">
              Evolução consolidada a partir das avaliações físicas registradas.
            </p>
          </div>

          {bodyChartData.length === 0 ? (
            <EmptyState icon={TrendingUp} title="Sem avaliações registradas para gerar o gráfico." />
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={bodyChartData} margin={{ top: 8, right: 16, left: 0, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={CHART.grid} vertical={false} />
                  <XAxis dataKey="data" tick={{ fontSize: 12, fill: CHART.axis }} />
                  <YAxis tick={{ fontSize: 12, fill: CHART.axis }} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} cursor={{ stroke: CHART.grid }} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Line
                    type="monotone"
                    dataKey="peso"
                    name="Peso (kg)"
                    stroke={CHART.ink}
                    strokeWidth={2.5}
                    dot={{ r: 3.5, strokeWidth: 0 }}
                    isAnimationActive={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="massaMagra"
                    name="Massa magra (kg)"
                    stroke={CHART.positive}
                    strokeWidth={2.5}
                    dot={{ r: 3.5, strokeWidth: 0 }}
                    isAnimationActive={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="gorduraPct"
                    name="% Gordura"
                    stroke={CHART.brand}
                    strokeWidth={2.5}
                    dot={{ r: 3.5, strokeWidth: 0 }}
                    isAnimationActive={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>

        <Card as="section" className="p-5 space-y-4">
          <div>
            <h2 className="font-display text-lg font-bold text-ink">
              Medidas de Tronco e Quadril (cm)
            </h2>
            <p className="text-xs text-ink-secondary">
              Acompanhamento de cintura, abdômen e quadril ao longo do programa.
            </p>
          </div>

          {circChartData.length === 0 ? (
            <p className="py-12 text-center text-sm text-ink-secondary">
              Sem circunferências registradas ainda.
            </p>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={circChartData} margin={{ top: 8, right: 16, left: 0, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={CHART.grid} vertical={false} />
                  <XAxis dataKey="data" tick={{ fontSize: 12, fill: CHART.axis }} />
                  <YAxis tick={{ fontSize: 12, fill: CHART.axis }} domain={['auto', 'auto']} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} cursor={{ stroke: CHART.grid }} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Line
                    type="monotone"
                    dataKey="cintura"
                    name="Cintura (cm)"
                    stroke={CHART.brand}
                    strokeWidth={2.5}
                    dot={{ r: 3.5, strokeWidth: 0 }}
                    isAnimationActive={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="abdomen"
                    name="Abdômen (cm)"
                    stroke={CHART.warning}
                    strokeWidth={2}
                    dot={{ r: 3.5, strokeWidth: 0 }}
                    isAnimationActive={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="quadril"
                    name="Quadril (cm)"
                    stroke={CHART.ink}
                    strokeWidth={2}
                    dot={{ r: 3.5, strokeWidth: 0 }}
                    isAnimationActive={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>
      </div>

      {/* Gráfico de Progressão de Cargas */}
      <Card as="section" className="p-5 space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-ink">
              Progressão de Cargas (kg)
            </h2>
            <p className="text-xs text-ink-secondary">
              Histórico alimentado automaticamente pelos check-ins de treino do aluno.
            </p>
          </div>

          {trackedExerciseIds.length > 0 && (
            <div className="min-w-[240px]">
              <SelectInput
                aria-label="Selecionar exercício para gráfico de carga"
                value={selectedExerciseId}
                onChange={(e) => setSelectedExerciseId(e.target.value)}
              >
                {trackedExerciseIds.map((exId) => (
                  <option key={exId} value={exId}>
                    {exerciseMap.get(exId)?.namePt ?? exId}
                  </option>
                ))}
              </SelectInput>
            </div>
          )}
        </div>

        {loadChartData.length === 0 ? (
          <EmptyState icon={TrendingUp} title="Ainda não há check-ins concluídos com carga registrada para este aluno." />
        ) : (
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={loadChartData} margin={{ top: 8, right: 16, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={CHART.grid} vertical={false} />
                <XAxis dataKey="data" tick={{ fontSize: 12, fill: CHART.axis }} />
                <YAxis tick={{ fontSize: 12, fill: CHART.axis }} unit=" kg" />
                <Tooltip contentStyle={TOOLTIP_STYLE} cursor={{ stroke: CHART.grid }} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Line
                  type="monotone"
                  dataKey="cargaKg"
                  name="Carga executada (kg)"
                  stroke={CHART.brand}
                  strokeWidth={2.5}
                  dot={{ r: 5 }}
                  isAnimationActive={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </Card>

      {/* Comparador Antes e Depois com Fotos (LGPD) */}
      <Card as="section" className="p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-ink">
              Antes e Depois — Fotos de Evolução
            </h2>
            <p className="text-xs text-ink-secondary">
              Acesso privado exibido apenas quando o consentimento explícito LGPD está ativo.
            </p>
          </div>

          <div className="inline-flex rounded-control border border-border bg-canvas p-1">
            {(['frente', 'lateral', 'costas'] as PhotoAngle[]).map((ang) => (
              <Chip key={ang} active={selectedAngle === ang} onClick={() => setSelectedAngle(ang)} className="capitalize">
                {ang}
              </Chip>
            ))}
          </div>
        </div>

        {!selectedStudent?.lgpdPhotoConsent ? (
          <div className="flex items-start gap-3 rounded-control border border-warning-line bg-warning-soft p-4 text-xs text-warning">
            <Lock className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <p className="font-semibold">Fotos de evolução desativadas por privacidade (LGPD)</p>
              <p className="mt-0.5">
                {isTrainer
                  ? 'Este aluno ainda não ativou a autorização de fotos de evolução na tela Privacidade LGPD.'
                  : 'Para registrar ou comparar fotos de evolução, ative a opção correspondente em Privacidade LGPD.'}
              </p>
            </div>
          </div>
        ) : !beforePhoto ? (
          <div className="rounded-control border border-dashed border-border-strong">
<EmptyState icon={Camera} title={<>Nenhuma foto no ângulo &quot;{selectedAngle}&quot; registrada ainda.</>} />
</div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <figure className="overflow-hidden rounded-control border border-border bg-ink">
              <div className="flex items-center justify-between border-b border-ink px-4 py-2.5 text-xs text-canvas">
                <span className="font-semibold">Antes</span>
                <span className="text-ink-faint tabular-nums">
                  {formatDatePtBr(beforePhoto.takenAt)}
                </span>
              </div>
              <img
                src={beforePhoto.url}
                alt={`Foto Antes (${selectedAngle}) em ${formatDatePtBr(beforePhoto.takenAt)}`}
                className="h-80 w-full object-contain bg-ink"
              />
            </figure>

            <figure className="overflow-hidden rounded-control border border-border bg-ink">
              <div className="flex items-center justify-between border-b border-ink px-4 py-2.5 text-xs text-canvas">
                <span className="font-semibold text-brand">Mais recente</span>
                <span className="text-ink-faint tabular-nums">
                  {afterPhoto ? formatDatePtBr(afterPhoto.takenAt) : 'Aguardando 2ª avaliação'}
                </span>
              </div>
              {afterPhoto ? (
                <img
                  src={afterPhoto.url}
                  alt={`Foto Mais recente (${selectedAngle}) em ${formatDatePtBr(afterPhoto.takenAt)}`}
                  className="h-80 w-full object-contain bg-ink"
                />
              ) : (
                <div className="flex h-80 items-center justify-center p-6 text-center text-xs text-ink-faint">
                  Registre uma segunda avaliação com foto neste ângulo para habilitar a comparação
                  lado a lado.
                </div>
              )}
            </figure>
          </div>
        )}
      </Card>
      </>
      )}
    </div>
  );
}
