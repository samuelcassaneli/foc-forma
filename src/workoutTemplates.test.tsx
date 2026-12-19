import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { AuthProvider } from "./context/AuthContext";
import { ToastProvider } from "./components/ToastProvider";
import { AppRoutes } from "./App";
import { dataService } from "./services/dataService";
import { BASE_EXERCISES_CATALOG } from "./data/exercisesCatalog";
import { READY_WORKOUT_TEMPLATES } from "./data/workoutTemplatesCatalog";
import type { Student, UserProfile, WorkoutPlan } from "./types/domain";

const TRAINER: UserProfile = {
  id: "tr-1",
  role: "personal",
  fullName: "Personal Teste",
  email: "personal.teste@example.invalid",
  trainerOnboardingCompleted: true,
  cpfRegistered: true,
};

const base: Omit<Student, "id" | "userId" | "fullName" | "email"> = {
  trainerId: "tr-1",
  phone: "",
  birthDate: "1993-05-01",
  sex: "M",
  status: "ativo",
  planName: "x",
  frequencyPerWeek: 3,
  goal: "x",
  nextAssessmentDue: "2027-01-01",
  inviteStatus: "ativo",
  lgpdHealthConsent: true,
  lgpdPhotoConsent: false,
  onboardingCompleted: true,
  createdAt: "2026-12-01",
};
const A1: Student = { ...base, id: "st-1", userId: "al-1", fullName: "Ana Souza", email: "a@x.com" };
const A2: Student = { ...base, id: "st-2", userId: "al-2", fullName: "Bruno Aluno", email: "b@x.com" };

// Biblioteca do personal: ids de banco diferentes dos ids do catálogo
const LIBRARY = BASE_EXERCISES_CATALOG.map((e) => ({ ...e, id: `db-${e.id}`, trainerId: "tr-1" }));

const BRUNO_PLAN: WorkoutPlan = {
  id: "plan-2",
  trainerId: "tr-1",
  studentId: "st-2",
  title: "Ficha do Bruno",
  objective: "Força",
  active: true,
  startsAt: "2026-12-01",
  days: [
    {
      id: "d-b",
      code: "A",
      name: "Treino A Bruno",
      weekdayHint: "Segunda",
      sortOrder: 0,
      exercises: [
        { id: "w-b", exerciseId: "db-ex-supino-reto-barra", sortOrder: 0, sets: 4, reps: "6-8", loadKg: 60, restSeconds: 90, notes: "" },
      ],
    },
  ],
};

function renderAt(path = "/app/personal/treinos?aluno=st-1") {
  cleanup();
  vi.spyOn(dataService, "getSessionUser").mockResolvedValue(TRAINER);
  return render(
    <ToastProvider>
      <AuthProvider>
        <MemoryRouter initialEntries={[path]}>
          <AppRoutes />
        </MemoryRouter>
      </AuthProvider>
    </ToastProvider>,
  );
}
const renderPage = () => renderAt();

const CRUCIFIXO = "Crucifixo no Cabo (Crossover)";
const mockSave = () =>
  vi.spyOn(dataService, "saveWorkoutPlan").mockImplementation(async (_a, plan) => ({ ...plan, id: plan.id || "novo" }));

/** Passo 2: escolhe um exercício pelo nome (busca + toque na linha). */
async function pick(name: string, query = name) {
  fireEvent.change(await screen.findByLabelText("Buscar exercício"), { target: { value: query } });
  fireEvent.click(await screen.findByRole("button", { name: `Escolher ${name}` }));
}

