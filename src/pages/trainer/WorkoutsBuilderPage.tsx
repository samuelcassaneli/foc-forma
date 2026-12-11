import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  BookmarkPlus,
  CheckCircle2,
  Dumbbell,
  CopyPlus,
  History,
  Layers,
  Plus,
  Save,
  Sparkles,
  Trash2,
} from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { getExerciseLoadHistory } from "../../domain/checkinStats";
import { useToast } from "../../components/ToastProvider";
import { ReadyTemplatesPreview } from "../../components/trainer/ReadyTemplatesPreview";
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
import { ExerciseMediaPlayer } from "../../components/ExerciseMediaPlayer";
import {
  Button,
  Card,
  Field,
  formatDatePtBr,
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
  const [searchParams, setSearchParams] = useSearchParams();
  const [students, setStudents] = useState<Student[]>([]);
  const [loadingStudents, setLoadingStudents] = useState(true);
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [reloadKey, setReloadKey] = useState(0);
  const [selectedStudentId, setSelectedStudentId] = useState<string>(
    searchParams.get("aluno") || "",
  );
  const [plan, setPlan] = useState<WorkoutPlan | null>(null);
  const [templates, setTemplates] = useState<WorkoutTemplate[]>([]);
  const [showTemplates, setShowTemplates] = useState(false);
  const [batchStudentIds, setBatchStudentIds] = useState<string[]>([]);
  const [applyingTemplateId, setApplyingTemplateId] = useState<string | null>(
    null,
  );
  const [studentCheckins, setStudentCheckins] = useState<WorkoutCheckin[]>([]);
  const [activeDayId, setActiveDayId] = useState<string>("");
  const [newExerciseId, setNewExerciseId] = useState<string>("");
  const [previewExerciseId, setPreviewExerciseId] = useState<string | null>(
    null,
  );
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [otherPlans, setOtherPlans] = useState<
    { student: Student; plan: WorkoutPlan }[]
  >([]);
  const [copyFromId, setCopyFromId] = useState("");

  useEffect(() => {
    if (!user) return;
    Promise.all([
      dataService.listStudents(user),
      dataService.listExercises(user),
      dataService.listWorkoutTemplates(user).catch(() => []),
    ])
      .then(([st, ex, tpl]) => {
        setStudents(st);
        setExercises(ex);
        setTemplates(tpl);
        if (ex.length > 0) setNewExerciseId(ex[0].id);
        const initialStudent =
          searchParams.get("aluno") &&
          st.some((s) => s.id === searchParams.get("aluno"))
            ? searchParams.get("aluno")!
            : st[0]?.id || "";
        setSelectedStudentId(initialStudent);
      })
      .finally(() => setLoadingStudents(false));
  }, [user]);

  useEffect(() => {
    if (!user || !selectedStudentId) return;
    Promise.all([
      dataService.listWorkoutPlans(user, selectedStudentId),
      dataService.listCheckins(user, selectedStudentId),
    ]).then(([plans, chks]) => {
      setStudentCheckins(chks);
      const current = plans.find((p) => p.active) ?? plans[0];
      if (current) {
        setPlan(structuredClone(current));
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
        setActiveDayId(freshDayId);
      }
      setSavedMsg(null);
    });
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

  const exerciseMap = new Map(exercises.map((e) => [e.id, e]));
  const activeDay =
    plan?.days.find((d) => d.id === activeDayId) ?? plan?.days[0] ?? null;

  const handleSelectStudent = (id: string) => {
    setSelectedStudentId(id);
    setSearchParams({ aluno: id });
  };

  const addSplitDay = () => {
    if (!plan) return;
    const codes = ["A", "B", "C", "D", "E"];
    const nextCode = codes[plan.days.length] ?? String(plan.days.length + 1);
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

  const updateDayField = (dayId: string, patch: Partial<WorkoutDay>) => {
    if (!plan) return;
    setPlan({
      ...plan,
      days: plan.days.map((d) => (d.id === dayId ? { ...d, ...patch } : d)),
    });
  };

  const addExerciseToDay = () => {
    if (!plan || !activeDay || !newExerciseId) return;
    const newItem: WorkoutExerciseItem = {
      id: `wex-${Date.now()}`,
      exerciseId: newExerciseId,
      sortOrder: activeDay.exercises.length,
      sets: 3,
      reps: "10-12",
      loadKg: 0,
      restSeconds: 60,
      notes: "",
    };
    updateDayField(activeDay.id, {
      exercises: [...activeDay.exercises, newItem],
    });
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
    updateDayField(activeDay.id, {
      exercises: activeDay.exercises.filter((item) => item.id !== itemId),
    });
  };

  const handleSave = async () => {
    if (!user || !plan) {
      toast.warning(
        "Nenhum aluno selecionado",
        "Cadastre um aluno primeiro para montar e salvar a ficha de treino.",
      );
      return;
    }
    setSaving(true);
    setSavedMsg(null);
    try {
      const saved = await dataService.saveWorkoutPlan(user, plan);
      // Divisões novas ganham id do banco: mantém aberta a mesma divisão (pela posição)
      const activeIdx = plan.days.findIndex((d) => d.id === activeDayId);
      setPlan(saved);
      setActiveDayId(saved.days[Math.max(activeIdx, 0)]?.id ?? "");
      const msg =
        "Ficha de treino salva e sincronizada para o acesso do aluno.";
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
  const removeDay = (dayId: string) => {
    if (!plan || plan.days.length <= 1) return;
    const day = plan.days.find((d) => d.id === dayId);
    if (
      !window.confirm(
        `Remover o Treino ${day?.code ?? ""} da ficha? Ao salvar, o histórico de check-ins dessa divisão será apagado.`,
      )
    ) {
      return;
    }
    const remaining = plan.days.filter((d) => d.id !== dayId);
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

  const confirmReplace = () =>
    !currentHasExercises ||
    window.confirm(
      "A ficha atual já tem exercícios. Substituir pelo novo conteúdo?",
    );

  const handleApplyReadyTemplate = (tpl: ReadyWorkoutTemplate) => {
    if (!plan || !confirmReplace()) return;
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

  const handleCopyFromStudent = () => {
    const source = otherPlans.find((o) => o.student.id === copyFromId);
    if (!plan || !source || !confirmReplace()) return;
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
      !window.confirm(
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

  return (
    <div className="foc-enter space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-[#16181C] sm:text-4xl">
            Montador de Treinos
          </h1>
          <p className="mt-1 text-sm text-[#646c75]">
            Monte fichas por aluno, consulte a última carga executada e
            reutilize modelos prontos em minutos.
          </p>
        </div>

        {students.length > 0 && (
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="primary"
            disabled={saving || !plan}
            onClick={handleSave}
          >
            <Save className="h-4 w-4" aria-hidden="true" />
            {saving ? "Salvando ficha..." : "Salvar ficha do aluno"}
          </Button>
        </div>
        )}
      </div>

      {plan && (
        <section className="rounded-xl border border-[#dce1de] bg-white p-5 space-y-4">
          <div>
            <h2 className="flex items-center gap-2 font-display text-lg font-bold text-[#16181C]">
              <Sparkles className="h-4 w-4 text-[#0E7482]" aria-hidden="true" />
              Começar de um modelo pronto
            </h2>
            <p className="text-xs text-[#4a5058]">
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
                className="flex flex-col justify-between gap-3 bg-[#f7f8f7] p-4"
              >
                <div>
                  <span className="mb-2 inline-flex h-9 w-9 items-center justify-center rounded-lg bg-[#e6f7f9] text-[#0E7482]">
                    <Dumbbell className="h-4 w-4" strokeWidth={1.9} aria-hidden="true" />
                  </span>
                  <h3 className="font-display text-sm font-bold text-[#16181C]">
                    {tpl.title}
                  </h3>
                  <p className="mt-1 text-xs text-[#4a5058]">{tpl.summary}</p>
                </div>
                <Button
                  type="button"
                  variant="dark"
                  onClick={() => handleApplyReadyTemplate(tpl)}
                  aria-label={`Aplicar modelo ${tpl.title}`}
                  className="min-h-11 px-3 text-xs"
                >
                  Aplicar modelo
                </Button>
              </Card>
            ))}
          </div>
          {otherPlans.length > 0 && (
            <div className="flex flex-wrap items-end gap-3 border-t border-[#eef1f0] pt-4">
              <div className="min-w-[220px] flex-1">
                <Field
                  label="Copiar ficha de outro aluno"
                  htmlFor="wb-copy-from"
                >
                  <select
                    id="wb-copy-from"
                    value={copyFromId}
                    onChange={(e) => setCopyFromId(e.target.value)}
                    className="min-h-11 w-full rounded-lg border border-[#c3cbc6] bg-white px-3 py-2 text-sm text-[#16181C]"
                  >
                    <option value="">Escolha um aluno</option>
                    {otherPlans.map((o) => (
                      <option key={o.student.id} value={o.student.id}>
                        {o.student.fullName} — {o.plan.title}
                      </option>
                    ))}
                  </select>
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
          <details className="rounded-lg border border-[#eef1f0] bg-[#f7f8f7] px-4 py-3">
            <summary className="cursor-pointer text-sm font-semibold text-[#16181C]">
              Mais opções
            </summary>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setShowTemplates((prev) => !prev)}
              >
                <Layers className="h-4 w-4" aria-hidden="true" />
                Modelos ({templates.length})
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
            <p className="mt-2 text-xs text-[#4a5058]">
              Salve esta ficha como modelo seu ou aplique modelos salvos em
              vários alunos de uma vez.
            </p>
          </details>
        </section>
      )}

      {/* Painel de Modelos de Treino Reutilizáveis */}
      {showTemplates && (
        <section className="rounded-xl border border-[#b7e6ec] bg-white p-5 space-y-4">
          <div>
            <h2 className="font-display text-lg font-bold text-[#16181C]">
              Modelos de Treino Reutilizáveis
            </h2>
            <p className="text-xs text-[#4a5058]">
              Carregue um modelo no aluno atual ou marque vários alunos abaixo
              para prescrever em lote.
            </p>
          </div>

          {templates.length === 0 ? (
            <p className="rounded-lg border border-dashed border-[#c3cbc6] p-5 text-center text-xs text-[#4a5058]">
              Nenhum modelo salvo ainda. Monte uma ficha abaixo e clique em
              &quot;Salvar como modelo&quot; para reutilizá-la com outros
              alunos.
            </p>
          ) : (
            <>
              {students.length > 0 && (
                <div className="rounded-lg bg-[#f7f8f7] p-3 border border-[#eef1f0] space-y-2">
                  <p className="text-xs font-semibold text-[#16181C]">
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
                            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs ${
                              checked
                                ? "border-[#0E7482] bg-[#e6f7f9] font-semibold text-[#0E7482]"
                                : "border-[#dce1de] bg-white text-[#4a5058]"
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
                              className="h-3.5 w-3.5 accent-[#0E7482]"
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
                    className="rounded-lg border border-[#dce1de] bg-[#f7f8f7] p-4 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="font-display text-sm font-bold text-[#16181C]">
                          {tpl.title}
                        </h3>
                        <p className="text-xs text-[#4a5058]">
                          {tpl.objective || "Sem objetivo"} · {tpl.days.length}{" "}
                          divisão(ões)
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteTemplate(tpl.id)}
                        aria-label={`Excluir modelo ${tpl.title}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[#B92B27] hover:bg-[#fdecec]"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {plan && (
                        <Button
                          type="button"
                          variant="secondary"
                          onClick={() => handleLoadTemplateIntoCurrent(tpl)}
                          className="min-h-9 px-3 text-xs"
                        >
                          Carregar na ficha atual
                        </Button>
                      )}
                      {students.length > 0 && (
                        <Button
                          type="button"
                          variant="dark"
                          disabled={applyingTemplateId === tpl.id}
                          onClick={() => handleBatchApplyTemplate(tpl)}
                          className="min-h-9 px-3 text-xs"
                        >
                          <CopyPlus
                            className="h-3.5 w-3.5"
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
        </section>
      )}

      {savedMsg && (
        <div
          role="status"
          className="inline-flex w-full items-center gap-2 rounded-lg border border-[#bde4d0] bg-[#e7f5ee] px-4 py-3 text-sm text-[#157F4C]"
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
        <section className="rounded-xl border border-[#dce1de] bg-white p-5 space-y-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <Field label="Aluno" htmlFor="wb-student">
              <select
                id="wb-student"
                value={selectedStudentId}
                onChange={(e) => handleSelectStudent(e.target.value)}
                className="min-h-11 w-full rounded-lg border border-[#c3cbc6] bg-white px-3 py-2 text-sm text-[#16181C]"
              >
                {students.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.fullName} ({st.status})
                  </option>
                ))}
              </select>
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
        </section>
      )}

      {plan && (
        <section className="rounded-xl border border-[#dce1de] bg-white p-5 space-y-5">
          {/* Abas das Divisões A/B/C */}
          <div className="flex flex-wrap items-center gap-2 border-b border-[#eef1f0] pb-4">
            {plan.days.map((day) => (
              <button
                key={day.id}
                type="button"
                onClick={() => setActiveDayId(day.id)}
                className={`min-h-10 rounded-lg border px-3.5 text-sm font-semibold transition-colors ${
                  activeDay?.id === day.id
                    ? "border-[#16181C] bg-[#16181C] text-white"
                    : "border-[#dce1de] bg-[#f7f8f7] text-[#4a5058] hover:text-[#16181C]"
                }`}
              >
                Treino {day.code} ({day.exercises.length})
              </button>
            ))}
            <Button
              type="button"
              variant="secondary"
              onClick={addSplitDay}
              className="min-h-10 px-3 text-xs"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Nova divisão
            </Button>
            {activeDay && plan.days.length > 1 && (
              <Button
                type="button"
                variant="ghost"
                onClick={() => removeDay(activeDay.id)}
                className="min-h-10 px-3 text-xs text-[#B92B27]"
              >
                Remover Treino {activeDay.code}
              </Button>
            )}
          </div>

          {activeDay && (
            <div className="space-y-5">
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

              {/* Adicionar exercício do catálogo */}
              <div className="flex flex-wrap items-end gap-3 rounded-lg bg-[#f7f8f7] p-4 border border-[#dce1de]">
                <div className="flex-1 min-w-[240px]">
                  <Field
                    label="Adicionar exercício do catálogo pt-BR"
                    htmlFor="add-ex-select"
                  >
                    <select
                      id="add-ex-select"
                      value={newExerciseId}
                      onChange={(e) => setNewExerciseId(e.target.value)}
                      className="min-h-11 w-full rounded-lg border border-[#c3cbc6] bg-white px-3 py-2 text-sm text-[#16181C]"
                    >
                      {exercises.map((ex) => (
                        <option key={ex.id} value={ex.id}>
                          {ex.namePt} — {ex.muscleGroup} ({ex.equipment})
                        </option>
                      ))}
                    </select>
                  </Field>
                </div>
                <Button type="button" variant="dark" onClick={addExerciseToDay}>
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Inserir no Treino {activeDay.code}
                </Button>
              </div>

              {/* Preview rápido de animação quando solicitado */}
              {previewExercise && (
                <div className="rounded-lg border border-[#b7e6ec] bg-[#f2fafb] p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-semibold text-[#16181C]">
                      Prévia da animação: {previewExercise.namePt}
                    </p>
                    <button
                      type="button"
                      onClick={() => setPreviewExerciseId(null)}
                      className="text-xs font-medium text-[#0E7482] hover:underline"
                    >
                      Fechar prévia
                    </button>
                  </div>
                  <div className="max-w-sm">
                    <ExerciseMediaPlayer exercise={previewExercise} />
                  </div>
                </div>
              )}

              {/* Lista de exercícios da divisão */}
              {activeDay.exercises.length === 0 ? (
                <p className="rounded-lg border border-dashed border-[#c3cbc6] p-6 text-center text-sm text-[#4a5058]">
                  Nenhum exercício neste treino ainda. Selecione um exercício
                  acima e clique em &quot;Inserir&quot;.
                </p>
              ) : (
                <div className="space-y-3">
                  {activeDay.exercises.map((item, index) => {
                    const ex = exerciseMap.get(item.exerciseId);
                    const loadHist = getExerciseLoadHistory(
                      studentCheckins,
                      item.exerciseId,
                      3,
                    );
                    return (
                      <div
                        key={item.id}
                        className="rounded-lg border border-[#dce1de] bg-white p-4 space-y-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="inline-flex h-6 w-6 items-center justify-center rounded bg-[#16181C] text-xs font-bold text-white tabular-nums">
                              {index + 1}
                            </span>
                            <h3 className="font-display text-base font-bold text-[#16181C]">
                              {ex?.namePt ?? "Exercício"}
                            </h3>
                            {ex && (
                              <StatusBadge tone="neutral">
                                {ex.muscleGroup}
                              </StatusBadge>
                            )}
                          </div>
                          <div className="flex items-center gap-2">
                            {ex && (
                              <button
                                type="button"
                                onClick={() =>
                                  setPreviewExerciseId(
                                    previewExerciseId === ex.id ? null : ex.id,
                                  )
                                }
                                className="text-xs font-semibold text-[#0E7482] hover:underline"
                              >
                                {previewExerciseId === ex.id
                                  ? "Ocultar animação"
                                  : "Ver animação"}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => removeExerciseItem(item.id)}
                              aria-label={`Remover ${ex?.namePt ?? "exercício"}`}
                              className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[#B92B27] hover:bg-[#fdecec]"
                            >
                              <Trash2 className="h-4 w-4" aria-hidden="true" />
                            </button>
                          </div>
                        </div>

                        {/* Histórico real de carga executada pelo aluno para ajuste do próximo treino */}
                        {loadHist.lastLoadKg !== null && (
                          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#b7e6ec] bg-[#f2fafb] px-3 py-2 text-xs tabular-nums">
                            <span className="inline-flex items-center gap-1.5 text-[#16181C]">
                              <History
                                className="h-3.5 w-3.5 text-[#0E7482]"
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
                                className="font-semibold text-[#0E7482] hover:underline"
                              >
                                Aplicar {loadHist.lastLoadKg} kg na ficha
                              </button>
                            )}
                          </div>
                        )}

                        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                          <Field label="Séries" htmlFor={`sets-${item.id}`}>
                            <TextInput
                              id={`sets-${item.id}`}
                              type="number"
                              min={1}
                              max={12}
                              value={item.sets}
                              onChange={(e) =>
                                updateExerciseItem(item.id, {
                                  sets: Number(e.target.value),
                                })
                              }
                            />
                          </Field>
                          <Field label="Repetições" htmlFor={`reps-${item.id}`}>
                            <TextInput
                              id={`reps-${item.id}`}
                              value={item.reps}
                              onChange={(e) =>
                                updateExerciseItem(item.id, {
                                  reps: e.target.value,
                                })
                              }
                            />
                          </Field>
                          <Field label="Carga (kg)" htmlFor={`load-${item.id}`}>
                            <TextInput
                              id={`load-${item.id}`}
                              type="number"
                              min={0}
                              step={0.5}
                              value={item.loadKg}
                              onChange={(e) =>
                                updateExerciseItem(item.id, {
                                  loadKg: Number(e.target.value),
                                })
                              }
                            />
                          </Field>
                          <Field
                            label="Descanso (seg)"
                            htmlFor={`rest-${item.id}`}
                          >
                            <TextInput
                              id={`rest-${item.id}`}
                              type="number"
                              min={15}
                              max={300}
                              step={5}
                              value={item.restSeconds}
                              onChange={(e) =>
                                updateExerciseItem(item.id, {
                                  restSeconds: Number(e.target.value),
                                })
                              }
                            />
                          </Field>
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
            </div>
          )}
        </section>
      )}
    </div>
  );
}
