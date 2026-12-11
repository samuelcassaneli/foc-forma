import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Check,
  Flag,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Compass,
  ListOrdered,
  Play,
  RotateCcw,
  Share2,
  Square,
  Trophy,
  ClipboardList,
  Star,
  Timer,
  TrendingUp,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  computeExerciseProgress,
  getExerciseLoadHistory,
  parseSetsReps,
} from '../../domain/checkinStats';
import { computeGamificationSummary } from '../../domain/gamification';
import { dataService } from '../../services/dataService';
import type { Exercise, Student, WorkoutCheckin, WorkoutPlan } from '../../types/domain';
import { ExerciseMediaPlayer } from '../../components/ExerciseMediaPlayer';
import { StudentOnboardingWizard } from '../../components/StudentOnboardingWizard';
import { WorkoutSharePanel } from '../../components/WorkoutSharePanel';
import { useToast } from '../../components/ToastProvider';
import {
  Button,
  Card,
  EmptyState,
  formatDatePtBr,
  ProgressBar,
  Skeleton,
  StatusBadge,
} from '../../components/ui';
import { todayIsoLocal } from '../../lib/dates';
import { PendingInvitesCard } from '../../components/PendingInvitesCard';

function formatTimer(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function StudentWorkoutPage() {
  const { user, refreshSession } = useAuth();
  const [reloadKey, setReloadKey] = useState(0);
  const toast = useToast();
  const [student, setStudent] = useState<Student | null>(null);
  const [plan, setPlan] = useState<WorkoutPlan | null>(null);
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [checkins, setCheckins] = useState<WorkoutCheckin[]>([]);
  // Check-ins feitos offline que o servidor recusou: o aluno reenvia ou descarta
  const [failedCheckins, setFailedCheckins] = useState(() =>
    user ? dataService.getFailedCheckins(user) : []
  );
  const [selectedDayId, setSelectedDayId] = useState<string>('');
  // Fluxo do aluno: lista do dia -> modo foco (1 exercício por vez) -> treino concluído
  const [mode, setMode] = useState<'home' | 'focus' | 'done'>('home');
  const [focusIndex, setFocusIndex] = useState(0);
  const [showDetails, setShowDetails] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [loadDrafts, setLoadDrafts] = useState<Record<string, number>>({});
  const [rpeDrafts, setRpeDrafts] = useState<Record<string, number>>({});
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [completedSetsMap, setCompletedSetsMap] = useState<Record<string, number[]>>({});
  const [showSharePanel, setShowSharePanel] = useState(false);
  const [showReviewBox, setShowReviewBox] = useState(false);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [savingReview, setSavingReview] = useState(false);
  const [loading, setLoading] = useState(true);

  // Cronômetro da sessão de treino na academia
  const [sessionStartedAt, setSessionStartedAt] = useState<number | null>(() => {
    const saved = window.sessionStorage.getItem('foc_workout_started_at');
    return saved ? Number(saved) : null;
  });
  const [sessionElapsedSec, setSessionElapsedSec] = useState(0);

  // Timer de descanso integrado
  const [restRemaining, setRestRemaining] = useState<number>(0);
  const [restInitial, setRestInitial] = useState<number>(60);
  const [restRunning, setRestRunning] = useState<boolean>(false);
  const timerRef = useRef<number | null>(null);

  const todayIso = todayIsoLocal();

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
        }
      })
      .catch((err) => {
        if (active) {
          toast.error(
            'Não foi possível carregar seu treino',
            err instanceof Error ? err.message : 'Verifique sua conexão.'
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user, reloadKey]);

  useEffect(() => {
    if (!sessionStartedAt) return;
    const update = () =>
      setSessionElapsedSec(Math.max(0, Math.floor((Date.now() - sessionStartedAt) / 1000)));
    update();
    const id = window.setInterval(update, 1000);
    return () => window.clearInterval(id);
  }, [sessionStartedAt]);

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

  const startSessionIfNeeded = () => {
    if (!sessionStartedAt) {
      const now = Date.now();
      setSessionStartedAt(now);
      window.sessionStorage.setItem('foc_workout_started_at', String(now));
    }
  };

  const startRest = (seconds: number) => {
    startSessionIfNeeded();
    setRestInitial(seconds);
    setRestRemaining(seconds);
    setRestRunning(true);
  };

  const exerciseMap = useMemo(() => new Map(exercises.map((e) => [e.id, e])), [exercises]);
  const activeDay = plan?.days.find((d) => d.id === selectedDayId) ?? plan?.days[0] ?? null;

  const todayCheckinByWex = useMemo(
    () =>
      new Map(
        checkins
          .filter((c) => c.performedDate === todayIso && c.completed)
          .map((c) => [c.workoutExerciseId, c])
      ),
    [checkins, todayIso]
  );
  // Inclui check-ins parciais (séries marcadas sem concluir o exercício)
  const todayAnyCheckinByWex = useMemo(
    () =>
      new Map(
        checkins.filter((c) => c.performedDate === todayIso).map((c) => [c.workoutExerciseId, c])
      ),
    [checkins, todayIso]
  );
  const savedSetsFor = (wexId: string, totalSets: number): number[] => {
    if (todayCheckinByWex.has(wexId)) return Array.from({ length: totalSets }, (_, i) => i + 1);
    const partial = todayAnyCheckinByWex.get(wexId)?.setsCompleted ?? 0;
    return Array.from({ length: Math.min(partial, totalSets) }, (_, i) => i + 1);
  };

  const dayStats = useMemo(() => {
    if (!activeDay) {
      return {
        completedCount: 0,
        totalCount: 0,
        totalSets: 0,
        totalVolumeKg: 0,
        bestHighlight: undefined as string | undefined,
        shareExercises: [] as Array<{ name: string; detail: string; deltaLabel?: string }>,
      };
    }

    let totalSets = 0;
    let totalVolumeKg = 0;
    let bestDelta = 0;
    let bestHighlight: string | undefined;
    const shareExercises: Array<{ name: string; detail: string; deltaLabel?: string }> = [];

    for (const item of activeDay.exercises) {
      const chk = todayCheckinByWex.get(item.id);
      if (!chk) continue;
      const exName = exerciseMap.get(item.exerciseId)?.namePt ?? 'Exercício';
      const parsed = parseSetsReps(chk.actualReps);
      totalSets += parsed.sets;
      totalVolumeKg += Math.round(parsed.sets * parsed.repsNumeric * chk.actualLoadKg);

      const progress = computeExerciseProgress(
        checkins,
        item.exerciseId,
        todayIso,
        chk.actualLoadKg
      );
      if (progress.deltaKg !== null && progress.deltaKg > bestDelta) {
        bestDelta = progress.deltaKg;
        bestHighlight = `+${progress.deltaKg} kg em ${exName} (${chk.actualLoadKg} kg)`;
      }

      shareExercises.push({
        name: exName,
        detail:
          chk.actualLoadKg > 0 ? `${chk.actualReps} · ${chk.actualLoadKg} kg` : chk.actualReps,
        deltaLabel:
          progress.deltaKg !== null && progress.deltaKg > 0 ? `+${progress.deltaKg} kg` : undefined,
      });
    }

    return {
      completedCount: shareExercises.length,
      totalCount: activeDay.exercises.length,
      totalSets,
      totalVolumeKg,
      bestHighlight,
      shareExercises,
    };
  }, [activeDay, todayCheckinByWex, exerciseMap, checkins, todayIso]);

  if (loading) {
    return (
      <div className="space-y-4" role="status" aria-label="Carregando treino">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-28" />
        <Skeleton className="h-44" />
      </div>
    );
  }

  if (!student || !user) {
    return (
      <Card className="foc-enter mx-auto max-w-xl space-y-4 p-8 text-center">
        <span className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[#e6f7f9] text-[#0E7482]">
          <Compass className="h-6 w-6" aria-hidden="true" />
        </span>
        <h1 className="font-display text-xl font-bold text-[#16181C]">
          Você ainda não está vinculado a um personal trainer
        </h1>
        <p className="text-sm leading-relaxed text-[#4a5058]">
          No FOC Forma, todo aluno treina acompanhado por um personal trainer. Se você trocou de
          profissional ou ainda está procurando um, escolha seu personal no diretório oficial ou
          abra o link de convite enviado pelo seu treinador.
        </p>
        {user && (
          <PendingInvitesCard
            user={user}
            onAccepted={async () => {
              await refreshSession();
              setReloadKey((k) => k + 1);
            }}
          />
        )}
        <div className="flex flex-wrap justify-center gap-3 pt-2">
          <Link to="/app/personais">
            <Button variant="primary">
              <Compass className="h-4 w-4" aria-hidden="true" />
              Encontre seu personal trainer
            </Button>
          </Link>
        </div>
      </Card>
    );
  }

  // Gate de Onboarding completo (dados, objetivo, experiência, disponibilidade, PAR-Q e LGPD)
  if (!student.lgpdHealthConsent) {
    return <StudentOnboardingWizard actor={user} student={student} onCompleted={setStudent} />;
  }

  type DayItem = NonNullable<typeof activeDay>['exercises'][number];

  const suggestedLoadFor = (item: DayItem): number =>
    loadDrafts[item.id] ??
    todayAnyCheckinByWex.get(item.id)?.actualLoadKg ??
    getExerciseLoadHistory(checkins, item.exerciseId, 4).lastLoadKg ??
    item.loadKg;

  const buildCheckinInput = (item: DayItem, completed: boolean, setsDone: number) => {
    const existing = todayAnyCheckinByWex.get(item.id);
    const note = noteDrafts[item.id] ?? existing?.studentNote ?? '';
    return {
      studentId: student.id,
      workoutDayId: activeDay!.id,
      workoutExerciseId: item.id,
      exerciseId: item.exerciseId,
      performedDate: todayIso,
      completed,
      actualLoadKg: suggestedLoadFor(item),
      actualReps: `${setsDone}x${item.reps}`,
      setsCompleted: setsDone,
      durationSeconds: sessionElapsedSec,
      rpe: rpeDrafts[item.id] ?? existing?.rpe ?? 8,
      studentNote: note.trim() || undefined,
    };
  };

  const persistExerciseCheckin = async (
    item: DayItem,
    completed: boolean,
    setsCountOverride?: number
  ) => {
    if (!activeDay) return;
    startSessionIfNeeded();

    const chosenLoad = suggestedLoadFor(item);
    const setsDone = setsCountOverride ?? (completedSetsMap[item.id]?.length || item.sets);

    try {
      const saved = await dataService.upsertCheckin(
        user,
        buildCheckinInput(item, completed, setsDone)
      );

      setCheckins((prev) => {
        const filtered = prev.filter((c) => c.id !== saved.id);
        return [saved, ...filtered];
      });

      const exName = exerciseMap.get(item.exerciseId)?.namePt ?? 'Exercício';
      if (completed) {
        // Treino do dia concluído: avisa o personal (push; o servidor deduplica por aluno/dia).
        const doneIds = new Set(
          [saved, ...checkins]
            .filter(
              (c) => c.completed && c.performedDate === todayIso && c.workoutDayId === activeDay.id
            )
            .map((c) => c.workoutExerciseId)
        );
        if (activeDay.exercises.every((ex) => doneIds.has(ex.id))) {
          void dataService.notifyEvent('treino_finalizado');
        }
        const progress = computeExerciseProgress(checkins, item.exerciseId, todayIso, chosenLoad);
        toast.success(
          `${exName} registrado`,
          progress.deltaKg !== null && progress.deltaKg > 0
            ? `Evolução de +${progress.deltaKg} kg comparado ao último treino.`
            : `${setsDone} séries salvas para o acompanhamento do seu personal.`
        );
        if (item.restSeconds > 0) {
          startRest(item.restSeconds);
        }
      }
    } catch (err) {
      toast.error(
        'Não foi possível salvar check-in',
        err instanceof Error ? err.message : 'Verifique sua conexão.'
      );
    }
  };

  const handleToggleSet = async (item: DayItem, setNumber: number) => {
    startSessionIfNeeded();
    const current = completedSetsMap[item.id] ?? savedSetsFor(item.id, item.sets);
    const next = current.includes(setNumber)
      ? current.filter((n) => n !== setNumber)
      : [...current, setNumber].sort((a, b) => a - b);

    setCompletedSetsMap((prev) => ({ ...prev, [item.id]: next }));

    if (next.length > 0 && item.restSeconds > 0 && !current.includes(setNumber)) {
      startRest(item.restSeconds);
    }

    // Toda série marcada ou desmarcada é gravada: completa todas = exercício concluído; desmarcar
    // uma série de um exercício concluído volta para parcial (não fica "concluído" no servidor)
    if (next.length > 0 || todayAnyCheckinByWex.has(item.id)) {
      await persistExerciseCheckin(item, next.length >= item.sets, next.length);
    }
  };

  const handleToggleCheckin = async (item: DayItem) => {
    const existing = todayCheckinByWex.get(item.id);
    const nextCompleted = !existing;
    const nextSets = nextCompleted ? Array.from({ length: item.sets }, (_, i) => i + 1) : [];
    setCompletedSetsMap((prev) => ({ ...prev, [item.id]: nextSets }));
    // Desmarcar zera as séries do dia no servidor
    await persistExerciseCheckin(item, nextCompleted, nextSets.length);
  };

  const isItemDone = (item: DayItem) =>
    (completedSetsMap[item.id] ?? savedSetsFor(item.id, item.sets)).length >= item.sets;

  const startWorkout = () => {
    if (!activeDay || activeDay.exercises.length === 0) return;
    startSessionIfNeeded();
    const firstPending = activeDay.exercises.findIndex((it) => !isItemDone(it));
    setFocusIndex(firstPending >= 0 ? firstPending : 0);
    setShowDetails(false);
    setShowSharePanel(false);
    setMode('focus');
  };

  // Conclui o treino: grava o dia inteiro pelo mesmo caminho do check-in (inclusive offline/fila)
  const finishWorkout = async () => {
    if (!activeDay || finishing) return;
    setFinishing(true);
    const savedList: WorkoutCheckin[] = [];
    let failed = 0;
    for (const item of activeDay.exercises) {
      const marked = completedSetsMap[item.id] ?? savedSetsFor(item.id, item.sets);
      if (marked.length === 0) continue;
      try {
        savedList.push(
          await dataService.upsertCheckin(
            user,
            buildCheckinInput(item, marked.length >= item.sets, marked.length)
          )
        );
      } catch {
        failed += 1;
      }
    }
    setFinishing(false);
    if (savedList.length > 0) {
      setCheckins((prev) => [
        ...savedList,
        ...prev.filter((c) => !savedList.some((sv) => sv.id === c.id)),
      ]);
    }
    if (failed > 0) {
      toast.error(
        'Não foi possível salvar todo o treino',
        'Verifique sua conexão e toque em Concluir treino de novo.'
      );
      return;
    }
    if (savedList.length === 0) {
      toast.info('Marque ao menos uma série', 'Toque em S1, S2... conforme for executando.');
      return;
    }
    void dataService.notifyEvent('treino_finalizado');
    window.sessionStorage.removeItem('foc_workout_started_at');
    setSessionStartedAt(null);
    setRestRunning(false);
    setRestRemaining(0);
    setShowSharePanel(false);
    setMode('done');
  };

  const durationMinutes =
    sessionElapsedSec > 0 ? Math.max(1, Math.round(sessionElapsedSec / 60)) : 0;

  const gamification = computeGamificationSummary({
    checkins,
    referenceDateIso: todayIso,
  });

  const refreshFailed = () => setFailedCheckins(dataService.getFailedCheckins(user));
  const handleRetryFailed = async () => {
    await dataService.flushPendingCheckins(user, { retryFailed: true });
    refreshFailed();
    setCheckins(await dataService.listCheckins(user));
  };
  const handleDiscardFailed = async () => {
    dataService.discardFailedCheckins(user);
    refreshFailed();
    setCheckins(await dataService.listCheckins(user));
  };

  return (
    <div className="space-y-6">
      {failedCheckins.length > 0 && (
        <section
          role="alert"
          className="space-y-2 rounded-xl border border-[#f4c6c5] bg-[#fdecec] p-4 text-sm text-[#7a1d1a]"
        >
          <p className="font-semibold">
            {failedCheckins.length} registro(s) de treino feitos sem internet não foram aceitos pelo servidor.
          </p>
          <p className="text-xs">{failedCheckins[0].error}</p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleRetryFailed}
              className="min-h-11 rounded-lg bg-[#16181C] px-4 text-xs font-semibold text-white"
            >
              Tentar enviar de novo
            </button>
            <button
              type="button"
              onClick={handleDiscardFailed}
              className="min-h-11 rounded-lg border border-[#c3cbc6] bg-white px-4 text-xs font-semibold text-[#16181C]"
            >
              Descartar
            </button>
          </div>
        </section>
      )}
      {/* Cabeçalho do Treino */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#16181C] sm:text-3xl">
            Meu Treino de Hoje
          </h1>
          <p className="mt-1 text-sm text-[#4a5058]">
            {plan
              ? [plan.title, plan.objective?.trim()].filter(Boolean).join(' · ')
              : 'Nenhuma ficha ativa no momento.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {sessionStartedAt ? (
            <StatusBadge tone="neutral">
              <Timer className="h-3.5 w-3.5 text-[#0E7482]" aria-hidden="true" />
              Sessão {formatTimer(sessionElapsedSec)}
            </StatusBadge>
          ) : null}

          {dayStats.totalCount > 0 && (
            <StatusBadge
              tone={dayStats.completedCount === dayStats.totalCount ? 'success' : 'brand'}
            >
              {dayStats.completedCount}/{dayStats.totalCount} concluídos hoje
            </StatusBadge>
          )}
          {gamification.currentStreakDays > 0 && (
            <StatusBadge tone="brand">
              Sequência: {gamification.currentStreakDays}{' '}
              {gamification.currentStreakDays === 1 ? 'treino' : 'treinos'} ·{' '}
              {gamification.unlockedCount}/{gamification.totalBadges} medalhas
            </StatusBadge>
          )}
        </div>
      </div>

      {/* Resumo de Progresso + Botão Compartilhar (estilo Strava) */}
      {activeDay && mode === 'home' && dayStats.completedCount > 0 && (
        <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#b7e6ec] bg-[#f2fafb] p-4">
          <div className="space-y-1">
            <p className="text-sm font-bold text-[#16181C]">
              {dayStats.completedCount === dayStats.totalCount
                ? `Treino ${activeDay.code} concluído!`
                : `Treino ${activeDay.code} em andamento`}
            </p>
            <p className="text-xs text-[#4a5058] tabular-nums">
              {dayStats.totalSets} séries ·{' '}
              {dayStats.totalVolumeKg > 0
                ? `${dayStats.totalVolumeKg.toLocaleString('pt-BR')} kg movidos`
                : 'Peso corporal'}
              {durationMinutes > 0 ? ` · ${durationMinutes} min` : ''}
              {dayStats.bestHighlight ? ` · ${dayStats.bestHighlight}` : ''}
            </p>
          </div>
          <Button
            type="button"
            variant="dark"
            onClick={() => setShowSharePanel((prev) => !prev)}
            className="min-h-10 px-3.5 text-xs"
          >
            <Share2 className="h-4 w-4 text-[#35C8D8]" aria-hidden="true" />
            {showSharePanel ? 'Ocultar card' : 'Compartilhar treino'}
          </Button>
        </section>
      )}

      {/* Gerador visual de card para Status WhatsApp / Instagram */}
      {showSharePanel && activeDay && (
        <WorkoutSharePanel
          dateIso={todayIso}
          onClose={() => setShowSharePanel(false)}
          summary={{
            workoutTitle: `Treino ${activeDay.code} — ${activeDay.name}`,
            workoutSubtitle: plan?.title ?? 'FOC Forma',
            dateLabel: formatDatePtBr(todayIso),
            durationMinutes,
            completedExercises: dayStats.completedCount,
            totalExercises: dayStats.totalCount,
            totalSets: dayStats.totalSets,
            totalVolumeKg: dayStats.totalVolumeKg,
            studentName: student.fullName,
            showStudentName: true,
            highlightText: dayStats.bestHighlight,
            exercises: dayStats.shareExercises,
          }}
        />
      )}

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

      {/* Estado vazio quando aluno ainda não tem ficha */}
      {!plan && (
        <Card className="foc-enter px-6">
          <EmptyState
            icon={ClipboardList}
            title="Nenhuma ficha de treino publicada ainda"
            description="Assim que seu personal trainer montar sua ficha, os exercícios com animação e check-in aparecerão aqui."
          />
        </Card>
      )}

      {/* Seletor de Divisão A / B / C */}
      {plan && mode === 'home' && (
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
                  setShowSharePanel(false);
                }}
                className={`min-h-12 rounded-xl border px-4 py-2 text-left transition-colors ${
                  isSelected
                    ? 'border-[#16181C] bg-[#16181C] text-white'
                    : 'border-[#dce1de] bg-white text-[#16181C] hover:border-[#0E7482]'
                }`}
              >
                <p className="font-display text-sm font-bold">Treino {day.code}</p>
                <p className={`text-xs ${isSelected ? 'text-[#35C8D8]' : 'text-[#4a5058]'}`}>
                  {day.weekdayHint}
                </p>
              </button>
            );
          })}
        </div>
      )}

      {/* Início: lista curta do dia + botão Começar */}
      {activeDay && mode === 'home' && (
        <section className="foc-enter space-y-4">
          <Card className="space-y-3 p-5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs font-medium text-[#4a5058]">{plan?.title}</p>
                <h2 className="font-display text-xl font-bold text-[#16181C]">
                  Treino {activeDay.code} — {activeDay.name}
                </h2>
              </div>
              <span className="text-xs text-[#4a5058]">{activeDay.weekdayHint}</span>
            </div>
            {(() => {
              const totalSetsDay = activeDay.exercises.reduce((a, it) => a + it.sets, 0);
              const doneSetsDay = activeDay.exercises.reduce(
                (a, it) =>
                  a + (completedSetsMap[it.id] ?? savedSetsFor(it.id, it.sets)).length,
                0
              );
              return (
                <div className="space-y-1.5">
                  <ProgressBar value={doneSetsDay} max={totalSetsDay} label="Progresso do dia em séries" />
                  <p className="text-xs tabular-nums text-[#4a5058]">
                    {doneSetsDay} de {totalSetsDay} séries
                  </p>
                </div>
              );
            })()}
          </Card>

          <ol className="divide-y divide-[#eef1f0] overflow-hidden rounded-2xl border border-[#e1e5e3] bg-white shadow-[var(--shadow-card)]">
            {activeDay.exercises.map((item, idx) => {
              const ex = exerciseMap.get(item.exerciseId);
              const done = isItemDone(item);
              return (
                <li key={item.id} className="flex min-h-14 items-center gap-3 px-4 py-3">
                  <span
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold tabular-nums ${
                      done ? 'bg-[#157F4C] text-white' : 'bg-[#eef1f0] text-[#16181C]'
                    }`}
                  >
                    {done ? <Check className="h-4 w-4" aria-hidden="true" /> : idx + 1}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-sm font-semibold text-[#16181C]">
                    {ex?.namePt ?? 'Exercício'}
                  </span>
                  <span className="shrink-0 text-xs tabular-nums text-[#4a5058]">
                    {item.sets} × {item.reps}
                  </span>
                </li>
              );
            })}
          </ol>

          {activeDay.exercises.length > 0 && (
            <Button
              type="button"
              variant="primary"
              onClick={startWorkout}
              className="min-h-14 w-full text-base shadow-[var(--shadow-card)]"
            >
              <Play className="h-5 w-5" aria-hidden="true" />
              {dayStats.completedCount > 0 || sessionStartedAt ? 'Continuar' : 'Começar'}
            </Button>
          )}
        </section>
      )}

      {/* Modo foco: um exercício por vez */}
      {activeDay && mode === 'focus' && activeDay.exercises[focusIndex] && (() => {
        const item = activeDay.exercises[focusIndex];
        const ex = exerciseMap.get(item.exerciseId);
        const total = activeDay.exercises.length;
        const isLast = focusIndex === total - 1;
        const existing = todayCheckinByWex.get(item.id);
        const done = Boolean(existing);
        const loadHistory = getExerciseLoadHistory(checkins, item.exerciseId, 4);
        const currentLoad = suggestedLoadFor(item);
        const currentRpe = rpeDrafts[item.id] ?? todayAnyCheckinByWex.get(item.id)?.rpe ?? 8;
        const currentNote =
          noteDrafts[item.id] ?? todayAnyCheckinByWex.get(item.id)?.studentNote ?? '';
        const checkedSets = completedSetsMap[item.id] ?? savedSetsFor(item.id, item.sets);
        const progress = computeExerciseProgress(checkins, item.exerciseId, todayIso, currentLoad);
        const goTo = (next: number) => {
          setFocusIndex(next);
          setShowDetails(false);
        };

        return (
          <section className="foc-enter space-y-4" aria-label="Exercício em foco">
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs font-semibold tabular-nums text-[#4a5058]">
                Exercício {focusIndex + 1} de {total} · Treino {activeDay.code}
              </p>
              <button
                type="button"
                onClick={() => setMode('home')}
                className="min-h-10 rounded-lg px-3 text-xs font-semibold text-[#0E7482] hover:bg-[#e6f7f9]"
              >
                Ver lista
              </button>
            </div>
            <ProgressBar value={focusIndex + 1} max={total} label="Progresso do treino" />

            <div>
              <h2
                className={`font-display text-2xl font-bold ${
                  done ? 'text-[#157F4C]' : 'text-[#16181C]'
                }`}
              >
                {ex?.namePt ?? 'Exercício'}
              </h2>
              <p className="text-sm text-[#4a5058]">
                {ex?.muscleGroup} · {ex?.equipment}
              </p>
            </div>

            {ex && <ExerciseMediaPlayer exercise={ex} large />}

            <Card className="space-y-4 p-4">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <p className="font-display text-xl font-bold tabular-nums text-[#16181C]">
                  {item.sets} séries × {item.reps}
                </p>
                <label className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[#dce1de] bg-white px-3 text-sm text-[#16181C]">
                  <span className="text-[#4a5058]">Carga:</span>
                  <input
                    type="number"
                    min={0}
                    step={0.5}
                    aria-label={`Carga executada em kg para ${ex?.namePt ?? 'exercício'}`}
                    value={currentLoad}
                    onChange={(e) =>
                      setLoadDrafts((prev) => ({ ...prev, [item.id]: Number(e.target.value) }))
                    }
                    className="w-16 bg-transparent font-semibold tabular-nums focus:outline-none"
                  />
                  <span className="text-[#4a5058]">kg</span>
                </label>
              </div>

              <div>
                <p className="mb-2 text-xs font-medium text-[#4a5058]">
                  Séries feitas ({checkedSets.length}/{item.sets}) — toque para marcar
                </p>
                <div className="flex flex-wrap gap-2">
                  {Array.from({ length: item.sets }, (_, sIdx) => {
                    const num = sIdx + 1;
                    const setChecked = checkedSets.includes(num);
                    return (
                      <button
                        key={`${num}-${setChecked}`}
                        type="button"
                        onClick={() => handleToggleSet(item, num)}
                        aria-pressed={setChecked}
                        className={`inline-flex min-h-12 min-w-14 items-center justify-center gap-1 rounded-full border-2 px-4 text-sm font-bold tabular-nums transition-colors active:scale-95 ${
                          setChecked
                            ? 'foc-pop border-[#0E7482] bg-[#0E7482] text-white'
                            : 'border-[#c3cbc6] bg-white text-[#16181C] hover:border-[#0E7482]'
                        }`}
                      >
                        {setChecked && <Check className="h-4 w-4" strokeWidth={3} aria-hidden="true" />}
                        S{num}
                      </button>
                    );
                  })}
                </div>
              </div>

              {progress.previousLoadKg !== null && (
                <p
                  className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium ${
                    (progress.deltaKg ?? 0) > 0
                      ? 'bg-[#e7f5ee] text-[#157F4C]'
                      : 'bg-[#eef1f0] text-[#4a5058]'
                  }`}
                >
                  <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" />
                  Última: {progress.previousLoadKg} kg
                  {progress.deltaKg !== null && progress.deltaKg !== 0
                    ? ` (${progress.deltaKg > 0 ? '+' : ''}${progress.deltaKg} kg)`
                    : ''}
                </p>
              )}

              {item.notes && (
                <p className="text-xs text-[#4a5058]">
                  <strong className="font-semibold text-[#16181C]">Nota do personal:</strong>{' '}
                  {item.notes}
                </p>
              )}

              <button
                type="button"
                onClick={() => setShowDetails((v) => !v)}
                aria-expanded={showDetails}
                className="inline-flex min-h-10 items-center gap-1 rounded-lg px-2.5 text-xs font-semibold text-[#0E7482] hover:bg-[#e6f7f9]"
              >
                Detalhes
                {showDetails ? (
                  <ChevronUp className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <ChevronDown className="h-4 w-4" aria-hidden="true" />
                )}
              </button>

              {showDetails && (
                <div className="space-y-4 border-t border-[#eef1f0] pt-4">
                  <div className="flex flex-wrap items-center gap-2 text-xs tabular-nums">
                    <label className="inline-flex min-h-9 items-center gap-1.5 rounded-md border border-[#dce1de] bg-white px-2.5 py-1 text-[#16181C]">
                      <span className="text-[#4a5058]">Esforço (RPE):</span>
                      <select
                        aria-label={`Esforço RPE para ${ex?.namePt ?? 'exercício'}`}
                        value={currentRpe}
                        onChange={(e) =>
                          setRpeDrafts((prev) => ({ ...prev, [item.id]: Number(e.target.value) }))
                        }
                        className="bg-transparent font-semibold text-[#16181C] focus:outline-none"
                      >
                        {[6, 7, 8, 9, 10].map((n) => (
                          <option key={n} value={n}>
                            {n}/10
                          </option>
                        ))}
                      </select>
                    </label>
                    <button
                      type="button"
                      onClick={() => startRest(item.restSeconds)}
                      className="inline-flex min-h-9 items-center gap-1 rounded-md border border-[#b7e6ec] bg-[#e6f7f9] px-2.5 py-1 font-medium text-[#0E7482] hover:bg-[#d4f1f5]"
                    >
                      <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                      Descanso {item.restSeconds}s
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleCheckin(item)}
                      aria-pressed={done}
                      className="min-h-9 rounded-md border border-[#c3cbc6] bg-white px-3 font-medium text-[#16181C] hover:bg-[#eef1f0]"
                    >
                      {done ? 'Desmarcar todas as séries' : 'Marcar todas as séries'}
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={currentNote}
                      onChange={(e) =>
                        setNoteDrafts((prev) => ({ ...prev, [item.id]: e.target.value }))
                      }
                      placeholder="Feedback rápido para o personal (ex.: subi carga, fácil, dor leve)..."
                      aria-label={`Observação do aluno para ${ex?.namePt ?? 'exercício'}`}
                      className="min-h-9 min-w-[200px] flex-1 rounded-md border border-[#dce1de] bg-white px-3 py-1.5 text-xs text-[#16181C] placeholder:text-[#646c75] focus:border-[#0E7482] focus:outline-none"
                    />
                    {done && (
                      <button
                        type="button"
                        onClick={() => persistExerciseCheckin(item, true)}
                        className="min-h-9 rounded-md border border-[#c3cbc6] bg-white px-3 text-xs font-medium text-[#16181C] hover:bg-[#eef1f0]"
                      >
                        Atualizar registro
                      </button>
                    )}
                  </div>

                  {loadHistory.recentEntries.length > 0 && (
                    <div className="space-y-2 rounded-lg border border-[#dce1de] bg-[#f7f8f7] p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-[#16181C]">
                          Histórico recente de carga
                        </span>
                        {loadHistory.bestLoadKg !== null && (
                          <span className="font-semibold tabular-nums text-[#0E7482]">
                            Recorde pessoal: {loadHistory.bestLoadKg} kg
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {loadHistory.recentEntries.map((entry, hIdx) => (
                          <div
                            key={`${entry.date}-${hIdx}`}
                            className="rounded-md border border-[#eef1f0] bg-white px-2.5 py-1.5 text-[11px] tabular-nums"
                          >
                            <span className="font-semibold text-[#16181C]">{entry.loadKg} kg</span>{' '}
                            <span className="text-[#4a5058]">
                              ({entry.reps}) · {formatDatePtBr(entry.date)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {ex && (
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
                  )}
                </div>
              )}
            </Card>

            <div className="flex gap-3">
              <Button
                type="button"
                variant="secondary"
                disabled={focusIndex === 0}
                onClick={() => goTo(focusIndex - 1)}
                className="min-h-14 flex-1"
              >
                <ChevronLeft className="h-5 w-5" aria-hidden="true" />
                Anterior
              </Button>
              {isLast ? (
                <Button
                  type="button"
                  variant="primary"
                  disabled={finishing}
                  onClick={finishWorkout}
                  className="min-h-14 flex-1"
                >
                  <Flag className="h-5 w-5" aria-hidden="true" />
                  {finishing ? 'Salvando...' : 'Concluir treino'}
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="primary"
                  onClick={() => goTo(focusIndex + 1)}
                  className="min-h-14 flex-1"
                >
                  Próximo
                  <ChevronRight className="h-5 w-5" aria-hidden="true" />
                </Button>
              )}
            </div>
          </section>
        );
      })()}

      {/* Treino concluído: resumo + compartilhar */}
      {activeDay && mode === 'done' && (
        <Card as="section" className="foc-enter space-y-4 p-6 text-center">
          <span className="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-[#e6f7f9] text-[#0E7482]">
            <Trophy className="h-7 w-7" strokeWidth={1.75} aria-hidden="true" />
          </span>
          <h2 className="font-display text-2xl font-bold text-[#16181C]">Treino concluído</h2>
          <div className="grid grid-cols-3 gap-2" aria-hidden="true">
            {[
              { n: dayStats.totalSets, l: 'séries' },
              { n: dayStats.completedCount, l: 'exercícios' },
              { n: durationMinutes > 0 ? `${durationMinutes} min` : '-', l: 'duração' },
            ].map((x) => (
              <div key={x.l} className="rounded-xl bg-[#f7f8f7] px-2 py-3">
                <p className="font-display text-2xl font-bold tabular-nums text-[#16181C]">{x.n}</p>
                <p className="text-xs text-[#4a5058]">{x.l}</p>
              </div>
            ))}
          </div>
          <p className="text-sm tabular-nums text-[#4a5058]">
            {dayStats.completedCount}/{dayStats.totalCount} exercícios · {dayStats.totalSets} séries
            {dayStats.totalVolumeKg > 0
              ? ` · ${dayStats.totalVolumeKg.toLocaleString('pt-BR')} kg movidos`
              : ''}
            {durationMinutes > 0 ? ` · ${durationMinutes} min` : ''}
          </p>
          {dayStats.bestHighlight && (
            <p className="text-sm font-semibold text-[#157F4C]">{dayStats.bestHighlight}</p>
          )}
          <div className="flex flex-wrap justify-center gap-3 pt-1">
            <Button
              type="button"
              variant="dark"
              onClick={() => setShowSharePanel((prev) => !prev)}
              className="min-h-12 px-5"
            >
              <Share2 className="h-4 w-4 text-[#35C8D8]" aria-hidden="true" />
              {showSharePanel ? 'Ocultar card' : 'Compartilhar treino'}
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                setShowSharePanel(false);
                setMode('home');
              }}
              className="min-h-12 px-5"
            >
              Voltar ao início
            </Button>
          </div>
        </Card>
      )}

      {/* Avaliação do personal trainer (alimenta o perfil público / diretório) */}
      <Card as="section" className="space-y-3 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-bold text-[#16181C]">
              Avaliar meu personal trainer
            </h2>
            <p className="text-xs text-[#4a5058]">
              Sua avaliação ajuda outros alunos a encontrarem um bom profissional no diretório FOC
              Forma.
            </p>
          </div>
          <Button
            type="button"
            variant="secondary"
            onClick={() => setShowReviewBox((prev) => !prev)}
            className="min-h-10 text-xs"
          >
            <Star className="h-3.5 w-3.5 text-[#9A5B00]" aria-hidden="true" />
            {showReviewBox ? 'Fechar avaliação' : 'Deixar avaliação'}
          </Button>
        </div>

        {showReviewBox && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setSavingReview(true);
              try {
                await dataService.submitTrainerReview(user, {
                  trainerId: student.trainerId,
                  studentId: student.id,
                  rating: reviewRating,
                  comment: reviewComment,
                });
                toast.success('Avaliação enviada', 'Obrigado pelo feedback sobre seu personal!');
                setShowReviewBox(false);
                setReviewComment('');
              } catch (err) {
                toast.error(
                  'Não foi possível salvar avaliação',
                  err instanceof Error ? err.message : 'Tente novamente.'
                );
              } finally {
                setSavingReview(false);
              }
            }}
            className="space-y-3 border-t border-[#eef1f0] pt-3"
          >
            <div className="flex items-center gap-1.5">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setReviewRating(star)}
                  aria-label={`Nota ${star} de 5`}
                  className={`inline-flex h-10 w-10 items-center justify-center rounded-lg border transition-colors ${
                    star <= reviewRating
                      ? 'border-[#f2d6a6] bg-[#fef4e4] text-[#9A5B00]'
                      : 'border-[#dce1de] bg-white text-[#9ea6b2]'
                  }`}
                >
                  <Star
                    className={`h-4 w-4 ${star <= reviewRating ? 'fill-current' : ''}`}
                    aria-hidden="true"
                  />
                </button>
              ))}
              <span className="ml-2 text-xs font-semibold text-[#16181C] tabular-nums">
                {reviewRating}.0 / 5
              </span>
            </div>

            <textarea
              rows={2}
              value={reviewComment}
              onChange={(e) => setReviewComment(e.target.value)}
              placeholder="Conte como está sendo o acompanhamento (opcional)..."
              className="w-full rounded-lg border border-[#c3cbc6] bg-white px-3 py-2 text-xs text-[#16181C] focus:border-[#0E7482] focus:outline-none"
            />
            <div className="flex justify-end">
              <Button
                type="submit"
                variant="primary"
                disabled={savingReview}
                className="min-h-10 text-xs"
              >
                {savingReview ? 'Enviando...' : 'Publicar avaliação'}
              </Button>
            </div>
          </form>
        )}
      </Card>
    </div>
  );
}