beforeEach(() => {
  vi.restoreAllMocks();
  window.localStorage.clear();
  vi.spyOn(dataService, "isSupabaseReady").mockReturnValue(true);
  vi.spyOn(dataService, "getMySubscriptionStatus").mockResolvedValue({
    isExempt: false,
    hasAccess: true,
    status: "ativo",
    planCode: "personal_ilimitado",
    monthlyAmountCents: 3990,
  });
  vi.spyOn(dataService, "listStudents").mockResolvedValue([A1, A2]);
  vi.spyOn(dataService, "listExercises").mockResolvedValue(LIBRARY);
  vi.spyOn(dataService, "listWorkoutTemplates").mockResolvedValue([]);
  vi.spyOn(dataService, "listCheckins").mockResolvedValue([]);
  vi.spyOn(dataService, "listWorkoutPlans").mockImplementation(async (_a, studentId) => (studentId === "st-2" ? [BRUNO_PLAN] : []));
  vi.spyOn(dataService, "getFailedCheckins").mockReturnValue([]);
  vi.spyOn(dataService, "subscribeCheckinsRealtime").mockReturnValue(() => {});
  vi.spyOn(dataService, "listTrainingRequests").mockResolvedValue([]);
  vi.spyOn(dataService, "listPayments").mockResolvedValue([]);
});

describe("Modelos prontos: catálogo", () => {
  it("todo exercício dos modelos existe no catálogo base e passa na validação", () => {
    const ids = new Set(BASE_EXERCISES_CATALOG.map((e) => e.id));
    for (const tpl of READY_WORKOUT_TEMPLATES) {
      expect(tpl.days.length).toBeGreaterThan(0);
      for (const day of tpl.days) {
        expect(day.exercises.length).toBeGreaterThan(0);
        for (const row of day.exercises) {
          expect(ids.has(row.catalogId)).toBe(true);
          expect(row.sets).toBeGreaterThanOrEqual(1);
          expect(row.restSeconds).toBeGreaterThanOrEqual(15);
        }
      }
    }
  });
});

