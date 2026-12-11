import { Link } from "react-router-dom";
import { ArrowRight, Dumbbell, Sparkles, UserPlus } from "lucide-react";
import { Button, Card, CardHeader } from "../ui";
import { BASE_EXERCISES_CATALOG } from "../../data/exercisesCatalog";
import { READY_WORKOUT_TEMPLATES } from "../../data/workoutTemplatesCatalog";

const nameOf = (catalogId: string) =>
  BASE_EXERCISES_CATALOG.find((e) => e.id === catalogId)?.namePt ?? catalogId;

/** Pré-visualização dos modelos prontos para quem ainda não tem aluno. */
export function ReadyTemplatesPreview() {
  return (
    <Card as="section" className="foc-enter space-y-4 p-5">
      <div>
        <CardHeader icon={Sparkles} title="Modelos prontos de treino" />
        <p className="mt-1 text-sm text-[#4a5058]">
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
            className="bg-[#f7f8f7] p-4"
          >
            <span className="mb-2 inline-flex h-9 w-9 items-center justify-center rounded-lg bg-[#e6f7f9] text-[#0E7482]">
              <Dumbbell className="h-4 w-4" strokeWidth={1.9} aria-hidden="true" />
            </span>
            <h3 className="font-display text-sm font-bold text-[#16181C]">
              {tpl.title}
            </h3>
            <p className="mt-1 text-xs font-medium text-[#0E7482]">
              {tpl.objective}
            </p>
            <p className="mt-1 text-xs text-[#4a5058]">{tpl.summary}</p>
            <div className="mt-3 space-y-2">
              {tpl.days.map((day) => (
                <details
                  key={day.code}
                  className="rounded-md border border-[#dce1de] bg-white px-3 py-2"
                >
                  <summary className="min-h-6 cursor-pointer text-xs font-semibold text-[#16181C]">
                    {day.name} ({day.exercises.length} exercícios)
                  </summary>
                  <ul className="mt-2 space-y-1 text-xs text-[#4a5058]">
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
          <Button type="button" variant="dark">
            <UserPlus className="h-4 w-4" aria-hidden="true" />
            <span>Cadastrar aluno para usar</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Button>
        </Link>
      </div>
    </Card>
  );
}
