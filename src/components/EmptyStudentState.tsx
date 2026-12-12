import { Link } from 'react-router-dom';
import { ArrowRight, UserPlus } from 'lucide-react';
import { Button, Card, EmptyState, ICON_STROKE } from './ui';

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
    <Card as="section" className="px-4 py-6">
      <EmptyState
        icon={UserPlus}
        title={title}
        description={description}
        action={
          <Link to="/app/personal/alunos?novo=1">
            <Button type="button" variant="primary">
              <UserPlus className="h-4 w-4" strokeWidth={ICON_STROKE} aria-hidden="true" />
              <span>{actionLabel}</span>
              <ArrowRight className="h-4 w-4" strokeWidth={ICON_STROKE} aria-hidden="true" />
            </Button>
          </Link>
        }
      />
    </Card>
  );
}
