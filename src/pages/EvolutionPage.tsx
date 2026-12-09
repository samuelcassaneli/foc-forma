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
import { Field, formatDatePtBr, StatusBadge } from '../components/ui';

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
          <h1 className="font-display text-2xl font-bold text-[#16181C] sm:text-3xl">
            {isTrainer ? 'Evolução dos Alunos' : 'Minha Evolução'}
          </h1>
          <p className="mt-1 text-sm text-[#4a5058]">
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
            <select
              id="evo-student"
              value={selectedStudentId}
              onChange={(e) => {
                setSelectedStudentId(e.target.value);
                setSearchParams({ aluno: e.target.value });
              }}
              className="min-h-11 w-full rounded-lg border border-[#c3cbc6] bg-white px-3 py-2 text-sm text-[#16181C]"
            >
              {students.map((st) => (
                <option key={st.id} value={st.id}>
                  {st.fullName}
                </option>
              ))}
            </select>
          </Field>
        </div>
      )}

      {/* Conquistas, Medalhas e Sequência de Treinos */}
      <GamificationBadgesPanel summary={gamification} />

      {/* Gráficos de Composição Corporal e Perimetria */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-[#dce1de] bg-white p-5 space-y-4">
          <div>
            <h2 className="font-display text-lg font-bold text-[#16181C]">
              Peso, Massa Magra e % de Gordura
            </h2>
            <p className="text-xs text-[#4a5058]">
              Evolução consolidada a partir das avaliações físicas registradas.
            </p>
          </div>

          {bodyChartData.length === 0 ? (
            <p className="py-12 text-center text-sm text-[#4a5058]">
              Sem avaliações registradas para gerar o gráfico.
            </p>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={bodyChartData} margin={{ top: 8, right: 16, left: 0, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#eef1f0" />
                  <XAxis dataKey="data" tick={{ fontSize: 12, fill: '#4a5058' }} />
                  <YAxis tick={{ fontSize: 12, fill: '#4a5058' }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Line
                    type="monotone"
                    dataKey="peso"
                    name="Peso (kg)"
                    stroke="#16181C"
                    strokeWidth={2.5}
                    dot={{ r: 4 }}
                    isAnimationActive={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="massaMagra"
                    name="Massa magra (kg)"
                    stroke="#157F4C"
                    strokeWidth={2.5}
                    dot={{ r: 4 }}
                    isAnimationActive={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="gorduraPct"
                    name="% Gordura"
                    stroke="#0E7482"
                    strokeWidth={2.5}
                    dot={{ r: 4 }}
                    isAnimationActive={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        <section className="rounded-xl border border-[#dce1de] bg-white p-5 space-y-4">
          <div>
            <h2 className="font-display text-lg font-bold text-[#16181C]">
              Medidas de Tronco e Quadril (cm)
            </h2>
            <p className="text-xs text-[#4a5058]">
              Acompanhamento de cintura, abdômen e quadril ao longo do programa.
            </p>
          </div>

          {circChartData.length === 0 ? (
            <p className="py-12 text-center text-sm text-[#4a5058]">
              Sem circunferências registradas ainda.
            </p>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={circChartData} margin={{ top: 8, right: 16, left: 0, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#eef1f0" />
                  <XAxis dataKey="data" tick={{ fontSize: 12, fill: '#4a5058' }} />
                  <YAxis tick={{ fontSize: 12, fill: '#4a5058' }} domain={['auto', 'auto']} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Line
                    type="monotone"
                    dataKey="cintura"
                    name="Cintura (cm)"
                    stroke="#0E7482"
                    strokeWidth={2.5}
                    dot={{ r: 4 }}
                    isAnimationActive={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="abdomen"
                    name="Abdômen (cm)"
                    stroke="#9A5B00"
                    strokeWidth={2}
                    dot={{ r: 4 }}
                    isAnimationActive={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="quadril"
                    name="Quadril (cm)"
                    stroke="#16181C"
                    strokeWidth={2}
                    dot={{ r: 4 }}
                    isAnimationActive={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>
      </div>

      {/* Gráfico de Progressão de Cargas */}
      <section className="rounded-xl border border-[#dce1de] bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-[#16181C]">
              Progressão de Cargas (kg)
            </h2>
            <p className="text-xs text-[#4a5058]">
              Histórico alimentado automaticamente pelos check-ins de treino do aluno.
            </p>
          </div>

          {trackedExerciseIds.length > 0 && (
            <div className="min-w-[240px]">
              <select
                aria-label="Selecionar exercício para gráfico de carga"
                value={selectedExerciseId}
                onChange={(e) => setSelectedExerciseId(e.target.value)}
                className="min-h-10 w-full rounded-lg border border-[#c3cbc6] bg-white px-3 py-1.5 text-sm text-[#16181C]"
              >
                {trackedExerciseIds.map((exId) => (
                  <option key={exId} value={exId}>
                    {exerciseMap.get(exId)?.namePt ?? exId}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {loadChartData.length === 0 ? (
          <p className="py-10 text-center text-sm text-[#4a5058]">
            Ainda não há check-ins concluídos com carga registrada para este aluno.
          </p>
        ) : (
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={loadChartData} margin={{ top: 8, right: 16, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#eef1f0" />
                <XAxis dataKey="data" tick={{ fontSize: 12, fill: '#4a5058' }} />
                <YAxis tick={{ fontSize: 12, fill: '#4a5058' }} unit=" kg" />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Line
                  type="monotone"
                  dataKey="cargaKg"
                  name="Carga executada (kg)"
                  stroke="#0E7482"
                  strokeWidth={2.5}
                  dot={{ r: 5 }}
                  isAnimationActive={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>

      {/* Comparador Antes e Depois com Fotos (LGPD) */}
      <section className="rounded-xl border border-[#dce1de] bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-[#16181C]">
              Antes e Depois — Fotos de Evolução
            </h2>
            <p className="text-xs text-[#4a5058]">
              Acesso privado exibido apenas quando o consentimento explícito LGPD está ativo.
            </p>
          </div>

          <div className="inline-flex rounded-lg border border-[#dce1de] bg-[#f7f8f7] p-1">
            {(['frente', 'lateral', 'costas'] as PhotoAngle[]).map((ang) => (
              <button
                key={ang}
                type="button"
                onClick={() => setSelectedAngle(ang)}
                className={`min-h-9 rounded-md px-3 text-xs font-medium capitalize transition-colors ${
                  selectedAngle === ang
                    ? 'bg-[#16181C] text-white'
                    : 'text-[#4a5058] hover:text-[#16181C]'
                }`}
              >
                {ang}
              </button>
            ))}
          </div>
        </div>

        {!selectedStudent?.lgpdPhotoConsent ? (
          <div className="flex items-start gap-3 rounded-lg border border-[#f2d6a6] bg-[#fef4e4] p-4 text-xs text-[#9A5B00]">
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
          <div className="rounded-lg border border-dashed border-[#c3cbc6] p-8 text-center text-sm text-[#4a5058]">
            <Camera className="mx-auto h-6 w-6 text-[#646c75]" aria-hidden="true" />
            <p className="mt-2 font-medium text-[#16181C]">
              Nenhuma foto no ângulo &quot;{selectedAngle}&quot; registrada ainda.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <figure className="overflow-hidden rounded-xl border border-[#dce1de] bg-[#16181C]">
              <div className="flex items-center justify-between border-b border-[#272b33] px-4 py-2.5 text-xs text-[#f7f8f7]">
                <span className="font-semibold">Antes</span>
                <span className="text-[#9ea6b2] tabular-nums">
                  {formatDatePtBr(beforePhoto.takenAt)}
                </span>
              </div>
              <img
                src={beforePhoto.url}
                alt={`Foto Antes (${selectedAngle}) em ${formatDatePtBr(beforePhoto.takenAt)}`}
                className="h-80 w-full object-contain bg-[#16181C]"
              />
            </figure>

            <figure className="overflow-hidden rounded-xl border border-[#dce1de] bg-[#16181C]">
              <div className="flex items-center justify-between border-b border-[#272b33] px-4 py-2.5 text-xs text-[#f7f8f7]">
                <span className="font-semibold text-[#35C8D8]">Mais recente</span>
                <span className="text-[#9ea6b2] tabular-nums">
                  {afterPhoto ? formatDatePtBr(afterPhoto.takenAt) : 'Aguardando 2ª avaliação'}
                </span>
              </div>
              {afterPhoto ? (
                <img
                  src={afterPhoto.url}
                  alt={`Foto Mais recente (${selectedAngle}) em ${formatDatePtBr(afterPhoto.takenAt)}`}
                  className="h-80 w-full object-contain bg-[#16181C]"
                />
              ) : (
                <div className="flex h-80 items-center justify-center p-6 text-center text-xs text-[#9ea6b2]">
                  Registre uma segunda avaliação com foto neste ângulo para habilitar a comparação
                  lado a lado.
                </div>
              )}
            </figure>
          </div>
        )}
      </section>
      </>
      )}
    </div>
  );
}
