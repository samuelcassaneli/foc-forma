import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { dataService } from '../services/dataService';
import type { WorkoutFeedbackReview } from '../types/domain';
import { Button, Card, formatDatePtBr } from './ui';

export function TrainerFeedbackReplies() {
  const { user } = useAuth();
  const [replies, setReplies] = useState<WorkoutFeedbackReview[]>([]);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!user) return;
    let live = true;
    dataService.listFeedbackReviews(user).then((reviews) => {
      if (live) { setError(false); setReplies(reviews.filter((r) => r.reply).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 5)); }
    }).catch(() => { if (live) setError(true); });
    return () => { live = false; };
  }, [user, retry]);
  if (error) return <p className="text-sm text-ink-secondary">Respostas do personal indisponíveis. <Button variant="ghost" onClick={() => setRetry((n) => n + 1)}>Tentar carregar respostas</Button></p>;
  if (!replies.length) return null;
  return <Card className="space-y-3 p-4" aria-label="Respostas do personal">
    <h2 className="text-base font-bold">Seu personal respondeu</h2>
    {replies.map((reply) => <div key={`${reply.studentId}:${reply.performedDate}`} className="text-sm">
      <p className="text-xs text-ink-muted">Treino de {formatDatePtBr(reply.performedDate)}</p>
      <p className="mt-1 whitespace-pre-wrap break-words text-ink">{reply.reply}</p>
    </div>)}
  </Card>;
}
