import { Link } from "react-router-dom";
import { ArrowRight, Dumbbell, Sparkles, UserPlus } from "lucide-react";
import { Button, Card, CardHeader, ICON_STROKE } from "../ui";
import { BASE_EXERCISES_CATALOG } from "../../data/exercisesCatalog";
import { READY_WORKOUT_TEMPLATES } from "../../data/workoutTemplatesCatalog";

const nameOf = (catalogId: string) =>
  BASE_EXERCISES_CATALOG.find((e) => e.id === catalogId)?.namePt ?? catalogId;

/** Pré-visualização dos modelos prontos para quem ainda não tem aluno. */
export function ReadyTemplatesPreview() {
  return (
    <Card as="section" className="foc-enter space-y-4 p-5 sm:p-6">
      <div>
        <CardHeader icon={Sparkles} title="Modelos prontos de treino" />
        <p className="mt-1 text-sm text-ink-secondary">
          Veja o que já vem pronto. Cadastre seu primeiro aluno para aplicar um
          modelo e ajustar as cargas.
        </p>
      </div>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {READY_WORKOUT_TEMPLATES.map((tpl) => (
          <Card
            as="article"
            interactive
            key={tpl.key}
            className="bg-surface-subtle p-4 shadow-none"
          >
            <span className="mb-2 inline-flex h-9 w-9 items-center justify-center rounded-control bg-brand-soft text-brand-ink">
              <Dumbbell className="h-4 w-4" strokeWidth={ICON_STROKE} aria-hidden="true" />
            </span>
            <h3 className="font-display text-sm font-bold text-ink">
              {tpl.title}
            </h3>
            <p className="mt-1 line-clamp-2 min-h-8 text-xs font-medium text-brand-ink">
              {tpl.objective}
            </p>
            <p className="mt-1 line-clamp-3 min-h-[3.75rem] text-xs text-ink-secondary">
              {tpl.summary}
            </p>
            <p className="mt-1 text-xs font-medium text-ink-muted">
              {tpl.days.length} {tpl.days.length === 1 ? "treino" : "treinos"} ·{" "}
              {tpl.days.reduce((n, d) => n + d.exercises.length, 0)} exercícios
            </p>
            <div className="mt-3 space-y-2">
              {tpl.days.map((day) => (
                <details
                  key={day.code}
                  className="rounded-control border border-border bg-surface px-3 py-2"
                >
                  <summary className="min-h-6 cursor-pointer text-xs font-semibold text-ink">
                    {day.name} ({day.exercises.length} exercícios)
                  </summary>
                  <ul className="mt-2 space-y-1 text-xs text-ink-secondary">
                    {day.exercises.map((e, i) => (
                      <li key={`${e.catalogId}-${i}`}>
                        {nameOf(e.catalogId)} — {e.sets} x {e.reps}
                      </li>
                    ))}
                  </ul>
                </details>
              ))}
            </div>
          </Card>
        ))}
      </div>
      <div className="flex justify-center">
        <Link to="/app/personal/alunos?novo=1">
          <Button type="button" variant="primary">
            <UserPlus className="h-4 w-4" strokeWidth={ICON_STROKE} aria-hidden="true" />
            <span>Cadastrar aluno para usar</span>
            <ArrowRight className="h-4 w-4" strokeWidth={ICON_STROKE} aria-hidden="true" />
          </Button>
        </Link>
      </div>
    </Card>
  );
}
