import { useConfirmDialog } from '../../hooks/useConfirmDialog';
import { Collapse, PresenceBoundary } from '../../components/Motion';
import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useSearchParams } from "react-router-dom";
import {
  ArrowUp,
  ArrowDown,
  GripVertical,
  BookmarkPlus,
  CheckCircle2,
  Dumbbell,
  CopyPlus,
  History,
  Layers,
  Plus,
  Save,
  Sparkles,
  PlayCircle,
  Trash2,
  Undo2,
} from "lucide-react";
import { useUnsavedChanges } from "../../hooks/useUnsavedChanges";
import { useAuth } from "../../context/AuthContext";
import { getExerciseLoadHistory } from "../../domain/checkinStats";
import { useToast } from "../../components/ToastProvider";
import { ExerciseCatalogSearch } from "../../components/trainer/ExerciseCatalogSearch";
import { reorderItems } from "../../domain/exerciseSearch";
import { ReadyTemplatesPreview } from "../../components/trainer/ReadyTemplatesPreview";
import { BuilderStepTitle, PrescriptionStepper } from "../../components/trainer/PrescriptionStepper";
import { PRESCRIPTION_LIMITS as LIMITS, parseTypedNumber, stepNumber, stepReps } from "../../domain/prescription";
import { dataService } from "../../services/dataService";
import type {
  Exercise,
  Student,
  WorkoutCheckin,
  WorkoutDay,
  WorkoutExerciseItem,
  WorkoutPlan,
  WorkoutTemplate,
} from "../../types/domain";
import { ExercisePlayerSheet } from "../../components/exercises/ExercisePlayerSheet";
import {
  PageSkeleton,
  ErrorState,
  Button,
  Card,
  CardHeader,
  Chip,
  Field,
  formatDatePtBr,
  ICON_STROKE,
  IconButton,
  SelectInput,
  StatusBadge,
  TextInput,
} from "../../components/ui";
import { todayIsoLocal } from "../../lib/dates";
import {
  READY_WORKOUT_TEMPLATES,
  resolveCatalogExercise,
  type ReadyWorkoutTemplate,
} from "../../data/workoutTemplatesCatalog";

