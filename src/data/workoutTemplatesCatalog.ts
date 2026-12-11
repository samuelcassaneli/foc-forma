import { BASE_EXERCISES_CATALOG } from "./exercisesCatalog";
import type { Exercise } from "../types/domain";

/** Linha de um modelo pronto: `catalogId` é o id estável de BASE_EXERCISES_CATALOG. */
export interface ReadyTemplateExercise {
  catalogId: string;
  sets: number;
  reps: string;
  restSeconds: number;
  notes?: string;
}

export interface ReadyTemplateDay {
  code: string;
  name: string;
  weekdayHint: string;
  exercises: ReadyTemplateExercise[];
}

export interface ReadyWorkoutTemplate {
  key: string;
  title: string;
  objective: string;
  summary: string;
  days: ReadyTemplateDay[];
}

const ex = (
  catalogId: string,
  sets: number,
  reps: string,
  restSeconds: number,
  notes?: string,
): ReadyTemplateExercise => ({ catalogId, sets, reps, restSeconds, notes });

export const READY_WORKOUT_TEMPLATES: ReadyWorkoutTemplate[] = [
  {
    key: "iniciante-corpo-inteiro",
    title: "Iniciante — corpo inteiro (A/B)",
    objective: "Adaptação, técnica e consistência semanal",
    summary: "2 treinos de corpo inteiro, 3x por semana alternando A e B.",
    days: [
      {
        code: "A",
        name: "Treino A — Corpo inteiro",
        weekdayHint: "Segunda e Sexta",
        exercises: [
          ex("ex-agachamento-goblet", 3, "12", 60),
          ex("ex-supino-inclinado-halter", 3, "10-12", 60),
          ex("ex-puxada-triangulo", 3, "10-12", 60),
          ex("ex-elevacao-lateral", 2, "12-15", 45),
          ex("ex-prancha-isometrica", 3, "30 s", 45),
        ],
      },
      {
        code: "B",
        name: "Treino B — Corpo inteiro",
        weekdayHint: "Quarta",
        exercises: [
          ex("ex-leg-press-45", 3, "12", 60),
          ex("ex-flexao-solo", 3, "8-12", 60),
          ex("ex-remada-unilateral-halter", 3, "10-12", 60),
          ex("ex-stiff-barra", 3, "10-12", 60),
          ex("ex-abdominal-dead-bug", 3, "10 por lado", 45),
        ],
      },
    ],
  },
  {
    key: "hipertrofia-abc",
    title: "Hipertrofia — ABC",
    objective: "Ganho de massa muscular",
    summary: "Divisão ABC: peito/tríceps, costas/bíceps e pernas/ombros.",
    days: [
      {
        code: "A",
        name: "Treino A — Peito e tríceps",
        weekdayHint: "Segunda",
        exercises: [
          ex("ex-supino-reto-barra", 4, "8-10", 90),
          ex("ex-supino-inclinado-halter", 3, "10-12", 75),
          ex("ex-peck-deck", 3, "12-15", 60),
          ex("ex-triceps-polia-corda", 3, "10-12", 60),
          ex("ex-triceps-testa", 3, "10-12", 60),
        ],
      },
      {
        code: "B",
        name: "Treino B — Costas e bíceps",
        weekdayHint: "Quarta",
        exercises: [
          ex("ex-remada-curvada-barra", 4, "8-10", 90),
          ex("ex-puxada-triangulo", 3, "10-12", 75),
          ex("ex-remada-unilateral-halter", 3, "10-12", 60),
          ex("ex-rosca-direta-barra", 3, "10-12", 60),
          ex("ex-rosca-martelo", 3, "10-12", 60),
        ],
      },
      {
        code: "C",
        name: "Treino C — Pernas e ombros",
        weekdayHint: "Sexta",
        exercises: [
          ex("ex-agachamento-livre", 4, "8-10", 90),
          ex("ex-leg-press-45", 3, "10-12", 90),
          ex("ex-cadeira-extensora", 3, "12-15", 60),
          ex("ex-mesa-flexora", 3, "12-15", 60),
          ex("ex-desenvolvimento-halter", 3, "10-12", 75),
          ex("ex-elevacao-lateral", 3, "12-15", 45),
        ],
      },
    ],
  },
  {
    key: "emagrecimento-circuito",
    title: "Emagrecimento — circuito (A/B)",
    objective: "Gasto calórico e condicionamento",
    summary: "Circuitos com descanso curto, alternando A e B.",
    days: [
      {
        code: "A",
        name: "Circuito A — Corpo inteiro",
        weekdayHint: "Segunda, Quarta e Sexta",
        exercises: [
          ex("ex-polichinelo-cardio", 3, "40 s", 30),
          ex("ex-agachamento-goblet", 3, "15", 30),
          ex("ex-flexao-solo", 3, "10-15", 30),
          ex("ex-remada-unilateral-halter", 3, "12-15", 30),
          ex("ex-prancha-isometrica", 3, "30-40 s", 30),
        ],
      },
      {
        code: "B",
        name: "Circuito B — Pernas e core",
        weekdayHint: "Terça e Quinta",
        exercises: [
          ex("ex-polichinelo-cardio", 3, "40 s", 30),
          ex("ex-afundo-carga", 3, "12 por perna", 30),
          ex("ex-ponte-gluteo-solo", 3, "15", 30),
          ex("ex-leg-press-45", 3, "15", 45),
          ex("ex-abdominal-dead-bug", 3, "10 por lado", 30),
        ],
      },
    ],
  },
];

const norm = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

/** Acha, na biblioteca do personal, o exercício equivalente ao do catálogo base. */
export function resolveCatalogExercise(
  catalogId: string,
  library: Exercise[],
): Exercise | null {
  const base = BASE_EXERCISES_CATALOG.find((e) => e.id === catalogId);
  if (!base) return null;
  return (
    library.find((e) => e.id === base.id) ??
    (base.exercisedbId
      ? library.find((e) => e.exercisedbId === base.exercisedbId)
      : undefined) ??
    library.find((e) => norm(e.namePt) === norm(base.namePt)) ??
    null
  );
}
