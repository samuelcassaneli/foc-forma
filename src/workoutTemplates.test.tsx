import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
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
  fullName: "Marcos Morais",
  email: "marcos@x.com",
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
const A1: Student = {
  ...base,
  id: "st-1",
  userId: "al-1",
  fullName: "Ana Aluna",
  email: "a@x.com",
};
const A2: Student = {
  ...base,
  id: "st-2",
  userId: "al-2",
  fullName: "Bruno Aluno",
  email: "b@x.com",
};

// Biblioteca do personal: ids de banco diferentes dos ids do catálogo
const LIBRARY = BASE_EXERCISES_CATALOG.map((e) => ({
  ...e,
  id: `db-${e.id}`,
  trainerId: "tr-1",
}));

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
        {
          id: "w-b",
          exerciseId: "db-ex-supino-reto-barra",
          sortOrder: 0,
          sets: 4,
          reps: "6-8",
          loadKg: 60,
          restSeconds: 90,
          notes: "",
        },
      ],
    },
  ],
};

function renderPage() {
  cleanup();
  vi.spyOn(dataService, "getSessionUser").mockResolvedValue(TRAINER);
  return render(
    <ToastProvider>
      <AuthProvider>
        <MemoryRouter initialEntries={["/app/personal/treinos?aluno=st-1"]}>
          <AppRoutes />
        </MemoryRouter>
      </AuthProvider>
    </ToastProvider>,
  );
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
  vi.spyOn(dataService, "listWorkoutPlans").mockImplementation(
    async (_a, studentId) => (studentId === "st-2" ? [BRUNO_PLAN] : []),
  );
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

describe("Construtor de treino: simplificação", () => {
  it("aplicar modelo pronto preenche as divisões e salvar envia exercícios resolvidos", async () => {
    const save = vi
      .spyOn(dataService, "saveWorkoutPlan")
      .mockImplementation(async (_a, plan) => ({ ...plan, id: "novo" }));
    renderPage();
    fireEvent.click(
      await screen.findByRole("button", {
        name: /Aplicar modelo Hipertrofia — ABC/i,
      }),
    );
    expect(
      await screen.findByRole("button", { name: /Treino C \(6\)/ }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Treino A \(5\)/ }),
    ).toBeInTheDocument();
    expect(save).not.toHaveBeenCalled();

    fireEvent.click(
      screen.getByRole("button", { name: /Salvar ficha do aluno/i }),
    );
    await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
    const plan = save.mock.calls[0][1];
    expect(plan.studentId).toBe("st-1");
    expect(plan.days).toHaveLength(3);
    expect(plan.days[0].exercises[0].exerciseId).toBe(
      "db-ex-supino-reto-barra",
    );
    expect(
      plan.days.every((d) =>
        d.exercises.every((e) => e.exerciseId.startsWith("db-")),
      ),
    ).toBe(true);
  });

  it("copiar ficha de outro aluno traz divisões e exercícios", async () => {
    const save = vi
      .spyOn(dataService, "saveWorkoutPlan")
      .mockImplementation(async (_a, plan) => ({ ...plan, id: "novo" }));
    renderPage();
    const select = (await screen.findByLabelText(
      /Copiar ficha de outro aluno/i,
      undefined,
      {
        timeout: 4000,
      },
    )) as HTMLSelectElement;
    await screen.findByRole("option", { name: /Bruno Aluno — Ficha do Bruno/ });
    fireEvent.change(select, { target: { value: "st-2" } });
    fireEvent.click(screen.getByRole("button", { name: /Copiar ficha/i }));
    expect(
      await screen.findByRole("button", { name: /Treino A \(1\)/ }),
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: /Salvar ficha do aluno/i }),
    );
    await waitFor(() => expect(save).toHaveBeenCalled());
    const plan = save.mock.calls[0][1];
    expect(plan.studentId).toBe("st-1");
    expect(plan.days[0].id).not.toBe("d-b");
    expect(plan.days[0].exercises[0].id).not.toBe("w-b");
    expect(plan.days[0].exercises[0].sets).toBe(4);
  });

  it("exercício adicionado vem com 3 séries x 10-12, 60 s e carga 0", async () => {
    const save = vi
      .spyOn(dataService, "saveWorkoutPlan")
      .mockImplementation(async (_a, plan) => ({ ...plan, id: "novo" }));
    renderPage();
    fireEvent.click(
      await screen.findByRole("button", { name: /^Adicionar Crucifixo no Cabo/i }),
    );
    expect(await screen.findByDisplayValue("10-12")).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: /Salvar ficha do aluno/i }),
    );
    await waitFor(() => expect(save).toHaveBeenCalled());
    const item = save.mock.calls[0][1].days[0].exercises[0];
    expect([item.sets, item.reps, item.restSeconds, item.loadKg]).toEqual([
      3,
      "10-12",
      60,
      0,
    ]);
  });

  it("ajusta séries/repetições/carga/intervalo com steppers e digitação, duplica, remove e desfaz", async () => {
    const save = vi
      .spyOn(dataService, "saveWorkoutPlan")
      .mockImplementation(async (_a, plan) => ({ ...plan, id: "novo" }));
    renderPage();
    fireEvent.click(
      await screen.findByRole("button", { name: /^Adicionar Supino Reto com Barra/i }),
    );
    const ctx = "Supino Reto com Barra";
    expect(await screen.findByLabelText("Séries")).toHaveValue("3");
    expect(screen.getByLabelText("Repetições")).toHaveValue("10-12");
    expect(screen.getByLabelText("Carga (kg)")).toHaveValue("0");
    expect(screen.getByLabelText("Intervalo (s)")).toHaveValue("60");

    fireEvent.click(screen.getByRole("button", { name: `Aumentar séries de ${ctx}` }));
    fireEvent.click(screen.getByRole("button", { name: `Diminuir repetições de ${ctx}` }));
    fireEvent.click(screen.getByRole("button", { name: `Aumentar intervalo (s) de ${ctx}` }));
    expect(screen.getByRole("button", { name: `Diminuir carga (kg) de ${ctx}` })).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Carga (kg)"), { target: { value: "42,5" } });
    fireEvent.blur(screen.getByLabelText("Carga (kg)"));
    expect(screen.getByLabelText("Carga (kg)")).toHaveValue("42,5");
    fireEvent.click(screen.getByRole("button", { name: `Aumentar carga (kg) de ${ctx}` }));
    expect(screen.getByLabelText("Carga (kg)")).toHaveValue("43,5");

    fireEvent.click(screen.getByRole("button", { name: `Duplicar ${ctx}` }));
    expect(screen.getAllByLabelText("Séries")).toHaveLength(2);
    fireEvent.click(screen.getAllByRole("button", { name: `Remover ${ctx}` })[0]);
    expect(screen.getAllByLabelText("Séries")).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: /Desfazer/ }));
    expect(screen.getAllByLabelText("Séries")).toHaveLength(2);

    fireEvent.click(screen.getByRole("button", { name: /Salvar ficha do aluno/i }));
    await waitFor(() => expect(save).toHaveBeenCalled());
    const items = save.mock.calls[0][1].days[0].exercises;
    expect(items).toHaveLength(2);
    expect(new Set(items.map((i) => i.id)).size).toBe(2);
    for (const item of items) {
      expect([item.sets, item.reps, item.loadKg, item.restSeconds]).toEqual([4, "9-11", 43.5, 75]);
    }
    }, 15000);

  it("pede confirmação antes de substituir uma ficha com exercícios", async () => {
    renderPage();
    fireEvent.click(
      await screen.findByRole("button", { name: /^Adicionar Crucifixo no Cabo/i }),
    );

    fireEvent.click(
      screen.getByRole("button", { name: /Aplicar modelo Hipertrofia — ABC/i }),
    );
    expect(await screen.findByRole("dialog", { name: "Confirmar ação" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(screen.queryByRole("button", { name: /Treino C/ })).toBeNull();
  });
});

describe("Treinos sem alunos: modelos prontos em pré-visualização", () => {
  it("mostra os 3 modelos com exercícios, CTA e sem botão de salvar ficha", async () => {
    renderPage();
    vi.spyOn(dataService, "listStudents").mockResolvedValue([]);
    cleanup();
    render(
      <ToastProvider>
        <AuthProvider>
          <MemoryRouter initialEntries={["/app/personal/treinos"]}>
            <AppRoutes />
          </MemoryRouter>
        </AuthProvider>
      </ToastProvider>,
    );
    const link = await screen.findByRole("link", {
      name: /Cadastrar aluno para usar/i,
    });
    expect(link).toHaveAttribute("href", "/app/personal/alunos?novo=1");
    expect(READY_WORKOUT_TEMPLATES).toHaveLength(3);
    for (const tpl of READY_WORKOUT_TEMPLATES) {
      expect(screen.getByText(tpl.title)).toBeInTheDocument();
    }
    const first = READY_WORKOUT_TEMPLATES[0].days[0].exercises[0];
    const name = BASE_EXERCISES_CATALOG.find(
      (e) => e.id === first.catalogId,
    )!.namePt;
    expect(screen.getAllByText((t) => t.includes(name)).length).toBeGreaterThan(0);
    expect(
      screen.queryByRole("button", { name: /Salvar ficha do aluno/i }),
    ).not.toBeInTheDocument();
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

it('personal adiciona e salva alternativa sem modificar o treino principal', async () => {
  vi.spyOn(dataService,'listWorkoutPlans').mockResolvedValue([{...BRUNO_PLAN,studentId:'st-1'}]);
  const save=vi.spyOn(dataService,'saveWorkoutPlan').mockImplementation(async (_actor,plan)=>plan);
  renderPage();
  fireEvent.click(await screen.findByRole('button',{name:'Adicionar treino alternativo'}));
  expect(screen.getByText(/Alternativa ao treino A/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'Salvar ficha do aluno'}));
  await waitFor(()=>expect(save).toHaveBeenCalled());
  const plan=save.mock.calls[0][1];
  expect(plan.days).toHaveLength(2);
  expect(plan.days[0]).toEqual(BRUNO_PLAN.days[0]);
  expect(plan.days[1].alternativeForCode).toBe('A');
  expect(plan.days[1].exercises[0].id).not.toBe(plan.days[0].exercises[0].id);
});

it('não salva ficha vazia e adiciona exatamente o Supino Inclinado escolhido', async () => {
  renderPage();
  await screen.findByLabelText('Buscar exercício no catálogo');
  expect(screen.getByRole('button', {name: 'Salvar ficha do aluno'})).toBeDisabled();
  fireEvent.change(screen.getByLabelText('Buscar exercício no catálogo'), {target: {value: 'supino inclinado'}});
  fireEvent.click(await screen.findByRole('button', {name: /Adicionar Supino Inclinado/}));
  expect(screen.getByRole('heading', {name: 'Supino Inclinado com Halteres', level: 3})).toBeInTheDocument();
  expect(screen.queryByRole('heading', {name: 'Abdominal Supra'})).not.toBeInTheDocument();
});
