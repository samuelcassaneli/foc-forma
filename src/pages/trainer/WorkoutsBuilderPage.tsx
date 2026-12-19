import { useConfirmDialog } from '../../hooks/useConfirmDialog';
import { PresenceBoundary } from '../../components/Motion';
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  ArrowDown,
  ArrowUp,
  BookmarkPlus,
  CheckCircle2,
  CopyPlus,
  Layers,
  Plus,
  Settings2,
  Sparkles,
  Trash2,
  Undo2,
} from "lucide-react";
import { useUnsavedChanges } from "../../hooks/useUnsavedChanges";
import { useAuth } from "../../context/AuthContext";
import { getExerciseLoadHistory } from "../../domain/checkinStats";
import { useToast } from "../../components/ToastProvider";
import { ReadyTemplatesPreview } from "../../components/trainer/ReadyTemplatesPreview";
import {
  ExercisePicker,
  PrescriptionPanel,
  StudentPicker,
  WizardFrame,
  WizardSheet,
} from "../../components/trainer/WorkoutWizard";
import {
  countLabel,
  dayLabel,
  initialStepFor,
  moveByOffset,
  newExerciseItem,
  nextDayCode,
  prescriptionLine,
  type WizardStep,
} from "../../domain/workoutWizard";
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
  Field,
  ICON_STROKE,
  IconButton,
  SelectInput,
  TextInput,
} from "../../components/ui";
import { todayIsoLocal } from "../../lib/dates";
import {
  READY_WORKOUT_TEMPLATES,
  resolveCatalogExercise,
  type ReadyWorkoutTemplate,
} from "../../data/workoutTemplatesCatalog";

type Sheet = null | { kind: 'modelos' } | { kind: 'ficha' } | { kind: 'divisao'; dayId: string };

/**
 * Montador de treino em formato de wizard guiado (rota /app/personal/treinos).
 * Passo 1 Aluno → Passo 2 Exercícios (escolher + ajustar na mesma tela) → Passo 3 Revisão.
 * Editar uma ficha existente abre o mesmo wizard já preenchido, na Revisão.
 */
