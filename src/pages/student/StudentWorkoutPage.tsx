import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  ListOrdered,
  Play,
  RotateCcw,
  Square,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { dataService } from '../../services/dataService';
import type {
  Exercise,
  Student,
  WorkoutCheckin,
  WorkoutPlan,
} from '../../types/domain';
import { ExerciseMediaPlayer } from '../../components/ExerciseMediaPlayer';
import { LgpdPrivacyPanel } from '../../components/LgpdPrivacyPanel';
import { Button, StatusBadge } from '../../components/ui';

function formatTimer(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function StudentWorkoutPage() {
  const { user } = useAuth();
  const [student, setStudent] = useState<Student | null>(null);
  const [plan, setPlan] = useState<WorkoutPlan | null>(null);
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [checkins, setCheckins] = useState<WorkoutCheckin[]>([]);
  const [selectedDayId, setSelectedDayId] = useState<string>('');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [loadDrafts, setLoadDrafts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);

  // Timer de descanso integrado
  const [restRemaining, setRestRemaining] = useState<number>(0);
  const [restInitial, setRestInitial] = useState<number>(60);
  const [restRunning, setRestRunning] = useState<boolean>(false);
  const timerRef = useRef<number | null>(null);

  const todayIso = new Date().toISOString().slice(0, 10);

  useEffect(() => {
    if (!user) return;
    let active = true;
    Promise.all([
      dataService.listStudents(user),
      dataService.listExercises(user),
      dataService.listWorkoutPlans(user),
      dataService.listCheckins(user),
    ])
      .then(([stList, exList, plans, chList]) => {
        if (!active) return;
        const me = stList[0] ?? null;
        setStudent(me);
        setExercises(exList);
        const activePlan = plans.find((p) => p.active) ?? plans[0] ?? null;
        setPlan(activePlan);
        setCheckins(chList);
        if (activePlan?.days[0]) {
          setSelectedDayId(activePlan.days[0].id);
          // Expande o primeiro exercício para orientar o início do treino
          setExpandedId(activePlan.days[0].exercises[0]?.id ?? null);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user]);

  useEffect(() => {
    if (!restRunning) {
      if (timerRef.current) window.clearInterval(timerRef.current);
      return;
    }
    timerRef.current = window.setInterval(() => {
      setRestRemaining((prev) => {
        if (prev <= 1) {
          setRestRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
    };
  }, [restRunning]);

  const startRest = (seconds: number) => {
    setRestInitial(seconds);
    setRestRemaining(seconds);
    setRestRunning(true);
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-8 w-48 animate-pulse rounded bg-[#dce1de]" />
        <div className="h-44 animate-pulse rounded-xl bg-[#eef1f0]" />
      </div>
    );
  }

  if (!student || !user) {
    return (
      <div className="rounded-xl border border-[#dce1de] bg-white p-8 text-center">
        <h1 className="font-display text-xl font-bold text-[#16181C]">Cadastro não vinculado</h1>
        <p className="mt-2 text-sm text-[#4a5058]">
          Peça ao seu personal trainer para vincular seu e-mail ao cadastro de aluno.
        </p>
      </div>
    );
  }

  // Gate de consentimento LGPD antes de exibir dados sensíveis / treinos
  if (!student.lgpdHealthConsent) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#16181C]">
            Bem-vindo(a), {student.fullName.replace(' (DEMO)', '')}
          </h1>
          <p className="mt-1 text-sm text-[#4a5058]">
            Antes de liberar seus treinos e avaliações físicas, confirme suas preferências LGPD.
          </p>
        </div>
        <LgpdPrivacyPanel actor={user} student={student} onUpdated={setStudent} blocking />
      </div>
    );
  }

  const exerciseMap = new Map(exercises.map((e) => [e.id, e]));
  const activeDay = plan?.days.find((d) => d.id === selectedDayId) ?? plan?.days[0] ?? null;

  const todayCheckinByWex = new Map(
    checkins
      .filter((c) => c.performedDate === todayIso && c.completed)
      .map((c) => [c.workoutExerciseId, c])
  );

  const completedCount = activeDay
    ? activeDay.exercises.filter((item) => todayCheckinByWex.has(item.id)).length
    : 0;
  const totalCount = activeDay?.exercises.length ?? 0;

  const handleToggleCheckin = async (item: NonNullable<typeof activeDay>['exercises'][number]) => {
    if (!activeDay) return;
    const existing = todayCheckinByWex.get(item.id);
    const nextCompleted = !existing;
    const chosenLoad = loadDrafts[item.id] ?? existing?.actualLoadKg ?? item.loadKg;

    const saved = await dataService.upsertCheckin(user, {
      studentId: student.id,
      workoutDayId: activeDay.id,
      workoutExerciseId: item.id,
      exerciseId: item.exerciseId,
      performedDate: todayIso,
      completed: nextCompleted,
      actualLoadKg: chosenLoad,
      actualReps: `${item.sets}x${item.reps}`,
      rpe: 8,
    });

    setCheckins((prev) => {
      const filtered = prev.filter((c) => c.id !== saved.id);
      return [saved, ...filtered];
    });

    if (nextCompleted && item.restSeconds > 0) {
      startRest(item.restSeconds);
    }
  };

  return (
    <div className="space-y-6">
      {/* Cabeçalho do Treino */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#16181C] sm:text-3xl">
            Meu Treino de Hoje
          </h1>
          <p className="mt-1 text-sm text-[#4a5058]">
            {plan ? `${plan.title} · ${plan.objective}` : 'Nenhuma ficha ativa no momento.'}
          </p>
        </div>
        {totalCount > 0 && (
          <StatusBadge tone={completedCount === totalCount ? 'success' : 'brand'}>
            {completedCount}/{totalCount} concluídos hoje
          </StatusBadge>
        )}
      </div>

      {/* Timer de Descanso Fixo/Ativo */}
      {(restRunning || restRemaining > 0) && (
        <section
          aria-live="polite"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#16181C] px-5 py-4 text-[#f7f8f7]"
        >
          <div className="flex items-center gap-3">
            <Clock className="h-5 w-5 text-[#35C8D8]" aria-hidden="true" />
            <div>
              <p className="text-xs text-[#9ea6b2]">Tempo de descanso</p>
              <p className="font-display text-2xl font-bold tabular-nums text-[#35C8D8]">
                {formatTimer(restRemaining)}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setRestRunning((r) => !r)}
              className="min-h-10 px-3 text-xs"
            >
              {restRunning ? (
                <>
                  <Square className="h-3.5 w-3.5" aria-hidden="true" />
                  Pausar
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5" aria-hidden="true" />
                  Retomar
                </>
              )}
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setRestRunning(false);
                setRestRemaining(0);
              }}
              className="min-h-10 px-3 text-xs text-[#c9cfd8] hover:bg-[#262b34] hover:text-white"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Zerar ({restInitial}s)
            </Button>
          </div>
        </section>
      )}

      {/* Seletor de Divisão A / B / C */}
      {plan && (
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Divisões do treino">
          {plan.days.map((day) => {
            const isSelected = activeDay?.id === day.id;
            return (
              <button
                key={day.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => {
                  setSelectedDayId(day.id);
                  setExpandedId(day.exercises[0]?.id ?? null);
                }}
                className={`min-h-12 rounded-xl border px-4 py-2 text-left transition-colors ${
                  isSelected
                    ? 'border-[#16181C] bg-[#16181C] text-white'
                    : 'border-[#dce1de] bg-white text-[#16181C] hover:border-[#0E7482]'
                }`}
              >
                <p className="font-display text-sm font-bold">Treino {day.code}</p>
                <p
                  className={`text-xs ${
                    isSelected ? 'text-[#35C8D8]' : 'text-[#4a5058]'
                  }`}
                >
                  {day.weekdayHint}
                </p>
              </button>
            );
          })}
        </div>
      )}

      {/* Lista de Exercícios do Dia */}
      {activeDay && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-lg font-bold text-[#16181C]">
              Treino {activeDay.code} — {activeDay.name}
            </h2>
            <span className="text-xs text-[#4a5058]">{activeDay.weekdayHint}</span>
          </div>

          <div className="space-y-3">
            {activeDay.exercises.map((item, idx) => {
              const ex = exerciseMap.get(item.exerciseId);
              const done = todayCheckinByWex.has(item.id);
              const isExpanded = expandedId === item.id;
              const currentLoad =
                loadDrafts[item.id] ?? todayCheckinByWex.get(item.id)?.actualLoadKg ?? item.loadKg;

              return (
                <article
                  key={item.id}
                  className={`rounded-xl border transition-colors ${
                    done
                      ? 'border-[#bde4d0] bg-[#f5fbf7]'
                      : 'border-[#dce1de] bg-white'
                  }`}
                >
                  <div className="flex items-start gap-3 p-4">
                    {/* Botão grande de Check-in (alvo touch >= 44px) */}
                    <button
                      type="button"
                      onClick={() => handleToggleCheckin(item)}
                      aria-pressed={done}
                      aria-label={
                        done
                          ? `Desmarcar conclusão de ${ex?.namePt ?? 'exercício'}`
                          : `Concluir ${ex?.namePt ?? 'exercício'}`
                      }
                      className={`mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border-2 transition-colors ${
                        done
                          ? 'border-[#157F4C] bg-[#157F4C] text-white'
                          : 'border-[#c3cbc6] bg-white text-transparent hover:border-[#0E7482]'
                      }`}
                    >
                      <Check className="h-5 w-5" strokeWidth={2.5} aria-hidden="true" />
                    </button>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <h3
                            className={`font-display text-base font-bold ${
                              done ? 'text-[#157F4C]' : 'text-[#16181C]'
                            }`}
                          >
                            {idx + 1}. {ex?.namePt ?? 'Exercício'}
                          </h3>
                          <p className="text-xs text-[#4a5058]">
                            {ex?.muscleGroup} · {ex?.equipment}
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() => setExpandedId(isExpanded ? null : item.id)}
                          className="inline-flex min-h-10 items-center gap-1 rounded-lg px-2.5 text-xs font-semibold text-[#0E7482] hover:bg-[#e6f7f9]"
                        >
                          {isExpanded ? 'Ocultar guia' : 'Ver animação e passos'}
                          {isExpanded ? (
                            <ChevronUp className="h-4 w-4" aria-hidden="true" />
                          ) : (
                            <ChevronDown className="h-4 w-4" aria-hidden="true" />
                          )}
                        </button>
                      </div>

                      {/* Prescrição + Carga executada editável */}
                      <div className="mt-3 flex flex-wrap items-center gap-2 text-xs tabular-nums">
                        <span className="rounded-md bg-[#eef1f0] px-2.5 py-1 font-semibold text-[#16181C]">
                          {item.sets} séries × {item.reps}
                        </span>
                        <label className="inline-flex items-center gap-1.5 rounded-md border border-[#dce1de] bg-white px-2 py-0.5 text-[#16181C]">
                          <span className="text-[#4a5058]">Carga:</span>
                          <input
                            type="number"
                            min={0}
                            step={0.5}
                            aria-label={`Carga executada em kg para ${ex?.namePt ?? 'exercício'}`}
                            value={currentLoad}
                            onChange={(e) =>
                              setLoadDrafts((prev) => ({
                                ...prev,
                                [item.id]: Number(e.target.value),
                              }))
                            }
                            className="w-16 bg-transparent py-0.5 font-semibold text-[#16181C] focus:outline-none"
                          />
                          <span className="text-[#4a5058]">kg</span>
                        </label>
                        <button
                          type="button"
                          onClick={() => startRest(item.restSeconds)}
                          className="inline-flex min-h-8 items-center gap-1 rounded-md border border-[#b7e6ec] bg-[#e6f7f9] px-2.5 py-1 font-medium text-[#0E7482] hover:bg-[#d4f1f5]"
                        >
                          <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                          Descanso {item.restSeconds}s
                        </button>
                      </div>

                      {item.notes && (
                        <p className="mt-2.5 text-xs text-[#4a5058]">
                          <strong className="font-semibold text-[#16181C]">Nota do personal:</strong>{' '}
                          {item.notes}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Painel Expandido: Animação + Passo a Passo + Erros Comuns */}
                  {isExpanded && ex && (
                    <div className="border-t border-[#eef1f0] bg-[#f7f8f7] p-4 space-y-4 rounded-b-xl">
                      <ExerciseMediaPlayer exercise={ex} />

                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div className="space-y-1.5">
                          <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[#16181C]">
                            <ListOrdered className="h-3.5 w-3.5 text-[#0E7482]" aria-hidden="true" />
                            Como executar
                          </h4>
                          <ol className="list-decimal space-y-1.5 pl-4 text-xs leading-relaxed text-[#4a5058]">
                            {ex.stepsPt.map((step, sIdx) => (
                              <li key={sIdx}>{step}</li>
                            ))}
                          </ol>
                        </div>

                        <div className="space-y-1.5">
                          <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[#9A5B00]">
                            <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                            Erros comuns
                          </h4>
                          <ul className="list-disc space-y-1.5 pl-4 text-xs leading-relaxed text-[#4a5058]">
                            {ex.commonMistakesPt.map((mistake, mIdx) => (
                              <li key={mIdx}>{mistake}</li>
                            ))}
                          </ul>
                        </div>
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
