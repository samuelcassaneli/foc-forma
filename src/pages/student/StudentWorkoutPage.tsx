import { Collapse } from '../../components/Motion';
import { TrainerFeedbackReplies } from '../../components/TrainerFeedbackReplies';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Check,
  Flag,
  Flame,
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
  Chip,
  EmptyState,
  formatDatePtBr,
  ICON_STROKE,
  ProgressBar,
  Skeleton,
  SelectInput,
  StatusBadge,
  TextArea,
  TextInput,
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
  const activeDay = plan?.days.find((d) => d.id === selectedDayId) ?? plan?.days.find((d) => !d.alternativeForCode) ?? null;
  const primaryDay = activeDay?.alternativeForCode ? plan?.days.find((d) => d.code === activeDay.alternativeForCode && !d.alternativeForCode) : activeDay;
  const alternativeDay = plan?.days.find((d) => d.alternativeForCode === primaryDay?.code);
  const activeDayLabel = activeDay?.alternativeForCode ? `Alternativo ${activeDay.alternativeForCode}` : `Treino ${activeDay?.code ?? ""}`;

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
        <span className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-soft text-brand-ink">
          <Compass className="h-6 w-6" strokeWidth={ICON_STROKE} aria-hidden="true" />
        </span>
        <h1 className="text-xl font-bold text-ink">
          Você ainda não está vinculado a um personal trainer
        </h1>
        <p className="text-sm leading-relaxed text-ink-secondary">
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
            : `${setsDone} ${setsDone === 1 ? 'série salva' : 'séries salvas'} para o acompanhamento do seu personal.`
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

  const daySets = {
    total: activeDay ? activeDay.exercises.reduce((a, it) => a + it.sets, 0) : 0,
    done: activeDay
      ? activeDay.exercises.reduce(
          (a, it) => a + (completedSetsMap[it.id] ?? savedSetsFor(it.id, it.sets)).length,
          0
        )
      : 0,
  };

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
          className="space-y-2 rounded-card border border-danger-line bg-danger-soft p-4 text-sm text-danger"
        >
          <p className="font-semibold">
            {failedCheckins.length} registro(s) de treino feitos sem internet não foram aceitos pelo servidor.
          </p>
          <p className="text-xs">{failedCheckins[0].error}</p>
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" variant="dark" onClick={handleRetryFailed}>
              Tentar enviar de novo
            </Button>
            <Button type="button" size="sm" variant="secondary" onClick={handleDiscardFailed}>
              Descartar
            </Button>
          </div>
        </section>
      )}
      {/* Cabeçalho do Treino */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
            Meu Treino de Hoje
          </h1>
          <p className="mt-1 text-sm text-ink-secondary">
            {plan
              ? [plan.title, plan.objective?.trim()].filter(Boolean).join(' · ')
              : 'Nenhuma ficha ativa no momento.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {gamification.currentStreakDays > 0 && (
            <span
              aria-label={`Sequência: ${gamification.currentStreakDays} ${
                gamification.currentStreakDays === 1 ? 'dia seguido' : 'dias seguidos'
              }`}
              className="inline-flex items-center gap-1.5 rounded-full border border-warning-line bg-warning-soft px-3 py-1.5 text-sm font-bold tabular-nums text-warning"
            >
              <Flame className="h-4 w-4" strokeWidth={ICON_STROKE} aria-hidden="true" />
              {gamification.currentStreakDays}{' '}
              {gamification.currentStreakDays === 1 ? 'dia seguido' : 'dias seguidos'}
            </span>
          )}
          {sessionStartedAt ? (
            <StatusBadge tone="neutral">
              <Timer className="h-3.5 w-3.5 text-brand-ink" aria-hidden="true" />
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
        </div>
      </div>

      {/* Resumo de Progresso + Botão Compartilhar (estilo Strava) */}
      {activeDay && mode === 'home' && dayStats.completedCount > 0 && (
        <section className="flex flex-wrap items-center justify-between gap-4 rounded-card border border-brand-line bg-brand-soft p-4">
          <div className="space-y-1">
            <p className="text-sm font-bold text-ink">
              {dayStats.completedCount === dayStats.totalCount
                ? `${activeDayLabel} concluído!`
                : `${activeDayLabel} em andamento`}
            </p>
            <p className="text-xs text-ink-secondary tabular-nums">
              {dayStats.totalSets} {dayStats.totalSets === 1 ? 'série' : 'séries'} ·{' '}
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
            size="sm"
            onClick={() => setShowSharePanel((prev) => !prev)}
          >
            <Share2 className="h-4 w-4 text-brand" strokeWidth={ICON_STROKE} aria-hidden="true" />
            {showSharePanel ? 'Ocultar card' : 'Compartilhar treino'}
          </Button>
        </section>
      )}

      {/* Gerador visual de card para Status WhatsApp / Instagram */}
      <Collapse open={Boolean(showSharePanel && activeDay)}>{showSharePanel && activeDay && (<WorkoutSharePanel
          dateIso={todayIso}
          onClose={() => setShowSharePanel(false)}
          summary={{
            workoutTitle: `${activeDayLabel} — ${activeDay.name}`,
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
        />)}</Collapse>

      {/* Timer de Descanso Fixo/Ativo */}
      {(restRunning || restRemaining > 0) && (
        <section
          aria-live="polite"
          className="flex flex-wrap items-center justify-between gap-3 rounded-card bg-ink px-5 py-4 text-canvas shadow-raised"
        >
          <div className="flex items-center gap-3">
            <Clock className="h-5 w-5 text-brand" strokeWidth={ICON_STROKE} aria-hidden="true" />
            <div>
              <p className="text-xs text-ink-faint">Tempo de descanso</p>
              <p className="text-2xl font-bold tabular-nums text-brand">
                {formatTimer(restRemaining)}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setRestRunning((r) => !r)}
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
              size="sm"
              onClick={() => {
                setRestRunning(false);
                setRestRemaining(0);
              }}
              className="text-canvas/80 hover:bg-white/10 hover:text-white"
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

      {mode === 'home' && primaryDay && alternativeDay && (
        <Button type="button" variant="secondary" aria-pressed={Boolean(activeDay?.alternativeForCode)} onClick={() => {
          setSelectedDayId(activeDay?.alternativeForCode ? primaryDay.id : alternativeDay.id);
          setShowSharePanel(false);
        }}>
          {activeDay?.alternativeForCode ? `Voltar ao treino ${primaryDay.code}` : 'Usar treino alternativo'}
        </Button>
      )}

      {mode === 'home' && <TrainerFeedbackReplies />}

      {/* Seletor de Divisão A / B / C */}
      {plan && mode === 'home' && (
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Divisões do treino">
          {plan.days.filter((day) => !day.alternativeForCode).map((day) => {
            const isSelected = primaryDay?.id === day.id;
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
                className={`min-h-12 rounded-control border px-4 py-2 text-left transition-colors focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)] ${
                  isSelected
                    ? 'border-ink bg-ink text-canvas'
                    : 'border-border bg-surface text-ink hover:border-border-strong'
                }`}
              >
                <p className="text-sm font-bold">Treino {day.code}</p>
                {day.weekdayHint?.trim() && (
                  <p className={`text-xs ${isSelected ? 'text-brand' : 'text-ink-secondary'}`}>
                    {day.weekdayHint}
                  </p>
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* Início: cartão do treino + lista do dia + botão Começar */}
      {activeDay && mode === 'home' && (
        <section className="foc-enter space-y-4">
          <Card className="space-y-4 p-5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs font-medium text-ink-secondary">{plan?.title}</p>
                <h2 className="text-xl font-bold text-ink">
                  {activeDayLabel} — {activeDay.name}
                </h2>
              </div>
              {activeDay.weekdayHint?.trim() && (
                <StatusBadge tone="neutral">{activeDay.weekdayHint}</StatusBadge>
              )}
            </div>
            <div className="space-y-1.5">
              <ProgressBar
                value={daySets.done}
                max={daySets.total}
                label="Progresso do dia em séries"
              />
              <p className="text-xs tabular-nums text-ink-secondary">
                {daySets.done} de {daySets.total} {daySets.total === 1 ? 'série' : 'séries'}
              </p>
            </div>
          </Card>

          <Card as="section" className="overflow-hidden">
            <ol className="divide-y divide-line">
              {activeDay.exercises.map((item, idx) => {
                const ex = exerciseMap.get(item.exerciseId);
                const done = isItemDone(item);
                return (
                  <li key={item.id} className="flex min-h-14 items-center gap-3 px-4 py-3">
                    <span
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold tabular-nums ${
                        done ? 'bg-success-fill text-white' : 'bg-surface-sunken text-ink'
                      }`}
                    >
                      {done ? (
                        <Check className="h-4 w-4" strokeWidth={ICON_STROKE} aria-hidden="true" />
                      ) : (
                        idx + 1
                      )}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-sm font-semibold text-ink">
                      {ex?.namePt ?? 'Exercício'}
                    </span>
                    <span className="shrink-0 text-xs tabular-nums text-ink-secondary">
                      {item.sets} × {item.reps}
                    </span>
                  </li>
                );
              })}
            </ol>
          </Card>

          {activeDay.exercises.length > 0 && (
            <Button type="button" variant="primary" size="lg" onClick={startWorkout} className="w-full">
              <Play className="h-5 w-5" strokeWidth={ICON_STROKE} aria-hidden="true" />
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
        const currentSet =
          Array.from({ length: item.sets }, (_, i) => i + 1).find((n) => !checkedSets.includes(n)) ??
          null;
        const goTo = (next: number) => {
          setFocusIndex(next);
          setShowDetails(false);
        };

        return (
          <section className="foc-enter space-y-4" aria-label="Exercício em foco">
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs font-semibold tabular-nums text-ink-secondary">
                Exercício {focusIndex + 1} de {total} · {activeDayLabel}
              </p>
              <Button type="button" variant="ghost" size="sm" onClick={() => setMode('home')}>
                Ver lista
              </Button>
            </div>
            <div className="space-y-1.5">
              <ProgressBar value={daySets.done} max={daySets.total} label="Progresso do treino" />
              <p className="text-xs tabular-nums text-ink-muted">
                {daySets.done} de {daySets.total} {daySets.total === 1 ? 'série' : 'séries'} do treino
              </p>
            </div>

            {ex && (
              <div className="relative">
                <ExerciseMediaPlayer exercise={ex} large />
                <div className="pointer-events-none absolute left-3 top-3 flex flex-wrap gap-1.5">
                  <span className="inline-flex items-center rounded-full bg-ink/80 px-2.5 py-1 text-xs font-semibold tabular-nums text-canvas backdrop-blur-sm">
                    {item.sets} × {item.reps}
                  </span>
                  {item.restSeconds > 0 && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-ink/80 px-2.5 py-1 text-xs font-semibold tabular-nums text-canvas backdrop-blur-sm">
                      <Clock className="h-3 w-3" strokeWidth={ICON_STROKE} aria-hidden="true" />
                      {item.restSeconds}s
                    </span>
                  )}
                </div>
              </div>
            )}

            <div>
              <h2 className={`text-2xl font-extrabold tracking-tight ${done ? 'text-success' : 'text-ink'}`}>
                {ex?.namePt ?? 'Exercício'}
              </h2>
              <p className="text-sm text-ink-secondary">
                {ex?.muscleGroup} · {ex?.equipment}
              </p>
              <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm tabular-nums text-ink-secondary">
                {progress.previousLoadKg !== null && (
                  <span className="inline-flex items-center gap-1 font-medium text-ink">
                    <TrendingUp className="h-4 w-4 text-ink-faint" strokeWidth={ICON_STROKE} aria-hidden="true" />
                    Última carga: {progress.previousLoadKg} kg
                    {progress.deltaKg !== null && progress.deltaKg !== 0 && (
                      <span className={(progress.deltaKg ?? 0) > 0 ? 'text-success' : 'text-ink-muted'}>
                        ({progress.deltaKg > 0 ? '+' : ''}
                        {progress.deltaKg} kg)
                      </span>
                    )}
                  </span>
                )}
                {progress.previousLoadKg !== null && <span aria-hidden="true">·</span>}
                <label className="inline-flex items-center gap-1.5">
                  <span>Hoje:</span>
                  <TextInput
                    type="number"
                    min={0}
                    step={0.5}
                    aria-label={`Carga executada em kg para ${ex?.namePt ?? 'exercício'}`}
                    value={currentLoad}
                    onChange={(e) =>
                      setLoadDrafts((prev) => ({ ...prev, [item.id]: Number(e.target.value) }))
                    }
                    className="!w-20 !px-2.5 text-center font-semibold tabular-nums"
                  />
                  <span>kg</span>
                </label>
              </p>
            </div>

            <div>
              <p className="mb-2 text-xs font-medium text-ink-secondary">
                Séries feitas ({checkedSets.length}/{item.sets})
              </p>
              <ul className="space-y-2">
                {Array.from({ length: item.sets }, (_, sIdx) => {
                  const num = sIdx + 1;
                  const setChecked = checkedSets.includes(num);
                  const isCurrent = currentSet === num;
                  const load = currentLoad > 0 ? ` · ${currentLoad} kg` : '';
                  return (
                    <li
                      key={`${num}-${setChecked}`}
                      className={`flex items-center gap-2 rounded-card border p-1.5 transition-colors ${
                        setChecked
                          ? 'foc-pop border-success-line bg-success-soft'
                          : isCurrent
                            ? 'border-brand-line bg-surface shadow-card'
                            : 'border-line bg-surface'
                      }`}
                    >
                      <button
                        type="button"
                        aria-label={`S${num}`}
                        aria-pressed={setChecked}
                        title={`Série ${num} · ${item.reps} reps${load}`}
                        onClick={() => handleToggleSet(item, num)}
                        className="flex min-h-12 flex-1 items-center gap-3 rounded-control px-2 text-left focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)] active:scale-[0.99]"
                      >
                        <span
                          aria-hidden="true"
                          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-bold tabular-nums ${
                            setChecked ? 'bg-success-fill text-white' : 'bg-surface-sunken text-ink'
                          }`}
                        >
                          {setChecked ? (
                            <Check className="h-5 w-5" strokeWidth={2.5} aria-hidden="true" />
                          ) : (
                            num
                          )}
                        </span>
                        <span
                          aria-hidden="true"
                          className={`text-sm font-semibold tabular-nums ${
                            setChecked ? 'text-success' : 'text-ink'
                          }`}
                        >
                          Série {num} · {item.reps} reps{load}
                        </span>
                      </button>
                      {isCurrent && (
                        <Button
                          type="button"
                          variant="primary"
                          size="sm"
                          onClick={() => handleToggleSet(item, num)}
                        >
                          Marcar feita
                        </Button>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>

            <Card className="space-y-4 p-4">
              {item.notes && (
                <p className="text-sm text-ink-secondary">
                  <strong className="font-semibold text-ink">Nota do personal:</strong> {item.notes}
                </p>
              )}

              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setShowDetails((v) => !v)}
                aria-expanded={showDetails}
                className="text-brand-ink"
              >
                Detalhes
                {showDetails ? (
                  <ChevronUp className="h-4 w-4" strokeWidth={ICON_STROKE} aria-hidden="true" />
                ) : (
                  <ChevronDown className="h-4 w-4" strokeWidth={ICON_STROKE} aria-hidden="true" />
                )}
              </Button>

              <Collapse open={Boolean(showDetails)}>{showDetails && (<div className="space-y-4 border-t border-line pt-4">
                  <div className="flex flex-wrap items-center gap-2 text-xs tabular-nums">
                    <label className="inline-flex items-center gap-1.5 text-ink-secondary">
                      <span>Esforço (RPE):</span>
                      <SelectInput
                        aria-label={`Esforço RPE para ${ex?.namePt ?? 'exercício'}`}
                        value={currentRpe}
                        onChange={(e) =>
                          setRpeDrafts((prev) => ({ ...prev, [item.id]: Number(e.target.value) }))
                        }
                        className="!w-auto"
                      >
                        {[6, 7, 8, 9, 10].map((n) => (
                          <option key={n} value={n}>
                            {n}/10
                          </option>
                        ))}
                      </SelectInput>
                    </label>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => startRest(item.restSeconds)}
                    >
                      <Clock className="h-4 w-4" strokeWidth={ICON_STROKE} aria-hidden="true" />
                      Descanso {item.restSeconds}s
                    </Button>
                    <Chip
                      active={done}
                      onClick={() => handleToggleCheckin(item)}
                      className="text-xs"
                    >
                      {done ? 'Desmarcar todas as séries' : 'Marcar todas as séries'}
                    </Chip>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <TextInput
                      type="text"
                      value={currentNote}
                      onChange={(e) =>
                        setNoteDrafts((prev) => ({ ...prev, [item.id]: e.target.value }))
                      }
                      placeholder="Feedback rápido para o personal (ex.: subi carga, fácil, dor leve)..."
                      aria-label={`Observação do aluno para ${ex?.namePt ?? 'exercício'}`}
                      className="!min-w-[200px] !flex-1 !w-auto"
                    />
                    {done && (
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => persistExerciseCheckin(item, true)}
                      >
                        Atualizar registro
                      </Button>
                    )}
                  </div>

                  {loadHistory.recentEntries.length > 0 && (
                    <div className="space-y-2 rounded-control border border-line bg-surface-subtle p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-ink">Histórico recente de carga</span>
                        {loadHistory.bestLoadKg !== null && (
                          <span className="font-semibold tabular-nums text-brand-ink">
                            Recorde pessoal: {loadHistory.bestLoadKg} kg
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {loadHistory.recentEntries.map((entry, hIdx) => (
                          <div
                            key={`${entry.date}-${hIdx}`}
                            className="rounded-md border border-line bg-surface px-2.5 py-1.5 text-[11px] tabular-nums"
                          >
                            <span className="font-semibold text-ink">{entry.loadKg} kg</span>{' '}
                            <span className="text-ink-secondary">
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
                        <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-ink">
                          <ListOrdered className="h-4 w-4 text-brand-ink" strokeWidth={ICON_STROKE} aria-hidden="true" />
                          Como executar
                        </h4>
                        <ol className="list-decimal space-y-1.5 pl-4 text-xs leading-relaxed text-ink-secondary">
                          {ex.stepsPt.map((step, sIdx) => (
                            <li key={sIdx}>{step}</li>
                          ))}
                        </ol>
                      </div>
                      <div className="space-y-1.5">
                        <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-warning">
                          <AlertTriangle className="h-4 w-4" strokeWidth={ICON_STROKE} aria-hidden="true" />
                          Erros comuns
                        </h4>
                        <ul className="list-disc space-y-1.5 pl-4 text-xs leading-relaxed text-ink-secondary">
                          {ex.commonMistakesPt.map((mistake, mIdx) => (
                            <li key={mIdx}>{mistake}</li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  )}
                </div>)}</Collapse>
            </Card>

            <div className="flex gap-3">
              <Button
                type="button"
                variant="secondary"
                size="lg"
                disabled={focusIndex === 0}
                onClick={() => goTo(focusIndex - 1)}
                className="flex-1"
              >
                <ChevronLeft className="h-5 w-5" strokeWidth={ICON_STROKE} aria-hidden="true" />
                Anterior
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="lg"
                disabled={isLast}
                onClick={() => goTo(focusIndex + 1)}
                className="flex-1"
              >
                Próximo
                <ChevronRight className="h-5 w-5" strokeWidth={ICON_STROKE} aria-hidden="true" />
              </Button>
            </div>

            {/* Rodapé fixo: Concluir treino sempre à mão, acima da barra inferior */}
            <div className="sticky bottom-16 z-20 -mx-4 border-t border-line bg-surface px-4 py-3 shadow-raised md:bottom-0 md:mx-0 md:rounded-card md:border">
              <Button
                type="button"
                variant={daySets.total > 0 && daySets.done >= daySets.total ? 'success' : 'primary'}
                size="lg"
                loading={finishing}
                onClick={finishWorkout}
                className="w-full"
              >
                {!finishing && <Flag className="h-5 w-5" strokeWidth={ICON_STROKE} aria-hidden="true" />}
                {finishing ? 'Salvando...' : 'Concluir treino'}
              </Button>
            </div>
          </section>
        );
      })()}

      {/* Treino concluído: resumo + compartilhar */}
      {activeDay && mode === 'done' && (
        <Card as="section" className="foc-enter space-y-5 p-6 text-center">
          <span className="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-success-soft text-success">
            <Trophy className="h-7 w-7" strokeWidth={ICON_STROKE} aria-hidden="true" />
          </span>
          <h2 className="text-2xl font-extrabold tracking-tight text-ink">Treino concluído</h2>
          <div className="grid grid-cols-3 gap-2" aria-hidden="true">
            {[
              { n: dayStats.totalSets, l: dayStats.totalSets === 1 ? 'série' : 'séries' },
              { n: dayStats.completedCount, l: dayStats.completedCount === 1 ? 'exercício' : 'exercícios' },
              { n: durationMinutes > 0 ? `${durationMinutes} min` : '-', l: 'duração' },
            ].map((x) => (
              <div key={x.l} className="rounded-card bg-surface-subtle px-2 py-4">
                <p className="text-3xl font-extrabold tabular-nums leading-none text-ink">{x.n}</p>
                <p className="mt-1.5 text-xs text-ink-secondary">{x.l}</p>
              </div>
            ))}
          </div>
          <p className="text-sm tabular-nums text-ink-secondary">
            {dayStats.completedCount}/{dayStats.totalCount} {dayStats.totalCount === 1 ? 'exercício' : 'exercícios'} · {dayStats.totalSets} {dayStats.totalSets === 1 ? 'série' : 'séries'}
            {dayStats.totalVolumeKg > 0
              ? ` · ${dayStats.totalVolumeKg.toLocaleString('pt-BR')} kg movidos`
              : ''}
            {durationMinutes > 0 ? ` · ${durationMinutes} min` : ''}
          </p>
          {dayStats.bestHighlight && (
            <p className="text-sm font-semibold text-success">{dayStats.bestHighlight}</p>
          )}
          <div className="flex flex-wrap justify-center gap-3 pt-1">
            <Button
              type="button"
              variant="dark"
              onClick={() => setShowSharePanel((prev) => !prev)}
            >
              <Share2 className="h-4 w-4 text-brand" strokeWidth={ICON_STROKE} aria-hidden="true" />
              {showSharePanel ? 'Ocultar card' : 'Compartilhar treino'}
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                setShowSharePanel(false);
                setMode('home');
              }}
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
            <h2 className="text-base font-bold text-ink">Avaliar meu personal trainer</h2>
            <p className="text-xs text-ink-secondary">
              Sua avaliação ajuda outros alunos a encontrarem um bom profissional no diretório FOC
              Forma.
            </p>
          </div>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => setShowReviewBox((prev) => !prev)}
          >
            <Star className="h-4 w-4 text-warning" strokeWidth={ICON_STROKE} aria-hidden="true" />
            {showReviewBox ? 'Fechar avaliação' : 'Deixar avaliação'}
          </Button>
        </div>

        <Collapse open={Boolean(showReviewBox)}>{showReviewBox && (<form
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
            className="space-y-3 border-t border-line pt-3"
          >
            <div className="flex items-center gap-1.5">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setReviewRating(star)}
                  aria-label={`Nota ${star} de 5`}
                  className={`inline-flex h-11 w-11 items-center justify-center rounded-control border transition-colors focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)] ${
                    star <= reviewRating
                      ? 'border-warning-line bg-warning-soft text-warning'
                      : 'border-border bg-surface text-ink-faint'
                  }`}
                >
                  <Star
                    className={`h-4 w-4 ${star <= reviewRating ? 'fill-current' : ''}`}
                    strokeWidth={ICON_STROKE}
                    aria-hidden="true"
                  />
                </button>
              ))}
              <span className="ml-2 text-xs font-semibold text-ink tabular-nums">
                {reviewRating}.0 / 5
              </span>
            </div>

            <TextArea
              rows={2}
              value={reviewComment}
              onChange={(e) => setReviewComment(e.target.value)}
              placeholder="Conte como está sendo o acompanhamento (opcional)..."
              aria-label="Comentário sobre o personal"
            />
            <div className="flex justify-end">
              <Button type="submit" variant="primary" size="sm" loading={savingReview}>
                {savingReview ? 'Enviando...' : 'Publicar avaliação'}
              </Button>
            </div>
          </form>)}</Collapse>
      </Card>
    </div>
  );
}