export function WorkoutsBuilderPage() {
  const { user } = useAuth();
  const toast = useToast();
  const { confirm, dialog: confirmationDialog } = useConfirmDialog();
  const [searchParams, setSearchParams] = useSearchParams();
  const [students, setStudents] = useState<Student[]>([]);
  const [loadingStudents, setLoadingStudents] = useState(true);
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [reloadKey, setReloadKey] = useState(0);
  const [selectedStudentId, setSelectedStudentId] = useState<string>(
    searchParams.get("aluno") || "",
  );
  const [loadingPlan, setLoadingPlan] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [savedSnapshot, setSavedSnapshot] = useState("");
  const [plan, setPlan] = useState<WorkoutPlan | null>(null);
  const [templates, setTemplates] = useState<WorkoutTemplate[]>([]);
  const [showTemplates, setShowTemplates] = useState(false);
  const [batchStudentIds, setBatchStudentIds] = useState<string[]>([]);
  const [applyingTemplateId, setApplyingTemplateId] = useState<string | null>(
    null,
  );
  const [studentCheckins, setStudentCheckins] = useState<WorkoutCheckin[]>([]);
  const [activeDayId, setActiveDayId] = useState<string>("");
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [reorderMessage, setReorderMessage] = useState("");
  const [lastRemoved, setLastRemoved] = useState<{ item: WorkoutExerciseItem; dayId: string; index: number; name: string } | null>(null);
  useEffect(() => {
    if (!lastRemoved) return;
    const timer = window.setTimeout(() => setLastRemoved(null), 10000);
    return () => window.clearTimeout(timer);
  }, [lastRemoved]);
  const [previewExerciseId, setPreviewExerciseId] = useState<string | null>(
    null,
  );
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [otherPlans, setOtherPlans] = useState<
    { student: Student; plan: WorkoutPlan }[]
  >([]);
  const [copyFromId, setCopyFromId] = useState("");

  const confirmLeave = useUnsavedChanges(!!plan && !!savedSnapshot && JSON.stringify(plan) !== savedSnapshot);
  const closePreview = useCallback(() => setPreviewExerciseId(null), []);
  useEffect(() => {
    if (!user) return;
    let active = true;
    setLoadingStudents(true); setLoadError(false);
    Promise.all([
      dataService.listStudents(user),
      dataService.listExercises(user),
      dataService.listWorkoutTemplates(user).catch(() => []),
    ])
      .then(([st, ex, tpl]) => {
        if (!active) return;
        setStudents(st);
        setExercises(ex);
        setTemplates(tpl);

        const initialStudent =
          searchParams.get("aluno") &&
          st.some((s) => s.id === searchParams.get("aluno"))
            ? searchParams.get("aluno")!
            : st[0]?.id || "";
        setSelectedStudentId(initialStudent);
      })
      .catch(() => { if (active) setLoadError(true); })
      .finally(() => { if (active) setLoadingStudents(false); });
    return () => { active = false; };
  }, [user]);

  useEffect(() => {
    if (!user || !selectedStudentId) return;
    let active = true;
    setLoadingPlan(true); setPlan(null); setLoadError(false);
    Promise.all([
      dataService.listWorkoutPlans(user, selectedStudentId),
      dataService.listCheckins(user, selectedStudentId),
    ]).then(([plans, chks]) => {
      if (!active) return;
      setStudentCheckins(chks);
      const current = plans.find((p) => p.active) ?? plans[0];
      if (current) {
        setPlan(structuredClone(current));
        setSavedSnapshot(JSON.stringify(current));
        setActiveDayId(current.days[0]?.id ?? "");
      } else {
        const freshDayId = `day-${Date.now()}`;
        const fresh: WorkoutPlan = {
          id: "",
          trainerId: user.id,
          studentId: selectedStudentId,
          title: "Ficha Inicial — Adaptação",
          objective: "Construir base técnica e consistência semanal",
          active: true,
          startsAt: todayIsoLocal(),
          days: [
            {
              id: freshDayId,
              code: "A",
              name: "Treino A — Corpo Todo",
              weekdayHint: "Segunda e Quinta",
              sortOrder: 0,
              exercises: [],
            },
          ],
        };
        setPlan(fresh);
        setSavedSnapshot(JSON.stringify(fresh));
        setActiveDayId(freshDayId);
      }
      setSavedMsg(null);
    }).catch(() => { if (active) setLoadError(true); })
      .finally(() => { if (active) setLoadingPlan(false); });
    return () => { active = false; };
  }, [user, selectedStudentId, reloadKey]);

  useEffect(() => {
    if (!user || students.length < 2) {
      setOtherPlans([]);
      return;
    }
    let cancelled = false;
    Promise.all(
      students
        .filter((st) => st.id !== selectedStudentId)
        .map(async (st) => {
          const plans = await dataService
            .listWorkoutPlans(user, st.id)
            .catch(() => []);
          const current = plans.find((p) => p.active) ?? plans[0];
          return current && current.days.some((d) => d.exercises.length > 0)
            ? { student: st, plan: current }
            : null;
        }),
    ).then((rows) => {
      if (!cancelled) setOtherPlans(rows.filter((r) => r !== null));
    });
    return () => {
      cancelled = true;
    };
  }, [user, students, selectedStudentId, reloadKey]);

  useEffect(() => {
    const id = searchParams.get("aluno");
    if (id && id !== selectedStudentId && students.some(student => student.id === id)) {
      setSavedSnapshot("");
      setSelectedStudentId(id);
    }
  }, [searchParams, students]);

  const exerciseMap = new Map(exercises.map((e) => [e.id, e]));
  const activeDay =
    plan?.days.find((d) => d.id === activeDayId) ?? plan?.days[0] ?? null;

  const handleSelectStudent = (id: string) => {
    if (!confirmLeave()) return;
    setSavedSnapshot("");
    setLastRemoved(null);
    setSelectedStudentId(id);
    setSearchParams({ aluno: id });
  };

  const addSplitDay = () => {
    if (!plan) return;
    const codes = ["A", "B", "C", "D", "E"];
    const nextCode = codes.find((code) => !plan.days.some((day) => day.code === code)) ?? String(plan.days.length + 1);
    const newDay: WorkoutDay = {
      id: `day-${Date.now()}`,
      code: nextCode,
      name: `Treino ${nextCode}`,
      weekdayHint: "A definir",
      sortOrder: plan.days.length,
      exercises: [],
    };
    setPlan({ ...plan, days: [...plan.days, newDay] });
    setActiveDayId(newDay.id);
  };

  const addAlternative = () => {
    if (!plan || !activeDay || activeDay.alternativeForCode) return;
    const existing = plan.days.find((day) => day.alternativeForCode === activeDay.code);
    if (existing) { setActiveDayId(existing.id); return; }
    const alternative: WorkoutDay = {
      ...activeDay, id: `alternative-${Date.now()}`, code: `${activeDay.code}-alt`,
      name: `Alternativo · ${activeDay.name}`, alternativeForCode: activeDay.code,
      weekdayHint: '', sortOrder: plan.days.length,
      exercises: activeDay.exercises.map((ex, i) => ({ ...ex, id: `alt-ex-${Date.now()}-${i}` })),
    };
    setPlan({ ...plan, days: [...plan.days, alternative] });
    setActiveDayId(alternative.id);
  };

  const updateDayField = (dayId: string, patch: Partial<WorkoutDay>) => {
    if (!plan) return;
    setPlan({
      ...plan,
      days: plan.days.map((d) => (d.id === dayId ? { ...d, ...patch } : d)),
    });
  };

  const addExerciseToDay = (exerciseId: string) => {
    if (!activeDay || !exerciseMap.has(exerciseId)) return;
    const dayId = activeDay.id;
    setSavedMsg(null);
    setPlan(current => current ? { ...current, days: current.days.map(day => day.id !== dayId ? day : {
      ...day, exercises: [...day.exercises, {
        id: `wex-${crypto.randomUUID()}`, exerciseId, sortOrder: day.exercises.length,
        sets: 3, reps: "10-12", loadKg: 0, restSeconds: 60, notes: "",
      }],
    }) } : current);
  };

  const moveExercise = (from: string, to: string) => {
    if (!activeDay || from === to) return;
    updateDayField(activeDay.id, { exercises: reorderItems(activeDay.exercises, from, to) });
    setSavedMsg(null);
    setReorderMessage('Ordem do treino atualizada. Salve a ficha para disponibilizar ao aluno.');
  };

  const updateExerciseItem = (
    itemId: string,
    patch: Partial<WorkoutExerciseItem>,
  ) => {
    if (!plan || !activeDay) return;
    updateDayField(activeDay.id, {
      exercises: activeDay.exercises.map((item) =>
        item.id === itemId ? { ...item, ...patch } : item,
      ),
    });
  };

  const removeExerciseItem = (itemId: string) => {
    if (!plan || !activeDay) return;
    const index = activeDay.exercises.findIndex((item) => item.id === itemId);
    if (index < 0) return;
    const item = activeDay.exercises[index];
    updateDayField(activeDay.id, {
      exercises: activeDay.exercises.filter((entry) => entry.id !== itemId),
    });
    setSavedMsg(null);
    setLastRemoved({ item, dayId: activeDay.id, index, name: exerciseMap.get(item.exerciseId)?.namePt ?? 'Exercício' });
  };

  const undoRemove = () => {
    if (!lastRemoved) return;
    const { item, dayId, index } = lastRemoved;
    setPlan(current => current ? { ...current, days: current.days.map(day => {
      if (day.id !== dayId || day.exercises.some(entry => entry.id === item.id)) return day;
      const exercises = [...day.exercises];
      exercises.splice(Math.min(index, exercises.length), 0, item);
      return { ...day, exercises };
    }) } : current);
    setActiveDayId(dayId);
    setLastRemoved(null);
  };

  const duplicateExerciseItem = (itemId: string) => {
    if (!plan || !activeDay) return;
    const index = activeDay.exercises.findIndex((item) => item.id === itemId);
    if (index < 0) return;
    const copy = { ...activeDay.exercises[index], id: `wex-${crypto.randomUUID()}` };
    const exercises = [...activeDay.exercises];
    exercises.splice(index + 1, 0, copy);
    updateDayField(activeDay.id, { exercises });
    setSavedMsg(null);
    setReorderMessage(`${exerciseMap.get(copy.exerciseId)?.namePt ?? 'Exercício'} duplicado logo abaixo.`);
  };

  const handleSave = async () => {
    if (!user || !plan) {
      toast.warning(
        "Nenhum aluno selecionado",
        "Cadastre um aluno primeiro para montar e salvar a ficha de treino.",
      );
      return;
    }
    if (!plan.days.some(day => day.exercises.length)) return;
    setSaving(true);
    setSavedMsg(null);
    try {
      const saved = await dataService.saveWorkoutPlan(user, plan);
      // Divisões novas ganham id do banco: mantém aberta a mesma divisão (pela posição)
      const activeIdx = plan.days.findIndex((d) => d.id === activeDayId);
      setPlan(saved);
      setSavedSnapshot(JSON.stringify(saved));
      setActiveDayId(saved.days[Math.max(activeIdx, 0)]?.id ?? "");
      const msg =
        "Ficha de treino salva. O aluno já pode acessar.";
      setSavedMsg(msg);
      toast.success("Ficha salva com sucesso", msg);
    } catch (err) {
      toast.error(
        "Erro ao salvar ficha",
        err instanceof Error ? err.message : "Tente novamente em instantes.",
      );
    } finally {
      setSaving(false);
    }
  };

  const [savingTemplate, setSavingTemplate] = useState(false);
  const removeDay = async (dayId: string) => {
    if (!plan || plan.days.length <= 1) return;
    const day = plan.days.find((d) => d.id === dayId);
    if (!day?.alternativeForCode && plan.days.filter((d) => !d.alternativeForCode).length <= 1) return;
    if (
      !await confirm(
        `Remover o Treino ${day?.code ?? ""} e sua alternativa da ficha? Ao salvar, o histórico dessas divisões será apagado.`,
      )
    ) {
      return;
    }
    const remaining = plan.days.filter((d) => d.id !== dayId && d.alternativeForCode !== day?.code);
    setPlan({ ...plan, days: remaining });
    setActiveDayId(remaining[0]?.id ?? "");
  };

  const handleSaveAsTemplate = async () => {
    if (!user || !plan || savingTemplate) return;
    if (!plan.title.trim()) {
      toast.warning(
        "Informe o título",
        "Dê um título à ficha antes de salvá-la como modelo.",
      );
      return;
    }
    if (plan.days.every((d) => d.exercises.length === 0)) {
      toast.warning(
        "Ficha vazia",
        "Adicione exercícios antes de salvar como modelo.",
      );
      return;
    }
    setSavingTemplate(true);
    try {
      const created = await dataService.saveWorkoutTemplate(user, {
        title: plan.title,
        objective: plan.objective,
        category: `${plan.days.length} divisões`,
        days: plan.days,
      });
      setTemplates((prev) => [created, ...prev]);
      toast.success(
        "Modelo reutilizável salvo",
        `"${created.title}" agora pode ser aplicado em segundos para outros alunos.`,
      );
    } catch (err) {
      toast.error(
        "Erro ao salvar modelo",
        err instanceof Error ? err.message : "Tente novamente.",
      );
    } finally {
      setSavingTemplate(false);
    }
  };

  const currentHasExercises =
    !!plan && plan.days.some((d) => d.exercises.length > 0);

  const confirmReplace = async () =>
    !currentHasExercises ||
    await confirm(
      "A ficha atual já tem exercícios. Substituir pelo novo conteúdo?",
    );

  const handleApplyReadyTemplate = async (tpl: ReadyWorkoutTemplate) => {
    if (!plan || !await confirmReplace()) return;
    const stamp = Date.now();
    const skipped: string[] = [];
    const days: WorkoutDay[] = tpl.days.map((d, di) => ({
      id: `day-${stamp}-${di}`,
      code: d.code,
      name: d.name,
      weekdayHint: d.weekdayHint,
      sortOrder: di,
      exercises: d.exercises.flatMap((row, ei) => {
        const found = resolveCatalogExercise(row.catalogId, exercises);
        if (!found) {
          skipped.push(row.catalogId);
          return [];
        }
        return [
          {
            id: `wex-${stamp}-${di}-${ei}`,
            exerciseId: found.id,
            sortOrder: ei,
            sets: row.sets,
            reps: row.reps,
            loadKg: 0,
            restSeconds: row.restSeconds,
            notes: row.notes ?? "",
          },
        ];
      }),
    }));
    const usable = days.filter((d) => d.exercises.length > 0);
    if (usable.length === 0) {
      toast.warning(
        "Modelo não aplicado",
        "Os exercícios deste modelo não estão na sua biblioteca. Importe o catálogo em Exercícios.",
      );
      return;
    }
    setPlan({
      ...plan,
      title: tpl.title,
      objective: tpl.objective,
      days: usable,
    });
    setActiveDayId(usable[0].id);
    setSavedMsg(null);
    toast.info(
      "Modelo aplicado",
      skipped.length > 0
        ? `${skipped.length} exercício(s) não estavam na sua biblioteca e foram pulados. Revise e clique em "Salvar ficha do aluno".`
        : 'Revise cargas e clique em "Salvar ficha do aluno".',
    );
  };

  const handleCopyFromStudent = async () => {
    const source = otherPlans.find((o) => o.student.id === copyFromId);
    if (!plan || !source || !await confirmReplace()) return;
    const stamp = Date.now();
    const days: WorkoutDay[] = source.plan.days.map((d, di) => ({
      ...structuredClone(d),
      id: `day-${stamp}-${di}`,
      sortOrder: di,
      exercises: d.exercises.map((item, ei) => ({
        ...structuredClone(item),
        id: `wex-${stamp}-${di}-${ei}`,
        sortOrder: ei,
      })),
    }));
    setPlan({
      ...plan,
      title: source.plan.title,
      objective: source.plan.objective,
      days,
    });
    setActiveDayId(days[0]?.id ?? "");
    setSavedMsg(null);
    setCopyFromId("");
    toast.info(
      "Ficha copiada",
      `Ficha de ${source.student.fullName} carregada. Revise e clique em "Salvar ficha do aluno".`,
    );
  };

  const handleLoadTemplateIntoCurrent = (tpl: WorkoutTemplate) => {
    if (!plan) return;
    const clonedDays = structuredClone(tpl.days);
    setPlan({
      ...plan,
      title: tpl.title,
      objective: tpl.objective,
      days: clonedDays,
    });
    setActiveDayId(clonedDays[0]?.id ?? "");
    toast.info(
      "Modelo carregado",
      'Ajuste cargas se necessário e clique em "Salvar ficha do aluno".',
    );
  };

  const handleBatchApplyTemplate = async (tpl: WorkoutTemplate) => {
    if (!user || batchStudentIds.length === 0) {
      toast.warning(
        "Selecione os alunos",
        "Marque pelo menos um aluno para prescrever este modelo em lote.",
      );
      return;
    }
    setApplyingTemplateId(tpl.id);
    // Um aluno por vez, com resultado individual: falha em um não interrompe os outros
    const todayIso = todayIsoLocal();
    const failed: string[] = [];
    let ok = 0;
    for (const stId of batchStudentIds) {
      try {
        await dataService.saveWorkoutPlan(user, {
          id: "",
          trainerId: user.id,
          studentId: stId,
          title: tpl.title,
          objective: tpl.objective,
          active: true,
          startsAt: todayIso,
          days: structuredClone(tpl.days),
        });
        ok += 1;
      } catch (err) {
        const name = students.find((st) => st.id === stId)?.fullName ?? "Aluno";
        failed.push(`${name}: ${err instanceof Error ? err.message : "erro"}`);
      }
    }
    if (ok > 0) {
      toast.success(
        "Modelo prescrito em lote",
        `"${tpl.title}" agora é a ficha ativa de ${ok} aluno(s).`,
      );
    }
    if (failed.length > 0) {
      toast.error(
        `Não aplicado para ${failed.length} aluno(s)`,
        failed.join(" · "),
      );
    }
    // Recarrega a ficha aberta se o aluno selecionado recebeu o modelo
    if (batchStudentIds.includes(selectedStudentId)) setReloadKey((k) => k + 1);
    setBatchStudentIds([]);
    setApplyingTemplateId(null);
  };

  const handleDeleteTemplate = async (tplId: string) => {
    if (!user) return;
    const tpl = templates.find((t) => t.id === tplId);
    if (
      !await confirm(
        `Excluir o modelo "${tpl?.title ?? ""}"? Esta ação não pode ser desfeita.`,
      )
    ) {
      return;
    }
    try {
      await dataService.deleteWorkoutTemplate(user, tplId);
      setTemplates((prev) => prev.filter((t) => t.id !== tplId));
      toast.info("Modelo removido");
    } catch (err) {
      toast.error(
        "Erro ao remover modelo",
        err instanceof Error ? err.message : "Tente novamente.",
      );
    }
  };

  const previewExercise = previewExerciseId
    ? exerciseMap.get(previewExerciseId)
    : null;

  if (loadingStudents || loadingPlan || (selectedStudentId && !plan && !loadError)) return <PageSkeleton />;
  if (loadError) return <ErrorState title="Não foi possível carregar o montador." onRetry={() => window.location.reload()} />;
  return (
    <div className="foc-enter space-y-6 pb-24">
      {confirmationDialog}
      {activeDay && createPortal(<div className="fixed bottom-20 inset-x-3 z-30 mx-auto flex max-w-lg items-center justify-between gap-3 rounded-card border border-line bg-surface px-4 py-3 shadow-raised md:bottom-5 md:left-auto md:right-6">
        <a href="#workout-order" className="min-w-0 text-sm font-semibold text-ink focus-visible:outline-2 focus-visible:outline-brand-ink">
          Treino {activeDay.code} · <span key={activeDay.exercises.length} className="foc-pop inline-block tabular-nums">{activeDay.exercises.length} {activeDay.exercises.length === 1 ? 'exercício' : 'exercícios'}</span>
        </a>
        <Button size="sm" disabled={saving || !currentHasExercises} onClick={handleSave}>{saving ? 'Salvando…' : 'Salvar ficha'}</Button>
      </div>, document.body)}

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-ink sm:text-4xl">
            Montador de Treinos
          </h1>
          <p className="mt-1 max-w-xl text-sm text-ink-secondary">
            Monte fichas por aluno, consulte a última carga executada e
            reutilize modelos prontos em minutos.
          </p>
        </div>

      </div>

      {savedMsg && (
        <div
          role="status"
          className="inline-flex w-full items-center gap-2 rounded-control border border-success-line bg-success-soft px-4 py-3 text-sm text-success"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          {savedMsg}
        </div>
      )}

      {/* Aviso quando não há aluno cadastrado */}
      {!loadingStudents && students.length === 0 ? (
        <ReadyTemplatesPreview />
      ) : (
        /* Seleção do Aluno e Cabeçalho da Ficha */
        <Card as="section" className="space-y-4 p-5 sm:p-6">
          <BuilderStepTitle step={1} title="Escolha o aluno" />
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <Field label="Aluno" htmlFor="wb-student">
              <SelectInput
                id="wb-student"
                value={selectedStudentId}
                onChange={(e) => handleSelectStudent(e.target.value)}
              >
                {students.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.fullName} ({st.status})
                  </option>
                ))}
              </SelectInput>
            </Field>

            {plan && (
              <>
                <Field label="Título da ficha" htmlFor="wb-title">
                  <TextInput
                    id="wb-title"
                    value={plan.title}
                    onChange={(e) =>
                      setPlan({ ...plan, title: e.target.value })
                    }
                  />
                </Field>
                <Field label="Objetivo do ciclo" htmlFor="wb-obj">
                  <TextInput
                    id="wb-obj"
                    value={plan.objective}
                    onChange={(e) =>
                      setPlan({ ...plan, objective: e.target.value })
                    }
                  />
                </Field>
              </>
            )}
          </div>
        </Card>
      )}

      {plan && (
        <Card as="section" className="space-y-5 p-5 sm:p-6">
          {/* Abas das Divisões A/B/C */}
          <div className="flex flex-wrap items-center gap-2 border-b border-line pb-4">
            {plan.days.map((day) => (
              <Chip
                key={day.id}
                active={activeDay?.id === day.id}
                onClick={() => setActiveDayId(day.id)}
              >
                {day.alternativeForCode ? `Alternativo ${day.alternativeForCode}` : `Treino ${day.code}`} ({day.exercises.length})
              </Chip>
            ))}
            <Button
              type="button"
              variant="secondary"
              onClick={addSplitDay}
              size="sm"
            >
              <Plus className="h-4 w-4" strokeWidth={ICON_STROKE} aria-hidden="true" />
              Nova divisão
            </Button>
            {activeDay && !activeDay.alternativeForCode && (
              <Button type="button" variant="secondary" size="sm" onClick={addAlternative}>
                {plan.days.some((d) => d.alternativeForCode === activeDay.code) ? 'Editar alternativo' : 'Adicionar treino alternativo'}
              </Button>
            )}
            {activeDay && (activeDay.alternativeForCode || plan.days.filter((d) => !d.alternativeForCode).length > 1) && (
              <Button
                type="button"
                variant="ghost"
                onClick={() => removeDay(activeDay.id)}
                size="sm"
                className="text-danger hover:text-danger"
              >
                Remover Treino {activeDay.code}
              </Button>
            )}
          </div>

          {activeDay && (
            <div className="space-y-5">
              {activeDay.alternativeForCode && <p className="text-sm text-ink-secondary">Alternativa ao treino {activeDay.alternativeForCode}. Edite os exercícios e salve a ficha; o aluno alterna com um toque.</p>}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field
                  label={`Nome do Treino ${activeDay.code}`}
                  htmlFor="day-name"
                >
                  <TextInput
                    id="day-name"
                    value={activeDay.name}
                    onChange={(e) =>
                      updateDayField(activeDay.id, { name: e.target.value })
                    }
                  />
                </Field>
                <Field label="Dias sugeridos" htmlFor="day-hint">
                  <TextInput
                    id="day-hint"
                    value={activeDay.weekdayHint}
                    onChange={(e) =>
                      updateDayField(activeDay.id, {
                        weekdayHint: e.target.value,
                      })
                    }
                    placeholder="Ex.: Segunda e Quinta"
                  />
                </Field>
              </div>

              <ExerciseCatalogSearch key={user?.id} ownerId={user?.id ?? ''} exercises={exercises}
                onAdd={addExerciseToDay} counts={activeDay.exercises.reduce<Record<string, number>>((counts, item) => {
                  counts[item.exerciseId] = (counts[item.exerciseId] ?? 0) + 1; return counts;
                }, {})} heading={<BuilderStepTitle step={2} title="Adicione exercícios" />} />
              <div id="workout-order" className="scroll-mt-24 space-y-1">
                <BuilderStepTitle step={3} title={`Ajuste o treino ${activeDay.code}`} />
                <p className="text-sm text-ink-secondary">Séries, repetições, carga e intervalo em cada exercício. Arraste pela alça ou use as setas para ordenar.</p>
                <p role="status" className="text-sm text-brand-ink">{reorderMessage}</p>
              </div>

              <PresenceBoundary>{previewExercise && <ExercisePlayerSheet exercise={previewExercise} onClose={closePreview} />}</PresenceBoundary>

              {/* Lista de exercícios da divisão */}
              {activeDay.exercises.length === 0 ? (
                <p className="rounded-control border border-dashed border-border-strong bg-surface-subtle p-6 text-center text-sm text-ink-secondary">
                  Nenhum exercício neste treino ainda. Busque acima e toque em &quot;Adicionar&quot;.
                </p>
              ) : (
                <div className="space-y-3">
                  {activeDay.exercises.map((item, index) => {
                    const ex = exerciseMap.get(item.exerciseId);
                    const exName = ex?.namePt ?? "exercício";
                    const loadHist = getExerciseLoadHistory(
                      studentCheckins,
                      item.exerciseId,
                      3,
                    );
                    return (
                      <div
                        key={item.id}
                        data-workout-item={item.id}
                        onDragOver={e => e.preventDefault()}
                        onDrop={e => { e.preventDefault(); if (draggedId) moveExercise(draggedId, item.id); setDraggedId(null); }}
                        className="foc-enter space-y-3 rounded-card border border-line bg-surface p-4 shadow-card"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex min-w-0 flex-wrap items-center gap-2">
                            <button type="button" aria-label={`Arrastar ${ex?.namePt ?? 'exercício'}`} draggable
                              className="flex h-11 w-11 shrink-0 touch-none items-center justify-center rounded-control text-ink-muted hover:bg-surface-subtle focus-visible:outline-2 focus-visible:outline-brand-ink cursor-grab active:cursor-grabbing"
                              onDragStart={e => { setDraggedId(item.id); e.dataTransfer.setData('text/plain', item.id); }}
                              onDragEnd={() => setDraggedId(null)}
                              onPointerDown={e => { if (e.pointerType !== 'mouse') { e.currentTarget.setPointerCapture(e.pointerId); setDraggedId(item.id); } }}
                              onPointerMove={e => { if (e.pointerType !== 'mouse' && draggedId === item.id) {
                                if (e.clientY > window.innerHeight - 100) window.scrollBy(0, 12);
                                if (e.clientY < 100) window.scrollBy(0, -12);
                              } }}
                              onPointerUp={e => { if (e.pointerType !== 'mouse' && draggedId) {
                                const target = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-workout-item]')?.getAttribute('data-workout-item');
                                if (target) moveExercise(draggedId, target); setDraggedId(null);
                              } }} onPointerCancel={() => setDraggedId(null)}>
                              <GripVertical className="h-5 w-5" aria-hidden="true" />
                            </button>
                            <span className="inline-flex h-7 w-7 items-center justify-center rounded-control bg-ink text-xs font-bold text-canvas tabular-nums">
                              {index + 1}
                            </span>
                            <h3 className="font-display text-base font-bold text-ink">
                              {ex?.namePt ?? "Exercício"}
                            </h3>
                            {ex && (
                              <StatusBadge tone="neutral">
                                {ex.muscleGroup}
                              </StatusBadge>
                            )}
                          </div>
                          <div className="flex w-full items-center gap-1 sm:w-auto">
                            <IconButton icon={ArrowUp} label={`Subir ${ex?.namePt}`} disabled={index === 0} onClick={() => moveExercise(item.id, activeDay.exercises[index - 1].id)} />
                            <IconButton icon={ArrowDown} label={`Descer ${ex?.namePt}`} disabled={index === activeDay.exercises.length - 1} onClick={() => moveExercise(item.id, activeDay.exercises[index + 1].id)} />
                            <IconButton icon={CopyPlus} label={`Duplicar ${ex?.namePt ?? "exercício"}`} onClick={() => duplicateExerciseItem(item.id)} />
                            {ex && (
                              <button
                                type="button"
                                onClick={() =>
                                  setPreviewExerciseId(
                                    previewExerciseId === ex.id ? null : ex.id,
                                  )
                                }
                                aria-label={`Ver vídeo de ${ex.namePt}`}
                                className="inline-flex min-h-11 items-center gap-1.5 rounded-control px-2.5 text-sm font-semibold text-brand-ink hover:bg-surface-subtle focus-visible:outline-2 focus-visible:outline-brand-ink"
                              >
                                <PlayCircle className="h-5 w-5" strokeWidth={ICON_STROKE} aria-hidden="true" />
                                Vídeo
                              </button>
                            )}
                            <IconButton
                              icon={Trash2}
                              label={`Remover ${ex?.namePt ?? "exercício"}`}
                              onClick={() => removeExerciseItem(item.id)}
                              className="ml-auto text-danger hover:bg-danger-soft hover:text-danger"
                            />
                          </div>
                        </div>

                        {/* Histórico real de carga executada pelo aluno para ajuste do próximo treino */}
                        {loadHist.lastLoadKg !== null && (
                          <div className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-brand-line bg-brand-soft px-3 py-2 text-xs tabular-nums">
                            <span className="inline-flex items-center gap-1.5 text-ink">
                              <History
                                className="h-3.5 w-3.5 text-brand-ink"
                                aria-hidden="true"
                              />
                              Última carga executada:{" "}
                              <strong>{loadHist.lastLoadKg} kg</strong> (
                              {formatDatePtBr(loadHist.lastDate ?? "")})
                              {loadHist.bestLoadKg !== null &&
                              loadHist.bestLoadKg > loadHist.lastLoadKg
                                ? ` · Recorde: ${loadHist.bestLoadKg} kg`
                                : ""}
                            </span>
                            {loadHist.lastLoadKg !== item.loadKg && (
                              <button
                                type="button"
                                onClick={() =>
                                  updateExerciseItem(item.id, {
                                    loadKg: loadHist.lastLoadKg!,
                                  })
                                }
                                className="font-semibold text-brand-ink hover:underline"
                              >
                                Aplicar {loadHist.lastLoadKg} kg na ficha
                              </button>
                            )}
                          </div>
                        )}

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-y-4 lg:grid-cols-4">
                          <PrescriptionStepper
                            id={`sets-${item.id}`}
                            label="Séries"
                            context={exName}
                            inputMode="numeric"
                            display={String(item.sets)}
                            onType={(raw) => {
                              const value = parseTypedNumber(raw, { integer: true });
                              if (value !== null && value >= LIMITS.sets.min && value <= LIMITS.sets.max) updateExerciseItem(item.id, { sets: value });
                            }}
                            canDecrement={item.sets > LIMITS.sets.min}
                            canIncrement={item.sets < LIMITS.sets.max}
                            onDecrement={() => updateExerciseItem(item.id, { sets: stepNumber(item.sets, -1, LIMITS.sets.min, LIMITS.sets.max) })}
                            onIncrement={() => updateExerciseItem(item.id, { sets: stepNumber(item.sets, 1, LIMITS.sets.min, LIMITS.sets.max) })}
                          />
                          <PrescriptionStepper
                            id={`reps-${item.id}`}
                            label="Repetições"
                            context={exName}
                            inputMode="text"
                            display={item.reps}
                            onType={(raw) => updateExerciseItem(item.id, { reps: raw })}
                            canDecrement={stepReps(item.reps, -1) !== null}
                            canIncrement={stepReps(item.reps, 1) !== null}
                            onDecrement={() => { const next = stepReps(item.reps, -1); if (next) updateExerciseItem(item.id, { reps: next }); }}
                            onIncrement={() => { const next = stepReps(item.reps, 1); if (next) updateExerciseItem(item.id, { reps: next }); }}
                          />
                          <PrescriptionStepper
                            id={`load-${item.id}`}
                            label="Carga (kg)"
                            context={exName}
                            inputMode="decimal"
                            display={String(item.loadKg).replace('.', ',')}
                            onType={(raw) => {
                              const value = parseTypedNumber(raw);
                              if (raw.trim() === '') updateExerciseItem(item.id, { loadKg: 0 });
                              else if (value !== null && value <= LIMITS.loadKg.max) updateExerciseItem(item.id, { loadKg: value });
                            }}
                            canDecrement={item.loadKg > LIMITS.loadKg.min}
                            canIncrement={item.loadKg < LIMITS.loadKg.max}
                            onDecrement={() => updateExerciseItem(item.id, { loadKg: stepNumber(item.loadKg, -LIMITS.loadKg.step, LIMITS.loadKg.min, LIMITS.loadKg.max) })}
                            onIncrement={() => updateExerciseItem(item.id, { loadKg: stepNumber(item.loadKg, LIMITS.loadKg.step, LIMITS.loadKg.min, LIMITS.loadKg.max) })}
                          />
                          <PrescriptionStepper
                            id={`rest-${item.id}`}
                            label="Intervalo (s)"
                            context={exName}
                            inputMode="numeric"
                            display={String(item.restSeconds)}
                            onType={(raw) => {
                              const value = parseTypedNumber(raw, { integer: true });
                              if (value !== null && value <= LIMITS.restSeconds.max) updateExerciseItem(item.id, { restSeconds: value });
                            }}
                            canDecrement={item.restSeconds > LIMITS.restSeconds.min}
                            canIncrement={item.restSeconds < LIMITS.restSeconds.max}
                            onDecrement={() => updateExerciseItem(item.id, { restSeconds: stepNumber(item.restSeconds, -LIMITS.restSeconds.step, LIMITS.restSeconds.min, LIMITS.restSeconds.max) })}
                            onIncrement={() => updateExerciseItem(item.id, { restSeconds: stepNumber(item.restSeconds, LIMITS.restSeconds.step, LIMITS.restSeconds.min, LIMITS.restSeconds.max) })}
                          />
                        </div>

                        <Field
                          label="Observações técnicas para o aluno"
                          htmlFor={`notes-${item.id}`}
                        >
                          <TextInput
                            id={`notes-${item.id}`}
                            value={item.notes ?? ""}
                            onChange={(e) =>
                              updateExerciseItem(item.id, {
                                notes: e.target.value,
                              })
                            }
                            placeholder="Ex.: Cadência controlada, pausa de 1s no pico..."
                          />
                        </Field>
                      </div>
                    );
                  })}
                </div>
              )}

              {lastRemoved && lastRemoved.dayId === activeDay.id && (
                <div role="status" className="foc-pop flex flex-wrap items-center justify-between gap-2 rounded-control border border-line bg-surface-subtle px-4 py-2">
                  <span className="min-w-0 text-sm text-ink"><strong>{lastRemoved.name}</strong> removido do treino.</span>
                  <Button type="button" size="sm" variant="secondary" onClick={undoRemove}>
                    <Undo2 className="h-4 w-4" strokeWidth={ICON_STROKE} aria-hidden="true" />
                    Desfazer
                  </Button>
                </div>
              )}

              <div className="flex flex-col gap-3 border-t border-line pt-5 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0 space-y-1">
                  <BuilderStepTitle step={4} title="Salve a ficha" />
                  <p className="text-sm text-ink-secondary">O aluno só vê as mudanças depois de salvar.</p>
                </div>
                <Button type="button" variant="primary" disabled={saving || !currentHasExercises} onClick={handleSave} className="w-full sm:w-auto">
                  <Save className="h-4 w-4" strokeWidth={ICON_STROKE} aria-hidden="true" />
                  {saving ? "Salvando ficha..." : "Salvar ficha do aluno"}
                </Button>
              </div>
            </div>
          )}
        </Card>
      )}

      {plan && (
        <Card as="section" className="space-y-4 p-5 sm:p-6">
          <div>
            <CardHeader icon={Sparkles} title="Começar de um modelo pronto" />
            <p className="mt-1.5 text-sm text-ink-secondary">
              Aplique em 1 toque e ajuste depois. Nada é salvo até você clicar
              em &quot;Salvar ficha do aluno&quot;.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {READY_WORKOUT_TEMPLATES.map((tpl) => (
              <Card
                as="article"
                interactive
                key={tpl.key}
                className="flex flex-col justify-between gap-3 bg-surface-subtle p-4 shadow-none"
              >
                <div>
                  <span className="mb-2 inline-flex h-9 w-9 items-center justify-center rounded-control bg-brand-soft text-brand-ink">
                    <Dumbbell className="h-4 w-4" strokeWidth={ICON_STROKE} aria-hidden="true" />
                  </span>
                  <h3 className="font-display text-sm font-bold text-ink">
                    {tpl.title}
                  </h3>
                  <p className="mt-1 line-clamp-3 min-h-[3.75rem] text-xs text-ink-secondary">
                    {tpl.summary}
                  </p>
                  <p className="mt-1 text-xs font-medium text-ink-muted">
                    {tpl.days.length} {tpl.days.length === 1 ? "treino" : "treinos"} ·{" "}
                    {tpl.days.reduce((n, d) => n + d.exercises.length, 0)} {tpl.days.reduce((n, d) => n + d.exercises.length, 0) === 1 ? 'exercício' : 'exercícios'}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => handleApplyReadyTemplate(tpl)}
                  aria-label={`Aplicar modelo ${tpl.title}`}
                >
                  Aplicar modelo
                </Button>
              </Card>
            ))}
          </div>
          {otherPlans.length > 0 && (
            <div className="flex flex-wrap items-end gap-3 border-t border-line pt-4">
              <div className="min-w-[220px] flex-1">
                <Field
                  label="Copiar ficha de outro aluno"
                  htmlFor="wb-copy-from"
                >
                  <SelectInput
                    id="wb-copy-from"
                    value={copyFromId}
                    onChange={(e) => setCopyFromId(e.target.value)}
                  >
                    <option value="">Escolha um aluno</option>
                    {otherPlans.map((o) => (
                      <option key={o.student.id} value={o.student.id}>
                        {o.student.fullName} — {o.plan.title}
                      </option>
                    ))}
                  </SelectInput>
                </Field>
              </div>
              <Button
                type="button"
                variant="secondary"
                disabled={!copyFromId}
                onClick={handleCopyFromStudent}
              >
                <CopyPlus className="h-4 w-4" aria-hidden="true" />
                Copiar ficha
              </Button>
            </div>
          )}
          <details className="rounded-control border border-line bg-surface-subtle px-4 py-3">
            <summary className="cursor-pointer text-sm font-semibold text-ink">
              Mais opções
            </summary>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setShowTemplates((prev) => !prev)}
              >
                <Layers className="h-4 w-4" aria-hidden="true" />
                Meus modelos salvos ({templates.length})
              </Button>
              {plan && (
                <Button
                  type="button"
                  variant="secondary"
                  onClick={handleSaveAsTemplate}
                  disabled={savingTemplate}
                >
                  <BookmarkPlus className="h-4 w-4" aria-hidden="true" />
                  {savingTemplate ? "Salvando..." : "Salvar como modelo"}
                </Button>
              )}
            </div>
            <p className="mt-2 text-xs text-ink-secondary">
              Salve esta ficha como modelo seu ou aplique modelos salvos em
              vários alunos de uma vez.
            </p>
          </details>
        </Card>
      )}

      {/* Painel de Modelos de Treino Reutilizáveis */}
      <Collapse open={Boolean(showTemplates)}>{showTemplates && (<Card as="section" className="space-y-4 border-brand-line p-5 sm:p-6">
          <div>
            <CardHeader icon={Layers} title="Modelos de Treino Reutilizáveis" />
            <p className="mt-1.5 text-sm text-ink-secondary">
              Carregue um modelo no aluno atual ou marque vários alunos abaixo
              para prescrever em lote.
            </p>
          </div>

          {templates.length === 0 ? (
            <p className="rounded-control border border-dashed border-border-strong bg-surface-subtle p-5 text-center text-xs text-ink-secondary">
              Nenhum modelo salvo ainda. Monte uma ficha abaixo e clique em
              &quot;Salvar como modelo&quot; para reutilizá-la com outros
              alunos.
            </p>
          ) : (
            <>
              {students.length > 0 && (
                <div className="rounded-control bg-surface-subtle p-3 border border-line space-y-2">
                  <p className="text-xs font-semibold text-ink">
                    Aplicação rápida em lote (selecione os alunos):
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {students
                      .filter((st) => st.status === "ativo")
                      .map((st) => {
                        const checked = batchStudentIds.includes(st.id);
                        return (
                          <label
                            key={st.id}
                            className={`inline-flex items-center gap-1.5 rounded-control border px-2.5 py-1.5 text-xs ${
                              checked
                                ? "border-brand-ink bg-brand-soft font-semibold text-brand-ink"
                                : "border-border bg-surface text-ink-secondary"
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() =>
                                setBatchStudentIds((prev) =>
                                  checked
                                    ? prev.filter((id) => id !== st.id)
                                    : [...prev, st.id],
                                )
                              }
                              className="h-3.5 w-3.5 accent-brand-ink"
                            />
                            {st.fullName}
                          </label>
                        );
                      })}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {templates.map((tpl) => (
                  <article
                    key={tpl.id}
                    className="rounded-card border border-line bg-surface-subtle p-4 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="font-display text-sm font-bold text-ink">
                          {tpl.title}
                        </h3>
                        <p className="line-clamp-2 min-h-8 text-xs text-ink-secondary">
                          {tpl.objective || "Sem objetivo"}
                        </p>
                        <p className="text-xs font-medium text-ink-muted">
                          {tpl.days.length} {tpl.days.length === 1 ? "treino" : "treinos"} ·{" "}
                          {tpl.days.reduce((n, d) => n + d.exercises.length, 0)} {tpl.days.reduce((n, d) => n + d.exercises.length, 0) === 1 ? 'exercício' : 'exercícios'}
                        </p>
                      </div>
                      <IconButton
                        icon={Trash2}
                        label={`Excluir modelo ${tpl.title}`}
                        onClick={() => handleDeleteTemplate(tpl.id)}
                        className="text-danger hover:bg-danger-soft hover:text-danger"
                      />
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {plan && (
                        <Button
                          type="button"
                          variant="secondary"
                          onClick={() => handleLoadTemplateIntoCurrent(tpl)}
                          size="sm"
                        >
                          Carregar na ficha atual
                        </Button>
                      )}
                      {students.length > 0 && (
                        <Button
                          type="button"
                          variant="primary"
                          disabled={applyingTemplateId === tpl.id}
                          onClick={() => handleBatchApplyTemplate(tpl)}
                          size="sm"
                        >
                          <CopyPlus
                            className="h-4 w-4"
                            strokeWidth={ICON_STROKE}
                            aria-hidden="true"
                          />
                          {applyingTemplateId === tpl.id
                            ? "Aplicando..."
                            : `Aplicar em lote (${batchStudentIds.length})`}
                        </Button>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            </>
          )}
        </Card>)}</Collapse>
    </div>
  );
}