export function WorkoutsBuilderPage() {
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const { confirm, dialog: confirmationDialog } = useConfirmDialog();
  const [searchParams, setSearchParams] = useSearchParams();
  const [students, setStudents] = useState<Student[]>([]);
  const [loadingStudents, setLoadingStudents] = useState(true);
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [reloadKey, setReloadKey] = useState(0);
  const [selectedStudentId, setSelectedStudentId] = useState<string>("");
  const [pendingStudentId, setPendingStudentId] = useState<string>("");
  const [step, setStep] = useState<WizardStep>(() => searchParams.get("aluno") ? 'exercicios' : 'aluno');
  const autoStep = useRef(true);
  const [loadingPlan, setLoadingPlan] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [savedSnapshot, setSavedSnapshot] = useState("");
  const [plan, setPlan] = useState<WorkoutPlan | null>(null);
  const [templates, setTemplates] = useState<WorkoutTemplate[]>([]);
  const [batchStudentIds, setBatchStudentIds] = useState<string[]>([]);
  const [applyingTemplateId, setApplyingTemplateId] = useState<string | null>(null);
  const [studentCheckins, setStudentCheckins] = useState<WorkoutCheckin[]>([]);
  const [activeDayId, setActiveDayId] = useState<string>("");
  const [draft, setDraft] = useState<WorkoutExerciseItem | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [sheet, setSheet] = useState<Sheet>(null);
  const [lastRemoved, setLastRemoved] = useState<{ item: WorkoutExerciseItem; dayId: string; index: number; name: string } | null>(null);
  useEffect(() => {
    if (!lastRemoved) return;
    const timer = window.setTimeout(() => setLastRemoved(null), 10000);
    return () => window.clearTimeout(timer);
  }, [lastRemoved]);
  const [previewExerciseId, setPreviewExerciseId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [otherPlans, setOtherPlans] = useState<{ student: Student; plan: WorkoutPlan }[]>([]);
  const [copyFromId, setCopyFromId] = useState("");
  const [savingTemplate, setSavingTemplate] = useState(false);

  const dirty = !!plan && !!savedSnapshot && JSON.stringify(plan) !== savedSnapshot;
  const confirmLeave = useUnsavedChanges(dirty || !!draft);
  const closePreview = useCallback(() => setPreviewExerciseId(null), []);
  const closeSheet = useCallback(() => setSheet(null), []);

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
        const fromUrl = searchParams.get("aluno");
        if (fromUrl && st.some((s) => s.id === fromUrl)) {
          autoStep.current = true;
          setSelectedStudentId(fromUrl);
          setPendingStudentId(fromUrl);
        } else {
          setStep('aluno');
        }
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
      let next: WorkoutPlan;
      if (current) {
        next = structuredClone(current);
        setSavedSnapshot(JSON.stringify(current));
      } else {
        next = {
          id: "",
          trainerId: user.id,
          studentId: selectedStudentId,
          title: "Ficha Inicial — Adaptação",
          objective: "Construir base técnica e consistência semanal",
          active: true,
          startsAt: todayIsoLocal(),
          days: [{ id: `day-${Date.now()}`, code: "A", name: "Treino A", weekdayHint: "", sortOrder: 0, exercises: [] }],
        };
        setSavedSnapshot(JSON.stringify(next));
      }
      setPlan(next);
      setActiveDayId(next.days[0]?.id ?? "");
      setDraft(null); setEditingId(null);
      if (autoStep.current) { setStep(initialStepFor(next)); autoStep.current = false; }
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
          const plans = await dataService.listWorkoutPlans(user, st.id).catch(() => []);
          const current = plans.find((p) => p.active) ?? plans[0];
          return current && current.days.some((d) => d.exercises.length > 0) ? { student: st, plan: current } : null;
        }),
    ).then((rows) => {
      if (!cancelled) setOtherPlans(rows.filter((r) => r !== null));
    });
    return () => { cancelled = true; };
  }, [user, students, selectedStudentId, reloadKey]);

  useEffect(() => {
    const id = searchParams.get("aluno");
    if (id && id !== selectedStudentId && students.some(student => student.id === id)) {
      setSavedSnapshot("");
      autoStep.current = true;
      setSelectedStudentId(id);
      setPendingStudentId(id);
    }
  }, [searchParams, students]);

  const exerciseMap = useMemo(() => new Map(exercises.map((e) => [e.id, e])), [exercises]);
  const activeDay = plan?.days.find((d) => d.id === activeDayId) ?? plan?.days[0] ?? null;
  const student = students.find((s) => s.id === selectedStudentId);
  const totalExercises = plan ? plan.days.reduce((n, d) => n + d.exercises.length, 0) : 0;
  const nameOf = (exerciseId: string) => exerciseMap.get(exerciseId)?.namePt ?? 'Exercício';

  const goToStep = (next: WizardStep) => {
    if (next === 'aluno') setPendingStudentId(selectedStudentId);
    if (next !== 'exercicios') { setDraft(null); setEditingId(null); }
    setStep(next);
  };

  const closeWizard = () => {
    const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0;
    if (idx > 0) navigate(-1);
    else navigate(student ? `/app/personal/alunos/${student.id}` : '/app/personal');
  };

  const continueWithStudent = () => {
    if (!pendingStudentId) return;
    if (pendingStudentId === selectedStudentId && plan) {
      goToStep(initialStepFor(plan));
      return;
    }
    if (!confirmLeave()) return;
    setSavedSnapshot("");
    setLastRemoved(null);
    autoStep.current = true;
    setSelectedStudentId(pendingStudentId);
    setSearchParams({ aluno: pendingStudentId }, { replace: true });
  };

  const updateDay = (dayId: string, patch: Partial<WorkoutDay> | ((day: WorkoutDay) => Partial<WorkoutDay>)) => {
    setSavedMsg(null);
    setPlan((current) => current ? {
      ...current,
      days: current.days.map((d) => (d.id === dayId ? { ...d, ...(typeof patch === 'function' ? patch(d) : patch) } : d)),
    } : current);
  };

  const addSplitDay = () => {
    if (!plan) return;
    const code = nextDayCode(plan.days);
    const newDay: WorkoutDay = { id: `day-${Date.now()}`, code, name: `Treino ${code}`, weekdayHint: "", sortOrder: plan.days.length, exercises: [] };
    setPlan({ ...plan, days: [...plan.days, newDay] });
    setActiveDayId(newDay.id);
    setSavedMsg(null);
    goToStep('exercicios');
  };

  const addAlternative = (day: WorkoutDay) => {
    if (!plan || day.alternativeForCode) return;
    const existing = plan.days.find((d) => d.alternativeForCode === day.code);
    setSheet(null);
    if (existing) { setActiveDayId(existing.id); goToStep('revisao'); return; }
    const stamp = Date.now();
    const alternative: WorkoutDay = {
      ...day, id: `alternative-${stamp}`, code: `${day.code}-alt`,
      name: `Alternativo · ${day.name}`, alternativeForCode: day.code,
      weekdayHint: '', sortOrder: plan.days.length,
      exercises: day.exercises.map((ex, i) => ({ ...ex, id: `alt-ex-${stamp}-${i}` })),
    };
    setPlan({ ...plan, days: [...plan.days, alternative] });
    setActiveDayId(alternative.id);
    setSavedMsg(null);
  };

  const removeDay = async (dayId: string) => {
    if (!plan || plan.days.length <= 1) return;
    const day = plan.days.find((d) => d.id === dayId);
    if (!day?.alternativeForCode && plan.days.filter((d) => !d.alternativeForCode).length <= 1) return;
    if (!await confirm(`Remover o ${day ? dayLabel(day) : 'treino'}${day?.alternativeForCode ? '' : ' e sua alternativa'} da ficha? Ao salvar, o histórico dessas divisões será apagado.`)) return;
    const remaining = plan.days.filter((d) => d.id !== dayId && d.alternativeForCode !== day?.code);
    setPlan({ ...plan, days: remaining });
    setActiveDayId(remaining[0]?.id ?? "");
    setSheet(null);
    setSavedMsg(null);
  };

  /** Pick in the catalog: opens the adjust panel with defaults (or swaps the exercise being edited). */
  const pickExercise = (exercise: Exercise) => {
    if (editingId && activeDay) {
      updateDay(activeDay.id, (day) => ({ exercises: day.exercises.map((it) => it.id === editingId ? { ...it, exerciseId: exercise.id } : it) }));
      return;
    }
    if (draft) { setDraft({ ...draft, exerciseId: exercise.id }); return; }
    setDraft(newExerciseItem(exercise.id, activeDay?.exercises.length ?? 0));
  };
  const [swapping, setSwapping] = useState(false);
  const [addedAnnouncement, setAddedAnnouncement] = useState('');

  const commitDraft = (): boolean => {
    if (!draft || !activeDay) return false;
    const item = draft;
    updateDay(activeDay.id, (day) => ({ exercises: [...day.exercises, { ...item, sortOrder: day.exercises.length }] }));
    setDraft(null);
    return true;
  };

  const addAndContinue = () => {
    if (!draft) return;
    const name = nameOf(draft.exerciseId);
    commitDraft();
    // Sem toast: dois avisos empilhados cobriam a lista no celular. O chip novo no resumo fixo e o
    // contador confirmam na tela; o anúncio abaixo é para leitor de tela.
    setAddedAnnouncement(`${name} adicionado. Escolha o próximo exercício ou conclua.`);
  };

  const finishExercises = () => {
    if (draft) commitDraft();
    setEditingId(null);
    setSwapping(false);
    setStep('revisao');
  };

  const editItem = (dayId: string, itemId: string) => {
    if (draft && !commitDraftConfirm()) return;
    setActiveDayId(dayId);
    setEditingId(itemId);
    setSwapping(false);
    setStep('exercicios');
  };
  // An unsaved pick is kept: switching to edit another item adds it first.
  const commitDraftConfirm = () => { commitDraft(); return true; };

  const updateEditing = (patch: Partial<WorkoutExerciseItem>) => {
    if (!activeDay || !editingId) return;
    updateDay(activeDay.id, (day) => ({ exercises: day.exercises.map((it) => it.id === editingId ? { ...it, ...patch } : it) }));
  };

  const removeExerciseItem = (dayId: string, itemId: string) => {
    const day = plan?.days.find((d) => d.id === dayId);
    if (!day) return;
    const index = day.exercises.findIndex((item) => item.id === itemId);
    if (index < 0) return;
    const item = day.exercises[index];
    updateDay(dayId, { exercises: day.exercises.filter((entry) => entry.id !== itemId) });
    if (editingId === itemId) setEditingId(null);
    setLastRemoved({ item, dayId, index, name: nameOf(item.exerciseId) });
  };

  const undoRemove = () => {
    if (!lastRemoved) return;
    const { item, dayId, index } = lastRemoved;
    setPlan(current => current ? { ...current, days: current.days.map(day => {
      if (day.id !== dayId || day.exercises.some(entry => entry.id === item.id)) return day;
      const list = [...day.exercises];
      list.splice(Math.min(index, list.length), 0, item);
      return { ...day, exercises: list };
    }) } : current);
    setActiveDayId(dayId);
    setLastRemoved(null);
  };

  const duplicateExerciseItem = (dayId: string, itemId: string) => {
    const day = plan?.days.find((d) => d.id === dayId);
    if (!day) return;
    const index = day.exercises.findIndex((item) => item.id === itemId);
    if (index < 0) return;
    const copy = { ...day.exercises[index], id: `wex-${crypto.randomUUID()}` };
    const list = [...day.exercises];
    list.splice(index + 1, 0, copy);
    updateDay(dayId, { exercises: list });
    setEditingId(copy.id);
    toast.info(`${nameOf(copy.exerciseId)} duplicado`, 'A cópia está aberta para ajuste.');
  };

  const handleSave = async () => {
    if (!user || !plan) return;
    if (!plan.days.some(day => day.exercises.length)) return;
    setSaving(true);
    setSavedMsg(null);
    try {
      const saved = await dataService.saveWorkoutPlan(user, plan);
      const activeIdx = plan.days.findIndex((d) => d.id === activeDayId);
      setPlan(saved);
      setSavedSnapshot(JSON.stringify(saved));
      setActiveDayId(saved.days[Math.max(activeIdx, 0)]?.id ?? "");
      const msg = "Ficha de treino salva. O aluno já pode acessar.";
      setSavedMsg(msg);
      // confirmação inline (role=status) na Revisão; sem toast duplicado por cima do conteúdo
    } catch (err) {
      toast.error("Erro ao salvar ficha", err instanceof Error ? err.message : "Tente novamente em instantes.");
    } finally {
      setSaving(false);
    }
  };

  const handleSaveAsTemplate = async () => {
    if (!user || !plan || savingTemplate) return;
    if (!plan.title.trim()) {
      toast.warning("Informe o título", "Dê um nome à ficha antes de salvá-la como modelo.");
      return;
    }
    if (plan.days.every((d) => d.exercises.length === 0)) {
      toast.warning("Ficha vazia", "Adicione exercícios antes de salvar como modelo.");
      return;
    }
    setSavingTemplate(true);
    try {
      const created = await dataService.saveWorkoutTemplate(user, {
        title: plan.title, objective: plan.objective, category: `${plan.days.length} divisões`, days: plan.days,
      });
      setTemplates((prev) => [created, ...prev]);
      toast.success("Modelo reutilizável salvo", `"${created.title}" agora pode ser aplicado em segundos para outros alunos.`);
    } catch (err) {
      toast.error("Erro ao salvar modelo", err instanceof Error ? err.message : "Tente novamente.");
    } finally {
      setSavingTemplate(false);
    }
  };

  const confirmReplace = async () =>
    totalExercises === 0 || await confirm("A ficha atual já tem exercícios. Substituir pelo novo conteúdo?");

  const afterApply = (days: WorkoutDay[]) => {
    setActiveDayId(days[0]?.id ?? "");
    setDraft(null); setEditingId(null);
    setSavedMsg(null);
    setSheet(null);
    setStep('revisao');
  };

  const handleApplyReadyTemplate = async (tpl: ReadyWorkoutTemplate) => {
    if (!plan || !await confirmReplace()) return;
    const stamp = Date.now();
    const skipped: string[] = [];
    const days: WorkoutDay[] = tpl.days.map((d, di) => ({
      id: `day-${stamp}-${di}`, code: d.code, name: d.name, weekdayHint: d.weekdayHint, sortOrder: di,
      exercises: d.exercises.flatMap((row, ei) => {
        const found = resolveCatalogExercise(row.catalogId, exercises);
        if (!found) { skipped.push(row.catalogId); return []; }
        return [{ id: `wex-${stamp}-${di}-${ei}`, exerciseId: found.id, sortOrder: ei, sets: row.sets, reps: row.reps, loadKg: 0, restSeconds: row.restSeconds, notes: row.notes ?? "" }];
      }),
    }));
    const usable = days.filter((d) => d.exercises.length > 0);
    if (usable.length === 0) {
      toast.warning("Modelo não aplicado", "Os exercícios deste modelo não estão na sua biblioteca. Importe o catálogo em Exercícios.");
      return;
    }
    setPlan({ ...plan, title: tpl.title, objective: tpl.objective, days: usable });
    afterApply(usable);
    toast.info("Modelo aplicado", skipped.length > 0
      ? `${skipped.length} exercício(s) não estavam na sua biblioteca e foram pulados. Revise e salve.`
      : 'Revise as cargas e salve a ficha.');
  };

  const handleCopyFromStudent = async () => {
    const source = otherPlans.find((o) => o.student.id === copyFromId);
    if (!plan || !source || !await confirmReplace()) return;
    const stamp = Date.now();
    const days: WorkoutDay[] = source.plan.days.map((d, di) => ({
      ...structuredClone(d), id: `day-${stamp}-${di}`, sortOrder: di,
      exercises: d.exercises.map((item, ei) => ({ ...structuredClone(item), id: `wex-${stamp}-${di}-${ei}`, sortOrder: ei })),
    }));
    setPlan({ ...plan, title: source.plan.title, objective: source.plan.objective, days });
    setCopyFromId("");
    afterApply(days);
    toast.info("Ficha copiada", `Ficha de ${source.student.fullName} carregada. Revise e salve.`);
  };

  const handleLoadTemplateIntoCurrent = async (tpl: WorkoutTemplate) => {
    if (!plan || !await confirmReplace()) return;
    const clonedDays = structuredClone(tpl.days);
    setPlan({ ...plan, title: tpl.title, objective: tpl.objective, days: clonedDays });
    afterApply(clonedDays);
    toast.info("Modelo carregado", 'Ajuste as cargas se precisar e salve a ficha.');
  };

  const handleBatchApplyTemplate = async (tpl: WorkoutTemplate) => {
    if (!user || batchStudentIds.length === 0) {
      toast.warning("Selecione os alunos", "Marque pelo menos um aluno para prescrever este modelo em lote.");
      return;
    }
    setApplyingTemplateId(tpl.id);
    const todayIso = todayIsoLocal();
    const failed: string[] = [];
    let ok = 0;
    for (const stId of batchStudentIds) {
      try {
        await dataService.saveWorkoutPlan(user, {
          id: "", trainerId: user.id, studentId: stId, title: tpl.title, objective: tpl.objective,
          active: true, startsAt: todayIso, days: structuredClone(tpl.days),
        });
        ok += 1;
      } catch (err) {
        const name = students.find((st) => st.id === stId)?.fullName ?? "Aluno";
        failed.push(`${name}: ${err instanceof Error ? err.message : "erro"}`);
      }
    }
    if (ok > 0) toast.success("Modelo prescrito em lote", `"${tpl.title}" agora é a ficha ativa de ${ok} aluno(s).`);
    if (failed.length > 0) toast.error(`Não aplicado para ${failed.length} aluno(s)`, failed.join(" · "));
    if (batchStudentIds.includes(selectedStudentId)) setReloadKey((k) => k + 1);
    setBatchStudentIds([]);
    setApplyingTemplateId(null);
  };

  const handleDeleteTemplate = async (tplId: string) => {
    if (!user) return;
    const tpl = templates.find((t) => t.id === tplId);
    if (!await confirm(`Excluir o modelo "${tpl?.title ?? ""}"? Esta ação não pode ser desfeita.`)) return;
    try {
      await dataService.deleteWorkoutTemplate(user, tplId);
      setTemplates((prev) => prev.filter((t) => t.id !== tplId));
      toast.info("Modelo removido");
    } catch (err) {
      toast.error("Erro ao remover modelo", err instanceof Error ? err.message : "Tente novamente.");
    }
  };

  const previewExercise = previewExerciseId ? exerciseMap.get(previewExerciseId) : null;
  const playerAndDialogs = (
    <>
      {confirmationDialog}
      <PresenceBoundary>{previewExercise && <ExercisePlayerSheet exercise={previewExercise} onClose={closePreview} />}</PresenceBoundary>
    </>
  );

  if (loadingStudents) return <PageSkeleton />;
  if (loadError) return <ErrorState title="Não foi possível carregar o montador." onRetry={() => window.location.reload()} />;

  if (students.length === 0) {
    return (
      <div className="foc-enter space-y-6 pb-24">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-ink sm:text-4xl">Montador de Treinos</h1>
          <p className="mt-1 max-w-xl text-sm text-ink-secondary">Cadastre um aluno para montar a primeira ficha, passo a passo.</p>
        </div>
        <ReadyTemplatesPreview />
      </div>
    );
  }

  const reachable = (target: WizardStep) =>
    target === 'aluno' || (!!plan && (target === 'exercicios' || totalExercises > 0 || !!draft));

  const planReady = !!plan && !loadingPlan && plan.studentId === selectedStudentId;
  // Vindo de um aluno (link ?aluno=) ou após "Continuar": espera a ficha e abre o passo certo, sem piscar o passo 1.
  if (autoStep.current && selectedStudentId && !planReady) return <PageSkeleton />;

  // ---------- Passo 1: Aluno ----------
  if (step === 'aluno') {
    return (
      <>
        {playerAndDialogs}
        <WizardFrame step="aluno" reachable={reachable} onStep={goToStep} onBack={closeWizard} onClose={closeWizard}
          title="Para qual aluno é o treino?" subtitle="Toque no nome e continue."
          footer={<Button variant="primary" size="lg" disabled={!pendingStudentId} onClick={continueWithStudent}>Continuar</Button>}>
          <StudentPicker students={students} selectedId={pendingStudentId} onSelect={setPendingStudentId} />
        </WizardFrame>
      </>
    );
  }

  if (!plan || !planReady) return <PageSkeleton />;
  const studentName = student?.fullName ?? 'Aluno';

  // ---------- Passo 2: Exercícios ----------
  if (step === 'exercicios' && activeDay) {
    const editingItem = editingId ? activeDay.exercises.find((it) => it.id === editingId) ?? null : null;
    const panelItem = editingItem ?? draft;
    const editingIndex = editingItem ? activeDay.exercises.indexOf(editingItem) : -1;
    const position = editingItem ? editingIndex + 1 : activeDay.exercises.length + 1;
    const counts = activeDay.exercises.reduce<Record<string, number>>((acc, it) => { acc[it.exerciseId] = (acc[it.exerciseId] ?? 0) + 1; return acc; }, {});
    const showPicker = !panelItem || swapping;
    const hist = panelItem ? getExerciseLoadHistory(studentCheckins, panelItem.exerciseId, 3) : null;
    const lastLoad = hist && hist.lastLoadKg !== null ? { kg: hist.lastLoadKg, date: hist.lastDate ?? '', best: hist.bestLoadKg } : null;
    const canFinish = totalExercises > 0 || !!draft;

    const pinned = (
      <div className="space-y-2 rounded-card border border-line bg-surface p-2.5 shadow-card" aria-label="Resumo do treino">
        <div className="flex items-center justify-between gap-2">
          <p className="min-w-0 truncate text-sm text-ink">
            <span className="font-semibold">{dayLabel(activeDay)}</span> · <span key={activeDay.exercises.length} className="foc-pop inline-block font-semibold tabular-nums" aria-live="polite">{countLabel(activeDay.exercises.length)}</span>
          </p>
          {totalExercises === 0 && !draft ? (
            <button type="button" onClick={() => setSheet({ kind: 'modelos' })} className="inline-flex min-h-9 shrink-0 items-center gap-1 rounded-control px-2 text-sm font-semibold text-brand-ink hover:bg-surface-subtle">
              <Sparkles className="h-4 w-4" strokeWidth={ICON_STROKE} aria-hidden="true" /> Usar modelo pronto
            </button>
          ) : plan.days.length > 1 ? (
            <div className="scrollbar-none flex shrink-0 gap-1 overflow-x-auto" role="group" aria-label="Divisão">
              {plan.days.map((d) => (
                <button key={d.id} type="button" aria-pressed={d.id === activeDay.id}
                  onClick={() => { if (draft) commitDraft(); setEditingId(null); setSwapping(false); setActiveDayId(d.id); }}
                  className={`min-h-9 rounded-full px-3 text-xs font-semibold ${d.id === activeDay.id ? 'bg-ink text-canvas' : 'border border-border bg-surface text-ink-secondary'}`}>
                  {d.alternativeForCode ? `Alt ${d.alternativeForCode}` : d.code}
                </button>
              ))}
            </div>
          ) : null}
        </div>
        {activeDay.exercises.length > 0 ? (
          <ol className="scrollbar-none -mx-0.5 flex gap-1.5 overflow-x-auto px-0.5 pb-0.5" aria-label="Exercícios já adicionados">
            {activeDay.exercises.map((it, i) => (
              <li key={it.id} className="shrink-0">
                <button type="button" aria-pressed={it.id === editingId} aria-label={`Editar ${nameOf(it.exerciseId)}`}
                  onClick={() => { if (draft) commitDraft(); setSwapping(false); setEditingId(it.id === editingId ? null : it.id); }}
                  className={`flex min-h-11 max-w-[11rem] items-center gap-1.5 rounded-control border px-2 text-left text-xs focus-visible:outline-2 focus-visible:outline-brand-ink ${it.id === editingId ? 'border-brand-ink bg-brand-soft text-ink' : 'border-line bg-surface-subtle text-ink'}`}>
                  <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-ink text-[0.65rem] font-bold text-canvas tabular-nums">{i + 1}</span>
                  <span className="min-w-0">
                    <span className="block truncate font-semibold">{nameOf(it.exerciseId)}</span>
                    <span className="block truncate text-ink-secondary tabular-nums">{prescriptionLine(it)}</span>
                  </span>
                </button>
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-xs text-ink-secondary">Os exercícios que você adicionar aparecem aqui. Toque em um para editar.</p>
        )}
        <p role="status" className="sr-only">{addedAnnouncement}</p>
        {lastRemoved && lastRemoved.dayId === activeDay.id && (
          <div role="status" className="flex items-center justify-between gap-2 rounded-control bg-surface-subtle px-2 py-1 text-xs">
            <span className="min-w-0 truncate"><strong>{lastRemoved.name}</strong> removido.</span>
            <button type="button" onClick={undoRemove} className="inline-flex min-h-9 items-center gap-1 font-semibold text-brand-ink">
              <Undo2 className="h-4 w-4" aria-hidden="true" /> Desfazer
            </button>
          </div>
        )}
      </div>
    );

    const title = editingItem ? `Editar exercício ${position}` : draft && !swapping ? `Ajuste o exercício ${position}` : `Escolha o exercício ${position}`;
    const onBack = () => {
      if (swapping) setSwapping(false);
      else if (draft) setDraft(null);
      else if (editingId) setEditingId(null);
      else goToStep('aluno');
    };
    const pair = "px-2 text-[0.9375rem] leading-tight";
    const footer = editingItem ? (
      <>
        <Button variant="secondary" size="lg" className={pair} onClick={finishExercises}>Concluir exercícios</Button>
        <Button variant="primary" size="lg" className={pair} onClick={() => { setEditingId(null); setSwapping(false); }}>Pronto, próximo</Button>
      </>
    ) : draft && !swapping ? (
      <>
        <Button variant="secondary" size="lg" className={pair} onClick={finishExercises}>Concluir exercícios</Button>
        <Button variant="primary" size="lg" className={pair} onClick={addAndContinue}>Adicionar e continuar</Button>
      </>
    ) : (
      <Button variant="primary" size="lg" disabled={!canFinish} onClick={finishExercises}>Concluir exercícios</Button>
    );

    return (
      <>
        {playerAndDialogs}
        <WizardFrame step="exercicios" reachable={reachable} onStep={goToStep} onBack={onBack} onClose={closeWizard}
          title={title} subtitle={`${studentName} · ${activeDay.name || dayLabel(activeDay)}`} pinned={pinned} footer={footer}>
          {showPicker ? (
            <>
              {swapping && <p className="mb-2 text-sm text-ink-secondary">Escolha o exercício que vai substituir o atual. Séries, carga e intervalo são mantidos.</p>}
              <ExercisePicker exercises={exercises} ownerId={user?.id ?? ''} counts={counts}
                onPick={(ex) => { pickExercise(ex); setSwapping(false); }} onPreview={(ex) => setPreviewExerciseId(ex.id)} />
            </>
          ) : panelItem ? (
            <PrescriptionPanel item={panelItem} exercise={exerciseMap.get(panelItem.exerciseId)} lastLoad={lastLoad}
              onChange={(patch) => editingItem ? updateEditing(patch) : setDraft((d) => d ? { ...d, ...patch } : d)}
              onPreview={() => setPreviewExerciseId(panelItem.exerciseId)}
              onSwap={() => setSwapping(true)}
              actions={editingItem ? (
                <>
                  <IconButton icon={CopyPlus} label={`Duplicar ${nameOf(editingItem.exerciseId)}`} onClick={() => duplicateExerciseItem(activeDay.id, editingItem.id)} />
                  <IconButton icon={Trash2} label={`Remover ${nameOf(editingItem.exerciseId)}`} onClick={() => removeExerciseItem(activeDay.id, editingItem.id)} className="text-danger hover:bg-danger-soft hover:text-danger" />
                </>
              ) : undefined} />
          ) : null}
        </WizardFrame>
        {sheet && renderSheet()}
      </>
    );
  }

  // ---------- Passo 3: Revisão ----------
  const canAddDay = plan.days.filter((d) => !d.alternativeForCode).length < 7;
  const reviewFooter = dirty || !plan.id ? (
    <Button variant="primary" size="lg" loading={saving} disabled={saving || totalExercises === 0} onClick={handleSave}>
      {saving ? 'Salvando…' : 'Salvar ficha do aluno'}
    </Button>
  ) : (
    <Button variant="primary" size="lg" onClick={closeWizard}>Concluir</Button>
  );
  const editingExisting = !!plan.id;

  return (
    <>
      {playerAndDialogs}
      <WizardFrame step="revisao" reachable={reachable} onStep={goToStep} onBack={() => goToStep('exercicios')} onClose={closeWizard}
        title={editingExisting ? 'Ficha do aluno' : 'Revise e salve'}
        subtitle={editingExisting ? `${studentName} · toque em um exercício para editar` : `${studentName} · confira antes de salvar`}
        pinned={savedMsg && !dirty ? (
          <p role="status" className="flex items-center gap-2 rounded-control border border-success-line bg-success-soft px-3 py-2 text-sm text-success">
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" /> {savedMsg}
          </p>
        ) : dirty && editingExisting ? (
          <p className="rounded-control border border-warning-line bg-warning-soft px-3 py-2 text-sm text-ink">Alterações ainda não salvas. O aluno só vê depois de salvar.</p>
        ) : undefined}
        footer={reviewFooter}>
        <div className="space-y-4">
          <button type="button" onClick={() => setSheet({ kind: 'ficha' })}
            className="flex w-full items-center justify-between gap-3 rounded-card border border-line bg-surface px-3 py-2 text-left shadow-card hover:border-border-strong focus-visible:outline-2 focus-visible:outline-brand-ink"
            aria-label="Editar nome e objetivo da ficha">
            <span className="min-w-0">
              <span className="block truncate font-semibold text-ink">{plan.title || 'Sem nome'}</span>
              <span className="block truncate text-xs text-ink-secondary">{plan.objective || 'Sem objetivo definido'}</span>
            </span>
            <span className="shrink-0 text-sm font-semibold text-brand-ink">Editar</span>
          </button>

          {plan.days.map((day) => (
            <section key={day.id} aria-label={`${dayLabel(day)} · ${countLabel(day.exercises.length)}`} className="rounded-card border border-line bg-surface shadow-card">
              <div className="flex items-center justify-between gap-2 border-b border-line px-3 py-1.5">
                <h2 className="min-w-0 truncate text-sm text-ink">
                  <span className="font-bold">{dayLabel(day)}</span>
                  <span className="text-ink-secondary"> · {countLabel(day.exercises.length)}{day.weekdayHint ? ` · ${day.weekdayHint}` : ''}</span>
                </h2>
                <IconButton icon={Settings2} label={`Opções do ${dayLabel(day)}`} onClick={() => setSheet({ kind: 'divisao', dayId: day.id })} />
              </div>
              <ol className="divide-y divide-line">
                {day.exercises.map((item, i) => (
                  <li key={item.id} className="flex items-center gap-1 pl-2 pr-1">
                    <button type="button" aria-label={`Editar ${nameOf(item.exerciseId)}`} onClick={() => editItem(day.id, item.id)}
                      className="flex min-h-14 min-w-0 flex-1 items-center gap-2.5 rounded-control px-1 py-1.5 text-left hover:bg-surface-subtle focus-visible:outline-2 focus-visible:outline-brand-ink">
                      <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-ink text-xs font-bold text-canvas tabular-nums">{i + 1}</span>
                      <span className="min-w-0">
                        <span className="block line-clamp-2 text-sm font-semibold leading-snug text-ink">{nameOf(item.exerciseId)}</span>
                        <span className="block truncate text-xs text-ink-secondary tabular-nums">{prescriptionLine(item)}{item.notes ? ' · obs.' : ''}</span>
                      </span>
                    </button>
                    <IconButton icon={ArrowUp} label={`Subir ${nameOf(item.exerciseId)}`} disabled={i === 0} onClick={() => updateDay(day.id, { exercises: moveByOffset(day.exercises, item.id, -1) })} />
                    <IconButton icon={ArrowDown} label={`Descer ${nameOf(item.exerciseId)}`} disabled={i === day.exercises.length - 1} onClick={() => updateDay(day.id, { exercises: moveByOffset(day.exercises, item.id, 1) })} />
                  </li>
                ))}
              </ol>
              <button type="button" onClick={() => { setActiveDayId(day.id); goToStep('exercicios'); }}
                className="flex min-h-11 w-full items-center gap-2 border-t border-line px-3 text-sm font-semibold text-brand-ink hover:bg-surface-subtle">
                <Plus className="h-4 w-4" strokeWidth={ICON_STROKE} aria-hidden="true" /> Adicionar exercício ao {dayLabel(day)}
              </button>
            </section>
          ))}

          {lastRemoved && (
            <div role="status" className="flex items-center justify-between gap-2 rounded-control bg-surface-subtle px-3 py-1.5 text-sm">
              <span className="min-w-0 truncate"><strong>{lastRemoved.name}</strong> removido.</span>
              <button type="button" onClick={undoRemove} className="inline-flex min-h-9 items-center gap-1 font-semibold text-brand-ink"><Undo2 className="h-4 w-4" aria-hidden="true" /> Desfazer</button>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2">
            {canAddDay && (
              <Button variant="secondary" onClick={addSplitDay}>
                <Plus className="h-4 w-4" strokeWidth={ICON_STROKE} aria-hidden="true" /> Novo treino ({nextDayCode(plan.days)})
              </Button>
            )}
            <Button variant="secondary" onClick={() => setSheet({ kind: 'modelos' })}>
              <Layers className="h-4 w-4" strokeWidth={ICON_STROKE} aria-hidden="true" /> Modelos
            </Button>
          </div>
        </div>
      </WizardFrame>
      {sheet && renderSheet()}
    </>
  );

  function renderSheet() {
    if (!plan || !sheet) return null;
    if (sheet.kind === 'ficha') {
      return (
        <WizardSheet title="Nome e objetivo da ficha" onClose={closeSheet}>
          <Field label="Nome da ficha" htmlFor="wb-title">
            <TextInput id="wb-title" value={plan.title} onChange={(e) => { setSavedMsg(null); setPlan({ ...plan, title: e.target.value }); }} />
          </Field>
          <Field label="Objetivo do ciclo" htmlFor="wb-obj">
            <TextInput id="wb-obj" value={plan.objective} onChange={(e) => { setSavedMsg(null); setPlan({ ...plan, objective: e.target.value }); }} />
          </Field>
          <Button variant="primary" className="w-full" onClick={closeSheet}>Pronto</Button>
        </WizardSheet>
      );
    }
    if (sheet.kind === 'divisao') {
      const day = plan.days.find((d) => d.id === sheet.dayId);
      if (!day) return null;
      const canRemove = !!day.alternativeForCode || plan.days.filter((d) => !d.alternativeForCode).length > 1;
      const hasAlt = plan.days.some((d) => d.alternativeForCode === day.code);
      return (
        <WizardSheet title={`Opções do ${dayLabel(day)}`} onClose={closeSheet}>
          <Field label="Nome do treino" htmlFor="day-name">
            <TextInput id="day-name" value={day.name} onChange={(e) => updateDay(day.id, { name: e.target.value })} />
          </Field>
          <Field label="Dias sugeridos" htmlFor="day-hint">
            <TextInput id="day-hint" value={day.weekdayHint} onChange={(e) => updateDay(day.id, { weekdayHint: e.target.value })} placeholder="Ex.: segunda e quinta" />
          </Field>
          {!day.alternativeForCode && (
            <div className="space-y-1">
              <Button variant="secondary" className="w-full" onClick={() => addAlternative(day)}>
                {hasAlt ? 'Ver treino alternativo' : 'Adicionar treino alternativo'}
              </Button>
              <p className="text-xs text-ink-secondary">Cópia deste treino para o aluno alternar com um toque (ex.: academia cheia).</p>
            </div>
          )}
          {canRemove && (
            <Button variant="ghost" className="w-full text-danger hover:text-danger" onClick={() => removeDay(day.id)}>
              <Trash2 className="h-4 w-4" aria-hidden="true" /> Remover {dayLabel(day)}
            </Button>
          )}
          <Button variant="primary" className="w-full" onClick={closeSheet}>Pronto</Button>
        </WizardSheet>
      );
    }
    return (
      <WizardSheet title="Modelos e atalhos" onClose={closeSheet}>
        <section className="space-y-2">
          <h3 className="text-sm font-semibold text-ink">Começar de um modelo pronto</h3>
          <p className="text-xs text-ink-secondary">Aplica todos os exercícios; você revisa e salva depois.</p>
          {READY_WORKOUT_TEMPLATES.map((tpl) => {
            const total = tpl.days.reduce((n, d) => n + d.exercises.length, 0);
            return (
              <div key={tpl.key} className="flex items-center justify-between gap-3 rounded-card border border-line bg-surface-subtle p-3">
                <div className="min-w-0">
                  <p className="font-semibold text-ink">{tpl.title}</p>
                  <p className="text-xs text-ink-secondary">{tpl.days.length} {tpl.days.length === 1 ? 'treino' : 'treinos'} · {countLabel(total)}</p>
                </div>
                <Button variant="secondary" size="sm" aria-label={`Aplicar modelo ${tpl.title}`} onClick={() => handleApplyReadyTemplate(tpl)}>Aplicar</Button>
              </div>
            );
          })}
        </section>

        {otherPlans.length > 0 && (
          <section className="space-y-2 border-t border-line pt-4">
            <Field label="Copiar ficha de outro aluno" htmlFor="wb-copy-from">
              <SelectInput id="wb-copy-from" value={copyFromId} onChange={(e) => setCopyFromId(e.target.value)}>
                <option value="">Escolha um aluno</option>
                {otherPlans.map((o) => <option key={o.student.id} value={o.student.id}>{o.student.fullName} — {o.plan.title}</option>)}
              </SelectInput>
            </Field>
            <Button variant="secondary" className="w-full" disabled={!copyFromId} onClick={handleCopyFromStudent}>
              <CopyPlus className="h-4 w-4" aria-hidden="true" /> Copiar ficha
            </Button>
          </section>
        )}

        <section className="space-y-2 border-t border-line pt-4">
          <h3 className="text-sm font-semibold text-ink">Meus modelos salvos ({templates.length})</h3>
          <Button variant="secondary" className="w-full" onClick={handleSaveAsTemplate} disabled={savingTemplate || totalExercises === 0}>
            <BookmarkPlus className="h-4 w-4" aria-hidden="true" /> {savingTemplate ? 'Salvando...' : 'Salvar esta ficha como modelo'}
          </Button>
          {templates.length === 0 ? (
            <p className="text-xs text-ink-secondary">Nenhum modelo salvo ainda.</p>
          ) : (
            <>
              <div className="space-y-1.5 rounded-control border border-line bg-surface-subtle p-2.5">
                <p className="text-xs font-semibold text-ink">Aplicar em lote — marque os alunos:</p>
                <div className="flex flex-wrap gap-1.5">
                  {students.filter((st) => st.status === "ativo").map((st) => {
                    const checked = batchStudentIds.includes(st.id);
                    return (
                      <label key={st.id} className={`inline-flex min-h-9 items-center gap-1.5 rounded-control border px-2.5 text-xs ${checked ? "border-brand-ink bg-brand-soft font-semibold text-brand-ink" : "border-border bg-surface text-ink-secondary"}`}>
                        <input type="checkbox" checked={checked} className="h-4 w-4 accent-brand-ink"
                          onChange={() => setBatchStudentIds((prev) => checked ? prev.filter((id) => id !== st.id) : [...prev, st.id])} />
                        {st.fullName}
                      </label>
                    );
                  })}
                </div>
              </div>
              {templates.map((tpl) => (
                <div key={tpl.id} className="space-y-2 rounded-card border border-line p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-ink">{tpl.title}</p>
                      <p className="text-xs text-ink-secondary">{tpl.days.length} {tpl.days.length === 1 ? 'treino' : 'treinos'} · {countLabel(tpl.days.reduce((n, d) => n + d.exercises.length, 0))}</p>
                    </div>
                    <IconButton icon={Trash2} label={`Excluir modelo ${tpl.title}`} onClick={() => handleDeleteTemplate(tpl.id)} className="text-danger hover:bg-danger-soft hover:text-danger" />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <Button variant="secondary" size="sm" onClick={() => handleLoadTemplateIntoCurrent(tpl)}>Usar nesta ficha</Button>
                    <Button variant="primary" size="sm" disabled={applyingTemplateId === tpl.id} onClick={() => handleBatchApplyTemplate(tpl)}>
                      {applyingTemplateId === tpl.id ? 'Aplicando...' : `Aplicar em lote (${batchStudentIds.length})`}
                    </Button>
                  </div>
                </div>
              ))}
            </>
          )}
        </section>
      </WizardSheet>
    );
  }
}