describe("Wizard guiado de treino", () => {
  it("sem aluno na URL começa no passo Aluno; Continuar só depois de escolher", async () => {
    renderAt("/app/personal/treinos");
    expect(await screen.findByRole("heading", { name: "Para qual aluno é o treino?" })).toBeInTheDocument();
    expect(screen.getByText("Passo 1 de 3")).toBeInTheDocument();
    const go = screen.getByRole("button", { name: "Continuar" });
    expect(go).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: /Ana Souza/ }));
    expect(go).toBeEnabled();
    fireEvent.click(go);
    expect(await screen.findByText("Passo 2 de 3")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Escolha o exercício 1" })).toBeInTheDocument();
  });

  it("vindo de um aluno pula o passo Aluno; sem exercícios, Concluir fica desabilitado", async () => {
    renderPage();
    expect(await screen.findByText("Passo 2 de 3")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Para qual aluno é o treino?" })).toBeNull();
    expect(screen.getByRole("button", { name: "Concluir exercícios" })).toBeDisabled();
    expect(screen.getByLabelText("Resumo do treino")).toHaveTextContent("0 exercícios");
  });

  it("escolher e ajustar na mesma tela: padrão 3 x 10-12 / 60 s / 0 kg, Adicionar e continuar, resumo atualiza", async () => {
    const save = mockSave();
    renderPage();
    await pick(CRUCIFIXO, "crucifixo");
    expect(screen.getByRole("heading", { name: "Ajuste o exercício 1" })).toBeInTheDocument();
    expect(screen.getByLabelText("Séries")).toHaveValue("3");
    expect(screen.getByLabelText("Repetições")).toHaveValue("10-12");
    expect(screen.getByLabelText("Carga (kg)")).toHaveValue("0");
    expect(screen.getByLabelText("Intervalo (s)")).toHaveValue("60");
    // os dois botões estão no rodapé fixo, na mesma tela dos steppers
    expect(screen.getByRole("button", { name: "Concluir exercícios" })).toBeEnabled();
    fireEvent.click(screen.getByRole("button", { name: "Adicionar e continuar" }));

    const summary = screen.getByLabelText("Resumo do treino");
    expect(summary).toHaveTextContent("1 exercício");
    expect(within(summary).getByRole("button", { name: `Editar ${CRUCIFIXO}` })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Escolha o exercício 2" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Concluir exercícios" }));
    expect(await screen.findByText("Passo 3 de 3")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: `Editar ${CRUCIFIXO}` })).toHaveTextContent("3 × 10-12 · 60 s");
    fireEvent.click(screen.getByRole("button", { name: "Salvar ficha do aluno" }));
    await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
    const item = save.mock.calls[0][1].days[0].exercises[0];
    expect(save.mock.calls[0][1].studentId).toBe("st-1");
    expect([item.sets, item.reps, item.restSeconds, item.loadKg]).toEqual([3, "10-12", 60, 0]);
    expect(await screen.findByRole("button", { name: "Concluir" })).toBeInTheDocument();
  });

  it("steppers + digitação (vírgula e faixa), duplicar, remover e desfazer pelo resumo", async () => {
    const save = mockSave();
    renderPage();
    await pick("Supino Reto com Barra");
    const ctx = "Supino Reto com Barra";
    fireEvent.click(screen.getByRole("button", { name: `Aumentar séries de ${ctx}` }));
    fireEvent.click(screen.getByRole("button", { name: `Diminuir repetições de ${ctx}` }));
    fireEvent.click(screen.getByRole("button", { name: `Aumentar intervalo (s) de ${ctx}` }));
    expect(screen.getByRole("button", { name: `Diminuir carga (kg) de ${ctx}` })).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Carga (kg)"), { target: { value: "42,5" } });
    fireEvent.blur(screen.getByLabelText("Carga (kg)"));
    expect(screen.getByLabelText("Carga (kg)")).toHaveValue("42,5");
    fireEvent.click(screen.getByRole("button", { name: `Aumentar carga (kg) de ${ctx}` }));
    expect(screen.getByLabelText("Carga (kg)")).toHaveValue("43,5");
    expect(screen.getByLabelText("Repetições")).toHaveValue("9-11");
    fireEvent.click(screen.getByRole("button", { name: "Adicionar e continuar" }));

    // tocar no chip do resumo abre o exercício para editar, sem sair do passo
    fireEvent.click(within(screen.getByLabelText("Resumo do treino")).getByRole("button", { name: `Editar ${ctx}` }));
    expect(screen.getByRole("heading", { name: "Editar exercício 1" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: `Duplicar ${ctx}` }));
    expect(screen.getByLabelText("Resumo do treino")).toHaveTextContent("2 exercícios");
    fireEvent.click(screen.getByRole("button", { name: `Remover ${ctx}` }));
    expect(screen.getByLabelText("Resumo do treino")).toHaveTextContent("1 exercício");
    fireEvent.click(screen.getByRole("button", { name: /Desfazer/ }));
    expect(screen.getByLabelText("Resumo do treino")).toHaveTextContent("2 exercícios");

    fireEvent.click(screen.getByRole("button", { name: "Concluir exercícios" }));
    fireEvent.click(await screen.findByRole("button", { name: "Salvar ficha do aluno" }));
    await waitFor(() => expect(save).toHaveBeenCalled());
    const items = save.mock.calls[0][1].days[0].exercises;
    expect(items).toHaveLength(2);
    expect(new Set(items.map((i) => i.id)).size).toBe(2);
    for (const item of items) {
      expect([item.sets, item.reps, item.loadKg, item.restSeconds]).toEqual([4, "9-11", 43.5, 75]);
    }
  }, 15000);

  it("Concluir exercícios com um exercício escolhido e ainda não adicionado inclui esse exercício", async () => {
    const save = mockSave();
    renderPage();
    await pick("Supino Inclinado com Halteres");
    expect(screen.getByRole("heading", { name: "Supino Inclinado com Halteres", level: 2 })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Concluir exercícios" }));
    fireEvent.click(await screen.findByRole("button", { name: "Salvar ficha do aluno" }));
    await waitFor(() => expect(save).toHaveBeenCalled());
    const items = save.mock.calls[0][1].days[0].exercises;
    expect(items.map((i) => i.exerciseId)).toEqual(["db-ex-supino-inclinado-halter"]);
  });

  it("editar ficha existente abre o mesmo wizard já preenchido na Revisão e permite pular para o exercício", async () => {
    const save = mockSave();
    renderAt("/app/personal/treinos?aluno=st-2");
    expect(await screen.findByText("Passo 3 de 3")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Ficha do aluno" })).toBeInTheDocument();
    expect(screen.getByText("Ficha do Bruno")).toBeInTheDocument();
    const row = screen.getByRole("button", { name: "Editar Supino Reto com Barra" });
    expect(row).toHaveTextContent("4 × 6-8 · 60 kg · 90 s");
    // sem mudanças, o botão principal é Concluir (nada a salvar)
    expect(screen.getByRole("button", { name: "Concluir" })).toBeInTheDocument();

    fireEvent.click(row);
    expect(await screen.findByText("Passo 2 de 3")).toBeInTheDocument();
    expect(screen.getByLabelText("Séries")).toHaveValue("4");
    expect(screen.getByLabelText("Carga (kg)")).toHaveValue("60");
    fireEvent.click(screen.getByRole("button", { name: "Aumentar carga (kg) de Supino Reto com Barra" }));
    // barra de progresso permite voltar direto à Revisão
    fireEvent.click(within(screen.getByRole("navigation", { name: "Etapas do treino" })).getByRole("button", { name: /Revisão/ }));
    expect(screen.getByText(/Alterações ainda não salvas/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Salvar ficha do aluno" }));
    await waitFor(() => expect(save).toHaveBeenCalled());
    const plan = save.mock.calls[0][1];
    expect(plan.id).toBe("plan-2");
    expect(plan.days[0].id).toBe("d-b");
    expect(plan.days[0].exercises[0]).toMatchObject({ id: "w-b", loadKg: 61, sets: 4, reps: "6-8" });
  });

  it("modelo pronto pela tela de exercícios vai para a Revisão com as divisões e salva ids da biblioteca", async () => {
    const save = mockSave();
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: /Usar modelo pronto/ }));
    fireEvent.click(await screen.findByRole("button", { name: /Aplicar modelo Hipertrofia — ABC/i }));
    expect(await screen.findByRole("region", { name: "Treino C · 6 exercícios" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Treino A · 5 exercícios" })).toBeInTheDocument();
    expect(save).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Salvar ficha do aluno" }));
    await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
    const plan = save.mock.calls[0][1];
    expect(plan.studentId).toBe("st-1");
    expect(plan.days).toHaveLength(3);
    expect(plan.days[0].exercises[0].exerciseId).toBe("db-ex-supino-reto-barra");
    expect(plan.days.every((d) => d.exercises.every((e) => e.exerciseId.startsWith("db-")))).toBe(true);
  });

  it("copiar ficha de outro aluno traz divisões e exercícios com ids novos", async () => {
    const save = mockSave();
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: /Usar modelo pronto/ }));
    const select = (await screen.findByLabelText(/Copiar ficha de outro aluno/i, undefined, { timeout: 4000 })) as HTMLSelectElement;
    await screen.findByRole("option", { name: /Bruno Aluno — Ficha do Bruno/ });
    fireEvent.change(select, { target: { value: "st-2" } });
    fireEvent.click(screen.getByRole("button", { name: /Copiar ficha/i }));
    expect(await screen.findByRole("region", { name: "Treino A · 1 exercício" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Salvar ficha do aluno" }));
    await waitFor(() => expect(save).toHaveBeenCalled());
    const plan = save.mock.calls[0][1];
    expect(plan.studentId).toBe("st-1");
    expect(plan.days[0].id).not.toBe("d-b");
    expect(plan.days[0].exercises[0].id).not.toBe("w-b");
    expect(plan.days[0].exercises[0].sets).toBe(4);
  });

  it("pede confirmação antes de substituir uma ficha com exercícios", async () => {
    renderPage();
    await pick(CRUCIFIXO, "crucifixo");
    fireEvent.click(screen.getByRole("button", { name: "Concluir exercícios" }));
    fireEvent.click(await screen.findByRole("button", { name: /Modelos/ }));
    fireEvent.click(await screen.findByRole("button", { name: /Aplicar modelo Hipertrofia — ABC/i }));
    expect(await screen.findByRole("dialog", { name: "Confirmar ação" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    await waitFor(() => expect(screen.queryByRole("region", { name: /Treino C/ })).toBeNull());
  });

  it("treino alternativo pelas opções da divisão, sem mudar o treino principal", async () => {
    vi.spyOn(dataService, "listWorkoutPlans").mockResolvedValue([{ ...BRUNO_PLAN, studentId: "st-1" }]);
    const save = mockSave();
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Opções do Treino A" }));
    fireEvent.click(await screen.findByRole("button", { name: "Adicionar treino alternativo" }));
    expect(await screen.findByRole("region", { name: "Alternativo A · 1 exercício" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Salvar ficha do aluno" }));
    await waitFor(() => expect(save).toHaveBeenCalled());
    const plan = save.mock.calls[0][1];
    expect(plan.days).toHaveLength(2);
    expect(plan.days[0]).toEqual(BRUNO_PLAN.days[0]);
    expect(plan.days[1].alternativeForCode).toBe("A");
    expect(plan.days[1].exercises[0].id).not.toBe(plan.days[0].exercises[0].id);
  });

  it("Voltar no passo Exercícios desfaz a escolha pendente e depois volta ao passo Aluno", async () => {
    renderPage();
    await pick(CRUCIFIXO, "crucifixo");
    fireEvent.click(screen.getByRole("button", { name: "Voltar" }));
    expect(screen.getByRole("heading", { name: "Escolha o exercício 1" })).toBeInTheDocument();
    expect(screen.getByLabelText("Resumo do treino")).toHaveTextContent("0 exercícios");
    fireEvent.click(screen.getByRole("button", { name: "Voltar" }));
    expect(await screen.findByText("Passo 1 de 3")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Ana Souza/ })).toHaveAttribute("aria-pressed", "true");
  });
});

describe("Treinos sem alunos: modelos prontos em pré-visualização", () => {
  it("mostra os 3 modelos com exercícios, CTA e sem botão de salvar ficha", async () => {
    vi.spyOn(dataService, "listStudents").mockResolvedValue([]);
    renderAt("/app/personal/treinos");
    const link = await screen.findByRole("link", { name: /Cadastrar aluno para usar/i });
    expect(link).toHaveAttribute("href", "/app/personal/alunos?novo=1");
    expect(READY_WORKOUT_TEMPLATES).toHaveLength(3);
    for (const tpl of READY_WORKOUT_TEMPLATES) {
      expect(screen.getByText(tpl.title)).toBeInTheDocument();
    }
    const first = READY_WORKOUT_TEMPLATES[0].days[0].exercises[0];
    const name = BASE_EXERCISES_CATALOG.find((e) => e.id === first.catalogId)!.namePt;
    expect(screen.getAllByText((t) => t.includes(name)).length).toBeGreaterThan(0);
    expect(screen.queryByRole("button", { name: /Salvar ficha do aluno/i })).not.toBeInTheDocument();
  });
});

describe("Contagem dos modelos prontos", () => {
  it("total de exercicios de cada modelo vem do proprio modelo (nunca 0)", () => {
    for (const tpl of READY_WORKOUT_TEMPLATES) {
      const total = tpl.days.reduce((n, d) => n + d.exercises.length, 0);
      expect(total).toBeGreaterThan(0);
    }
  });
});
