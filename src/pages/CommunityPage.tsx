import { Collapse } from '../components/Motion';
import { useEffect, useState, type FormEvent } from 'react';
import { Flame, MessageSquarePlus, Plus, ThumbsUp, Trophy, Users, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../components/ToastProvider';
import { dataService } from '../services/dataService';
import type { CommunityChallenge, CommunityPost, Student } from '../types/domain';
import { Card, Button, Field, formatDatePtBr, StatusBadge, TextInput, SelectInput, TextArea, EmptyState, PageSkeleton, ErrorState, ICON_STROKE } from '../components/ui';
import { isoDateFromToday, todayIsoLocal } from '../lib/dates';

export function CommunityPage() {
  const { user } = useAuth();
  const toast = useToast();
  const isTrainer = user?.role === 'personal';

  const [posts, setPosts] = useState<CommunityPost[]>([]);
  const [challenges, setChallenges] = useState<CommunityChallenge[]>([]);
  const [studentSelf, setStudentSelf] = useState<Student | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [loading, setLoading] = useState(true);

  // Novo post
  const [postCategory, setPostCategory] = useState<CommunityPost['category']>(
    isTrainer ? 'aviso' : 'treino'
  );
  const [postContent, setPostContent] = useState('');
  const [posting, setPosting] = useState(false);
  const [cheering, setCheering] = useState<string[]>([]);

  // Novo desafio (Personal)
  const [showChallengeForm, setShowChallengeForm] = useState(false);
  const [chTitle, setChTitle] = useState('');
  const [chDesc, setChDesc] = useState('');
  const [chMetric, setChMetric] = useState<'treinos' | 'volume_kg'>('treinos');
  const [chTarget, setChTarget] = useState(12);
  const [chEndsAt, setChEndsAt] = useState(() => isoDateFromToday(30));
  const [savingChallenge, setSavingChallenge] = useState(false);

  const load = async () => {
    if (!user) return;
    setLoading(true);
    setLoadError(false);
    try {
      const [pList, cList, stList] = await Promise.all([
        dataService.listCommunityPosts(),
        dataService.listChallenges(),
        user.role === 'aluno' ? dataService.listStudents(user) : Promise.resolve([]),
      ]);
      setPosts(pList);
      setChallenges(cList);
      setStudentSelf(stList[0] ?? null);
    } catch {
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [user]);

  const handlePublishPost = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || !postContent.trim()) return;
    setPosting(true);
    try {
      const created = await dataService.createCommunityPost(user, {
        category: postCategory,
        content: postContent,
      });
      setPosts((prev) => [created, ...prev]);
      setPostContent('');
      toast.success('Publicado na turma', 'Sua atualização já está visível para o grupo.');
    } catch (err) {
      toast.error(
        'Não foi possível publicar',
        err instanceof Error ? err.message : 'Tente novamente.'
      );
    } finally {
      setPosting(false);
    }
  };

  const handleCheer = async (post: CommunityPost) => {
    if (cheering.includes(post.id)) return;
    setCheering(ids => [...ids, post.id]);
    const next = post.cheersCount + 1;
    setPosts((prev) => prev.map((p) => (p.id === post.id ? { ...p, cheersCount: next } : p)));
    try {
      await dataService.cheerCommunityPost(post.id, next);
    } catch {
      setPosts(prev => prev.map(p => p.id === post.id ? { ...p, cheersCount: post.cheersCount } : p));
      toast.error('Não foi possível aplaudir', 'Tente novamente quando a conexão voltar.');
    } finally {
      setCheering(ids => ids.filter(id => id !== post.id));
    }
  };

  const handleCreateChallenge = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSavingChallenge(true);
    try {
      const created = await dataService.createChallenge(user, {
        title: chTitle,
        description: chDesc,
        metric: chMetric,
        targetValue: chTarget,
        startsAt: todayIsoLocal(),
        endsAt: chEndsAt,
      });
      setChallenges((prev) => [created, ...prev]);
      setChTitle('');
      setChDesc('');
      setShowChallengeForm(false);
      toast.success('Desafio criado', 'Os alunos já podem entrar e acompanhar a meta.');
    } catch (err) {
      toast.error(
        'Erro ao criar desafio',
        err instanceof Error ? err.message : 'Tente novamente.'
      );
    } finally {
      setSavingChallenge(false);
    }
  };

  const handleJoinChallenge = async (challengeId: string) => {
    if (!studentSelf) {
      toast.warning('Cadastro não vinculado', 'Peça ao personal para vincular seu e-mail.');
      return;
    }
    try {
      await dataService.joinChallenge(challengeId, studentSelf.id);
      setChallenges((prev) =>
        prev.map((c) =>
          c.id === challengeId && !c.participantStudentIds.includes(studentSelf.id)
            ? { ...c, participantStudentIds: [...c.participantStudentIds, studentSelf.id] }
            : c
        )
      );
      toast.success('Inscrição confirmada', 'Você entrou no desafio da turma!');
    } catch (err) {
      toast.error(
        'Não foi possível participar',
        err instanceof Error ? err.message : 'Tente novamente.'
      );
    }
  };

  if (loading) return <PageSkeleton label="Carregando comunidade..." />;
  if (loadError) return <ErrorState title="Não foi possível carregar a comunidade." onRetry={load} />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">
            Comunidade e Desafios
          </h1>
          <p className="mt-1 text-sm text-ink-secondary">
            Espaço privado da turma: compartilhe conquistas de treino, receba avisos do personal e
            participe de desafios coletivos.
          </p>
        </div>

        {isTrainer && (
          <Button
            type="button"
            variant={showChallengeForm ? 'secondary' : 'dark'}
            onClick={() => setShowChallengeForm((prev) => !prev)}
          >
            {showChallengeForm ? (
              <>
                <X className="h-4 w-4" aria-hidden="true" />
                Fechar
              </>
            ) : (
              <>
                <Plus className="h-4 w-4" aria-hidden="true" />
                Novo desafio
              </>
            )}
          </Button>
        )}
      </div>


      {/* Formulário de Novo Desafio (Personal) */}
      <Collapse open={Boolean(isTrainer && showChallengeForm)}>{isTrainer && showChallengeForm && (<Card as="form" onSubmit={handleCreateChallenge} className="p-5 space-y-4 border-border-strong!">
          <h2 className="font-display text-lg font-bold text-ink">
            Criar desafio para a turma
          </h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="Título do desafio" htmlFor="ch-title">
              <TextInput
                id="ch-title"
                required
                value={chTitle}
                onChange={(e) => setChTitle(e.target.value)}
                placeholder="Ex.: 12 treinos em 30 dias"
              />
            </Field>
            <Field label="Métrica" htmlFor="ch-metric">
              <SelectInput
                id="ch-metric"
                value={chMetric}
                onChange={(e) => setChMetric(e.target.value as 'treinos' | 'volume_kg')}
              >
                <option value="treinos">Quantidade de treinos</option>
                <option value="volume_kg">Volume total (kg)</option>
              </SelectInput>
            </Field>
            <Field label="Meta" htmlFor="ch-target">
              <TextInput
                id="ch-target"
                type="number"
                min={1}
                required
                value={chTarget}
                onChange={(e) => setChTarget(Number(e.target.value))}
              />
            </Field>
            <Field label="Encerramento" htmlFor="ch-end">
              <TextInput
                id="ch-end"
                min={todayIsoLocal()}
                type="date"
                required
                value={chEndsAt}
                onChange={(e) => setChEndsAt(e.target.value)}
              />
            </Field>
          </div>
          <Field label="Regras / motivação" htmlFor="ch-desc">
            <TextInput
              id="ch-desc"
              required
              value={chDesc}
              onChange={(e) => setChDesc(e.target.value)}
              placeholder="Conclua seus check-ins no app durante o período para bater a meta."
            />
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setShowChallengeForm(false)}>
              Cancelar
            </Button>
            <Button type="submit" variant="primary" disabled={savingChallenge}>
              {savingChallenge ? 'Criando...' : 'Publicar desafio'}
            </Button>
          </div>
        </Card>)}</Collapse>

      {!loading && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Coluna Esquerda: Grupos de Desafios */}
          <section className="space-y-4 lg:col-span-5">
            <h2 className="font-display text-lg font-bold text-ink">
              Desafios ativos ({challenges.length})
            </h2>
            {challenges.length === 0 ? (
              <Card className="px-5">
<EmptyState icon={Trophy} title={<>Nenhum desafio ativo ainda</>} description={<>
                  {isTrainer
                    ? 'Clique em "Novo desafio" para engajar seus alunos em metas coletivas.'
                    : 'Quando seu personal lançar um desafio da turma, você poderá participar aqui.'}
                </>} />
</Card>
            ) : (
              challenges.map((ch) => {
                const joined = Boolean(
                  studentSelf && ch.participantStudentIds.includes(studentSelf.id)
                );
                return (
                  <Card as="article" key={ch.id} className="p-5 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="font-display text-base font-bold text-ink">
                          {ch.title}
                        </h3>
                        <p className="mt-0.5 text-xs text-ink-secondary">{ch.description}</p>
                      </div>
                      <StatusBadge tone="brand">
                        <Flame className="h-3 w-3" aria-hidden="true" />
                        Meta: {ch.targetValue.toLocaleString('pt-BR')}{' '}
                        {ch.metric === 'treinos' ? 'treinos' : 'kg'}
                      </StatusBadge>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3 text-xs text-ink-secondary">
                      <span className="inline-flex items-center gap-1.5">
                        <Users className="h-3.5 w-3.5 text-brand-ink" aria-hidden="true" />
                        {ch.participantStudentIds.length} participante(s) · Até{' '}
                        {formatDatePtBr(ch.endsAt)}
                      </span>
                      {!isTrainer && (
                        <Button
                          type="button"
                          variant={joined ? 'secondary' : 'dark'}
                          disabled={joined}
                          onClick={() => handleJoinChallenge(ch.id)}
                          className="min-h-11 px-3 text-xs"
                        >
                          {joined ? 'Participando' : 'Participar'}
                        </Button>
                      )}
                    </div>
                  </Card>
                );
              })
            )}
          </section>

          {/* Coluna Direita: Feed Social da Turma */}
          <section className="space-y-4 lg:col-span-7">
            <h2 className="font-display text-lg font-bold text-ink">Feed da turma</h2>

            <Card as="form" onSubmit={handlePublishPost} className="p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-ink">Nova publicação</span>
                <SelectInput
                  aria-label="Categoria da publicação"
                  className="w-auto!"
                  value={postCategory}
                  onChange={(e) => setPostCategory(e.target.value as CommunityPost['category'])}
                >
                  <option value="treino">Treino concluído</option>
                  <option value="conquista">Conquista / Recorde</option>
                  <option value="aviso">Aviso do personal</option>
                  <option value="desafio">Desafio</option>
                </SelectInput>
              </div>
              <TextArea
                aria-label="Sua publicação"
                rows={2}
                required
                value={postContent}
                onChange={(e) => setPostContent(e.target.value)}
                placeholder={
                  isTrainer
                    ? 'Compartilhe um aviso, dica de execução ou recado motivacional com seus alunos...'
                    : 'Conte como foi seu treino de hoje ou compartilhe uma conquista com a turma...'
                }
              />
              <div className="flex justify-end">
                <Button type="submit" variant="primary" disabled={posting} className="min-h-11 text-xs">
                  <MessageSquarePlus className="h-4 w-4" aria-hidden="true" />
                  {posting ? 'Publicando...' : 'Publicar no feed'}
                </Button>
              </div>
            </Card>

            {posts.length === 0 ? (
              <Card className="px-5">
<EmptyState icon={MessageSquarePlus} title="Nenhuma publicação ainda." description="Seja o primeiro a movimentar a turma!" />
</Card>
            ) : (
              <div className="space-y-3">
                {posts.map((post) => (
                  <Card as="article" key={post.id} className="p-4 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-display text-sm font-bold text-ink">
                          {post.authorName}
                        </span>
                        <StatusBadge tone={post.authorRole === 'personal' ? 'brand' : 'neutral'}>
                          {post.authorRole === 'personal' ? 'Personal' : 'Aluno'}
                        </StatusBadge>
                      </div>
                      <span className="text-[11px] text-ink-muted tabular-nums">
                        {formatDatePtBr(post.createdAt)}
                      </span>
                    </div>
                    <p className="text-sm leading-relaxed text-ink">{post.content}</p>
                    <div className="flex items-center justify-between border-t border-line pt-2">
                      <span className="text-[11px] uppercase tracking-wide text-ink-secondary">
                        {post.category}
                      </span>
                      <Button type="button" variant="ghost" size="sm" disabled={cheering.includes(post.id)} onClick={() => handleCheer(post)} className="text-brand-ink!">
<ThumbsUp className="h-4 w-4" strokeWidth={ICON_STROKE} aria-hidden="true" />
                        Aplaudir ({post.cheersCount})
                      </Button>
                    </div>
                  </Card>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
