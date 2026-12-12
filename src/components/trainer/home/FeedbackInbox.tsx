import { Collapse } from '../../Motion';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { MessageSquare } from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import { dataService } from '../../../services/dataService';
import { groupWorkoutFeedback } from '../../../domain/workoutFeedback';
import type { Student, WorkoutCheckin, WorkoutFeedbackReview } from '../../../types/domain';
import { Button, Card, Field, StatusBadge, TextArea, formatDatePtBr } from '../../ui';

export function FeedbackInbox({ checkins, students }: { checkins: WorkoutCheckin[]; students: Student[] }) {
  const { user } = useAuth();
  const [reviews, setReviews] = useState<WorkoutFeedbackReview[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(false);
  const [showResolved, setShowResolved] = useState(false);
  const [selected, setSelected] = useState('');
  const [reply, setReply] = useState('');
  const [saving, setSaving] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!user) return;
    let live = true;
    setLoaded(false);
    dataService.listFeedbackReviews(user).then((value) => { if (live) { setReviews(value); setLoaded(true); setError(''); } })
      .catch(() => { if (live) setError('Não foi possível carregar as respostas.'); });
    return () => { live = false; };
  }, [user, retry]);
  const entries = useMemo(() => groupWorkoutFeedback(checkins.filter((c) => students.some((s) => s.id === c.studentId)), reviews), [checkins, students, reviews]);
  const unread = entries.filter((entry) => entry.unread).length;
  const save = async (entry: typeof entries[number], response: string, resolved: boolean) => {
    if (!user || saving) return;
    setSaving(true); setError('');
    const value = { studentId: entry.studentId, performedDate: entry.date, readSignature: entry.signature, reply: response, resolved };
    try {
      await dataService.saveFeedbackReview(user, value);
      setReviews((old) => [...old.filter((r) => r.studentId !== entry.studentId || r.performedDate !== entry.date), { ...value, updatedAt: new Date().toISOString() }]);
      if (resolved) setSelected('');
    } catch (err) { setError(err instanceof Error ? err.message : 'Não foi possível salvar.'); }
    finally { setSaving(false); }
  };
  return <Card as="section" className="p-4 sm:p-5" aria-label="Feedbacks dos treinos">
    <button type="button" className="flex min-h-11 w-full items-center justify-between gap-3 text-left" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
      <span className="flex items-center gap-2 font-bold"><MessageSquare className="h-5 w-5 text-brand-ink" />Feedbacks dos treinos</span>
      {loaded && unread > 0 ? <StatusBadge tone="brand">{unread} não lidos</StatusBadge> : <span className="text-sm text-ink-secondary">{open ? 'Fechar' : 'Ver'}</span>}
    </button>
    {error && <div role="alert" className="mt-3 text-sm text-danger">{error} <Button type="button" variant="ghost" onClick={() => setRetry((n) => n + 1)}>Tentar de novo</Button></div>}
    <Collapse open={Boolean(open && loaded)}>{open && loaded && (<div className="mt-4 space-y-4">
      <Button type="button" variant="ghost" onClick={() => setShowResolved((v) => !v)}>{showResolved ? 'Ver pendentes' : 'Ver resolvidos'}</Button>
      {!entries.some((entry) => entry.resolved === showResolved) && <p className="text-sm text-ink-secondary">{showResolved ? 'Nenhum feedback resolvido.' : 'Nenhum feedback pendente. Os treinos concluídos aparecem aqui.'}</p>}
      {entries.filter((entry) => entry.resolved === showResolved).map((entry) => <article key={entry.key} className="space-y-3 border-t border-line pt-4">
        <div className="flex flex-wrap items-center justify-between gap-2"><Link className="font-semibold text-brand-ink" to={`/app/personal/alunos/${entry.studentId}`}>{students.find((s) => s.id === entry.studentId)?.fullName ?? 'Aluno'}</Link><span className="text-xs text-ink-muted">{formatDatePtBr(entry.date)}{entry.unread ? ' · Não lido' : ''}</span></div>
        <p className="text-sm text-ink-secondary">{entry.count} exercícios{entry.effort !== null ? ` · Esforço ${entry.effort}/10` : ''}{entry.duration > 0 ? ` · ${Math.round(entry.duration / 60)} min` : ''}</p>
        {entry.notes.map((note) => <p key={note} className="whitespace-pre-wrap break-words text-sm text-ink">{note}</p>)}
        {entry.review?.reply && <p className="text-sm text-ink-secondary"><strong>Sua resposta:</strong> {entry.review.reply}</p>}
        {selected === entry.key ? <form className="space-y-3" onSubmit={(event) => { event.preventDefault(); void save(entry, reply, false); }}>
          <Field label="Resposta ao aluno" htmlFor={`reply-${entry.key}`}><TextArea id={`reply-${entry.key}`} value={reply} maxLength={2000} onChange={(event) => setReply(event.target.value)} /></Field>
          <div className="flex flex-wrap gap-2"><Button type="submit" disabled={saving || !reply.trim()}>Enviar resposta</Button><Button type="button" variant="secondary" disabled={saving} onClick={() => void save(entry, reply, true)}>Responder e resolver</Button></div>
        </form> : <div className="flex flex-wrap gap-2">
          <Button type="button" variant="secondary" disabled={saving} onClick={() => { setSelected(entry.key); setReply(entry.review?.reply ?? ''); void save(entry, entry.review?.reply ?? '', false); }}>Responder</Button>
          <Button type="button" variant="ghost" disabled={saving} onClick={() => void save(entry, entry.review?.reply ?? '', !entry.resolved)}>{entry.resolved ? 'Reabrir' : 'Resolver'}</Button>
        </div>}
      </article>)}
    </div>)}</Collapse>
  </Card>;
}
