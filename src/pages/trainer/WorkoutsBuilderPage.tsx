import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CheckCircle2, History, Plus, Save, Trash2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { getExerciseLoadHistory } from '../../domain/checkinStats';
import { useToast } from '../../components/ToastProvider';
import { EmptyStudentState } from '../../components/EmptyStudentState';
import { dataService } from '../../services/dataService';
import type {
  Exercise,
  Student,
  WorkoutCheckin,
  WorkoutDay,
  WorkoutExerciseItem,
  WorkoutPlan,
} from '../../types/domain';
import { ExerciseMediaPlayer } from '../../components/ExerciseMediaPlayer';
import { Button, Field, formatDatePtBr, StatusBadge, TextInput } from '../../components/ui';

export function WorkoutsBuilderPage() {
  const { user } = useAuth();
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const [students, setStudents] = useState<Student[]>([]);
  const [loadingStudents, setLoadingStudents] = useState(true);
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [selectedStudentId, setSelectedStudentId] = useState<string>(
    searchParams.get('aluno') || ''
  );
  const [plan, setPlan] = useState<WorkoutPlan | null>(null);
  const [studentCheckins, setStudentCheckins] = useState<WorkoutCheckin[]>([]);
  const [activeDayId, setActiveDayId] = useState<string>('');
  const [newExerciseId, setNewExerciseId] = useState<string>('');
  const [previewExerciseId, setPreviewExerciseId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    Promise.all([dataService.listStudents(user), dataService.listExercises(user)])
      .then(([st, ex]) => {
        setStudents(st);
        setExercises(ex);
        if (ex.length > 0) setNewExerciseId(ex[0].id);
        const initialStudent =
          searchParams.get('aluno') && st.some((s) => s.id === searchParams.get('aluno'))
            ? searchParams.get('aluno')!
            : st[0]?.id || '';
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
        setActiveDayId(current.days[0]?.id ?? '');
      } else {
        const freshDayId = `day-${Date.now()}`;
        const fresh: WorkoutPlan = {
          id: '',
          trainerId: user.id,
          studentId: selectedStudentId,
          title: 'Ficha Inicial — Adaptação',
          objective: 'Construir base técnica e consistência semanal',
          active: true,
          startsAt: new Date().toISOString().slice(0, 10),
          days: [
            {
              id: freshDayId,
              code: 'A',
              name: 'Treino A — Corpo Todo',
              weekdayHint: 'Segunda e Quinta',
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
  }, [user, selectedStudentId]);

  const exerciseMap = new Map(exercises.map((e) => [e.id, e]));
  const activeDay = plan?.days.find((d) => d.id === activeDayId) ?? plan?.days[0] ?? null;

  const handleSelectStudent = (id: string) => {
    setSelectedStudentId(id);
    setSearchParams({ aluno: id });
  };

  const addSplitDay = () => {
    if (!plan) return;
    const codes = ['A', 'B', 'C', 'D', 'E'];
    const nextCode = codes[plan.days.length] ?? String(plan.days.length + 1);
    const newDay: WorkoutDay = {
      id: `day-${Date.now()}`,
      code: nextCode,
      name: `Treino ${nextCode}`,
      weekdayHint: 'A definir',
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
      reps: '10-12',
      loadKg: 20,
      restSeconds: 60,
      notes: '',
    };
    updateDayField(activeDay.id, {
      exercises: [...activeDay.exercises, newItem],
    });
  };

  const updateExerciseItem = (
    itemId: string,
    patch: Partial<WorkoutExerciseItem>
  ) => {
    if (!plan || !activeDay) return;
    updateDayField(activeDay.id, {
      exercises: activeDay.exercises.map((item) =>
        item.id === itemId ? { ...item, ...patch } : item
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
        'Nenhum aluno selecionado',
        'Cadastre um aluno primeiro para montar e salvar a ficha de treino.'
      );
      return;
    }
    setSaving(true);
    setSavedMsg(null);
    try {
      const saved = await dataService.saveWorkoutPlan(user, plan);
      setPlan(saved);
      const msg = 'Ficha de treino salva e sincronizada para o acesso do aluno.';
      setSavedMsg(msg);
      toast.success('Ficha salva com sucesso', msg);
    } catch (err) {
      toast.error(
        'Erro ao salvar ficha',
        err instanceof Error ? err.message : 'Tente novamente em instantes.'
      );
    } finally {
      setSaving(false);
    }
  };

  const previewExercise = previewExerciseId ? exerciseMap.get(previewExerciseId) : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#16181C] sm:text-3xl">
            Montador de Treinos
          </h1>
          <p className="mt-1 text-sm text-[#4a5058]">
            Defina divisões, exercícios com animação, séries, repetições, carga, descanso e
            observações técnicas por aluno.
          </p>
        </div>

        <Button type="button" variant="primary" disabled={saving || !plan} onClick={handleSave}>
          <Save className="h-4 w-4" aria-hidden="true" />
          {saving ? 'Salvando ficha...' : 'Salvar ficha do aluno'}
        </Button>
      </div>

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
        <EmptyStudentState
          title="Nenhum aluno cadastrado para montar treino"
          description="Cadastre seu primeiro aluno na aba Alunos para criar divisões de treino (A/B/C), prescrever cargas e acompanhar os check-ins."
          actionLabel="Cadastrar primeiro aluno"
        />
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
                  onChange={(e) => setPlan({ ...plan, title: e.target.value })}
                />
              </Field>
              <Field label="Objetivo do ciclo" htmlFor="wb-obj">
                <TextInput
                  id="wb-obj"
                  value={plan.objective}
                  onChange={(e) => setPlan({ ...plan, objective: e.target.value })}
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
                    ? 'border-[#16181C] bg-[#16181C] text-white'
                    : 'border-[#dce1de] bg-[#f7f8f7] text-[#4a5058] hover:text-[#16181C]'
                }`}
              >
                Treino {day.code} ({day.exercises.length})
              </button>
            ))}
            <Button type="button" variant="secondary" onClick={addSplitDay} className="min-h-10 px-3 text-xs">
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Nova divisão
            </Button>
          </div>

          {activeDay && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field label={`Nome do Treino ${activeDay.code}`} htmlFor="day-name">
                  <TextInput
                    id="day-name"
                    value={activeDay.name}
                    onChange={(e) => updateDayField(activeDay.id, { name: e.target.value })}
                  />
                </Field>
                <Field label="Dias sugeridos" htmlFor="day-hint">
                  <TextInput
                    id="day-hint"
                    value={activeDay.weekdayHint}
                    onChange={(e) => updateDayField(activeDay.id, { weekdayHint: e.target.value })}
                    placeholder="Ex.: Segunda e Quinta"
                  />
                </Field>
              </div>

              {/* Adicionar exercício do catálogo */}
              <div className="flex flex-wrap items-end gap-3 rounded-lg bg-[#f7f8f7] p-4 border border-[#dce1de]">
                <div className="flex-1 min-w-[240px]">
                  <Field label="Adicionar exercício do catálogo pt-BR" htmlFor="add-ex-select">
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
                  Nenhum exercício neste treino ainda. Selecione um exercício acima e clique em
                  &quot;Inserir&quot;.
                </p>
              ) : (
                <div className="space-y-3">
                  {activeDay.exercises.map((item, index) => {
                    const ex = exerciseMap.get(item.exerciseId);
                    const loadHist = getExerciseLoadHistory(studentCheckins, item.exerciseId, 3);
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
                              {ex?.namePt ?? 'Exercício'}
                            </h3>
                            {ex && <StatusBadge tone="neutral">{ex.muscleGroup}</StatusBadge>}
                          </div>
                          <div className="flex items-center gap-2">
                            {ex && (
                              <button
                                type="button"
                                onClick={() =>
                                  setPreviewExerciseId(
                                    previewExerciseId === ex.id ? null : ex.id
                                  )
                                }
                                className="text-xs font-semibold text-[#0E7482] hover:underline"
                              >
                                {previewExerciseId === ex.id ? 'Ocultar animação' : 'Ver animação'}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => removeExerciseItem(item.id)}
                              aria-label={`Remover ${ex?.namePt ?? 'exercício'}`}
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
                              <History className="h-3.5 w-3.5 text-[#0E7482]" aria-hidden="true" />
                              Última carga executada:{' '}
                              <strong>{loadHist.lastLoadKg} kg</strong> (
                              {formatDatePtBr(loadHist.lastDate ?? '')})
                              {loadHist.bestLoadKg !== null &&
                              loadHist.bestLoadKg > loadHist.lastLoadKg
                                ? ` · Recorde: ${loadHist.bestLoadKg} kg`
                                : ''}
                            </span>
                            {loadHist.lastLoadKg !== item.loadKg && (
                              <button
                                type="button"
                                onClick={() =>
                                  updateExerciseItem(item.id, { loadKg: loadHist.lastLoadKg! })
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
                                updateExerciseItem(item.id, { sets: Number(e.target.value) })
                              }
                            />
                          </Field>
                          <Field label="Repetições" htmlFor={`reps-${item.id}`}>
                            <TextInput
                              id={`reps-${item.id}`}
                              value={item.reps}
                              onChange={(e) =>
                                updateExerciseItem(item.id, { reps: e.target.value })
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
                                updateExerciseItem(item.id, { loadKg: Number(e.target.value) })
                              }
                            />
                          </Field>
                          <Field label="Descanso (seg)" htmlFor={`rest-${item.id}`}>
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

                        <Field label="Observações técnicas para o aluno" htmlFor={`notes-${item.id}`}>
                          <TextInput
                            id={`notes-${item.id}`}
                            value={item.notes ?? ''}
                            onChange={(e) =>
                              updateExerciseItem(item.id, { notes: e.target.value })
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
