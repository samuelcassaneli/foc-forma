import { Link } from 'react-router-dom';
import { ArrowRight, UserPlus } from 'lucide-react';
import { Button } from './ui';

export function EmptyStudentState({
  title = 'Nenhum aluno cadastrado ainda',
  description = 'Cadastre e vincule seu primeiro aluno para liberar fichas de treino, avaliações físicas e gráficos de evolução.',
  actionLabel = 'Cadastrar primeiro aluno',
}: {
  title?: string;
  description?: string;
  actionLabel?: string;
}) {
  return (
    <section className="rounded-xl border border-[#dce1de] bg-white p-8 text-center">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[#e6f7f9] text-[#0E7482]">
        <UserPlus className="h-6 w-6" strokeWidth={1.75} aria-hidden="true" />
      </div>
      <h2 className="mt-4 font-display text-lg font-bold text-[#16181C]">{title}</h2>
      <p className="mx-auto mt-1.5 max-w-md text-sm text-[#4a5058]">{description}</p>
      <div className="mt-5 flex justify-center">
        <Link to="/app/personal/alunos?novo=1">
          <Button type="button" variant="dark">
            <UserPlus className="h-4 w-4" aria-hidden="true" />
            <span>{actionLabel}</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Button>
        </Link>
      </div>
    </section>
  );
}
