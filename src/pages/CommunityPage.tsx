import { useEffect, useState, type FormEvent } from 'react';
import { Flame, MessageSquarePlus, Plus, ThumbsUp, Trophy, Users, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../components/ToastProvider';
import { dataService } from '../services/dataService';
import type { CommunityChallenge, CommunityPost, Student } from '../types/domain';
import { Button, Field, formatDatePtBr, StatusBadge, TextInput } from '../components/ui';

export function CommunityPage() {
  const { user } = useAuth();
  const toast = useToast();
  const isTrainer = user?.role === 'personal';

  const [posts, setPosts] = useState<CommunityPost[]>([]);
  const [challenges, setChallenges] = useState<CommunityChallenge[]>([]);
  const [studentSelf, setStudentSelf] = useState<Student | null>(null);
  const [migrationWarning, setMigrationWarning] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  // Novo post
  const [postCategory, setPostCategory] = useState<CommunityPost['category']>(
    isTrainer ? 'aviso' : 'treino'
  );
  const [postContent, setPostContent] = useState('');
  const [posting, setPosting] = useState(false);

  // Novo desafio (Personal)
  const [showChallengeForm, setShowChallengeForm] = useState(false);
  const [chTitle, setChTitle] = useState('');
  const [chDesc, setChDesc] = useState('');
  const [chMetric, setChMetric] = useState<'treinos' | 'volume_kg'>('treinos');
  const [chTarget, setChTarget] = useState(12);
  const [chEndsAt, setChEndsAt] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 30);
    return d.toISOString().slice(0, 10);
  });
  const [savingChallenge, setSavingChallenge] = useState(false);

  const load = async () => {
    if (!user) return;
    setLoading(true);
    setMigrationWarning(null);
    try {
      const [pList, cList, stList] = await Promise.all([
        dataService.listCommunityPosts(),
        dataService.listChallenges(),
        user.role === 'aluno' ? dataService.listStudents(user) : Promise.resolve([]),
      ]);
      setPosts(pList);
      setChallenges(cList);
      setStudentSelf(stList[0] ?? null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao carregar comunidade.';
      if (msg.includes('004_priority_medium_features.sql')) {
        setMigrationWarning(msg);
      } else {
        toast.error('Erro na comunidade', msg);
      }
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
    const next = post.cheersCount + 1;
    setPosts((prev) => prev.map((p) => (p.id === post.id ? { ...p, cheersCount: next } : p)));
    try {
      await dataService.cheerCommunityPost(post.id, next);
    } catch {
      // ignora erro silencioso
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
        startsAt: new Date().toISOString().slice(0, 10),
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

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#16181C] sm:text-3xl">
            Comunidade e Desafios
          </h1>
          <p className="mt-1 text-sm text-[#4a5058]">
            Espaço privado da turma: compartilhe conquistas de treino, receba avisos do personal e
            participe de desafios coletivos.
          </p>
        </div>

        {isTrainer && !migrationWarning && (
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

      {migrationWarning && (
        <div
          role="alert"
          className="rounded-xl border border-[#f2d6a6] bg-[#fef4e4] p-4 text-sm text-[#9A5B00]"
        >
          <p className="font-semibold">Ação pendente no banco Supabase</p>
          <p className="mt-1 text-xs">{migrationWarning}</p>
        </div>
      )}

      {/* Formulário de Novo Desafio (Personal) */}
      {isTrainer && showChallengeForm && !migrationWarning && (
        <form
          onSubmit={handleCreateChallenge}
          className="rounded-xl border border-[#c3cbc6] bg-white p-5 space-y-4"
        >
          <h2 className="font-display text-lg font-bold text-[#16181C]">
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
              <select
                id="ch-metric"
                value={chMetric}
                onChange={(e) => setChMetric(e.target.value as 'treinos' | 'volume_kg')}
                className="min-h-11 w-full rounded-lg border border-[#c3cbc6] bg-white px-3 py-2 text-sm text-[#16181C]"
              >
                <option value="treinos">Quantidade de treinos</option>
                <option value="volume_kg">Volume total (kg)</option>
              </select>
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
        </form>
      )}

      {!migrationWarning && !loading && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Coluna Esquerda: Grupos de Desafios */}
          <section className="space-y-4 lg:col-span-5">
            <h2 className="font-display text-lg font-bold text-[#16181C]">
              Desafios ativos ({challenges.length})
            </h2>
            {challenges.length === 0 ? (
              <div className="rounded-xl border border-[#dce1de] bg-white p-6 text-center text-xs text-[#4a5058]">
                <Trophy className="mx-auto h-6 w-6 text-[#646c75]" aria-hidden="true" />
                <p className="mt-2 font-semibold text-[#16181C]">Nenhum desafio ativo ainda</p>
                <p className="mt-1">
                  {isTrainer
                    ? 'Clique em "Novo desafio" para engajar seus alunos em metas coletivas.'
                    : 'Quando seu personal lançar um desafio da turma, você poderá participar aqui.'}
                </p>
              </div>
            ) : (
              challenges.map((ch) => {
                const joined = Boolean(
                  studentSelf && ch.participantStudentIds.includes(studentSelf.id)
                );
                return (
                  <article
                    key={ch.id}
                    className="rounded-xl border border-[#dce1de] bg-white p-5 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="font-display text-base font-bold text-[#16181C]">
                          {ch.title}
                        </h3>
                        <p className="mt-0.5 text-xs text-[#4a5058]">{ch.description}</p>
                      </div>
                      <StatusBadge tone="brand">
                        <Flame className="h-3 w-3" aria-hidden="true" />
                        Meta: {ch.targetValue.toLocaleString('pt-BR')}{' '}
                        {ch.metric === 'treinos' ? 'treinos' : 'kg'}
                      </StatusBadge>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#eef1f0] pt-3 text-xs text-[#4a5058]">
                      <span className="inline-flex items-center gap-1.5">
                        <Users className="h-3.5 w-3.5 text-[#0E7482]" aria-hidden="true" />
                        {ch.participantStudentIds.length} participante(s) · Até{' '}
                        {formatDatePtBr(ch.endsAt)}
                      </span>
                      {!isTrainer && (
                        <Button
                          type="button"
                          variant={joined ? 'secondary' : 'dark'}
                          disabled={joined}
                          onClick={() => handleJoinChallenge(ch.id)}
                          className="min-h-9 px-3 text-xs"
                        >
                          {joined ? 'Participando' : 'Participar'}
                        </Button>
                      )}
                    </div>
                  </article>
                );
              })
            )}
          </section>

          {/* Coluna Direita: Feed Social da Turma */}
          <section className="space-y-4 lg:col-span-7">
            <h2 className="font-display text-lg font-bold text-[#16181C]">Feed da turma</h2>

            <form
              onSubmit={handlePublishPost}
              className="rounded-xl border border-[#dce1de] bg-white p-4 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#16181C]">Nova publicação</span>
                <select
                  aria-label="Categoria da publicação"
                  value={postCategory}
                  onChange={(e) => setPostCategory(e.target.value as CommunityPost['category'])}
                  className="min-h-8 rounded-md border border-[#c3cbc6] bg-white px-2.5 text-xs text-[#16181C]"
                >
                  <option value="treino">Treino concluído</option>
                  <option value="conquista">Conquista / Recorde</option>
                  <option value="aviso">Aviso do personal</option>
                  <option value="desafio">Desafio</option>
                </select>
              </div>
              <textarea
                rows={2}
                required
                value={postContent}
                onChange={(e) => setPostContent(e.target.value)}
                placeholder={
                  isTrainer
                    ? 'Compartilhe um aviso, dica de execução ou recado motivacional com seus alunos...'
                    : 'Conte como foi seu treino de hoje ou compartilhe uma conquista com a turma...'
                }
                className="w-full rounded-lg border border-[#c3cbc6] bg-white px-3 py-2 text-sm text-[#16181C] focus:border-[#0E7482] focus:outline-none"
              />
              <div className="flex justify-end">
                <Button type="submit" variant="primary" disabled={posting} className="min-h-10 text-xs">
                  <MessageSquarePlus className="h-4 w-4" aria-hidden="true" />
                  {posting ? 'Publicando...' : 'Publicar no feed'}
                </Button>
              </div>
            </form>

            {posts.length === 0 ? (
              <div className="rounded-xl border border-[#dce1de] bg-white p-8 text-center text-xs text-[#4a5058]">
                Nenhuma publicação ainda. Seja o primeiro a movimentar a turma!
              </div>
            ) : (
              <div className="space-y-3">
                {posts.map((post) => (
                  <article
                    key={post.id}
                    className="rounded-xl border border-[#dce1de] bg-white p-4 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-display text-sm font-bold text-[#16181C]">
                          {post.authorName}
                        </span>
                        <StatusBadge tone={post.authorRole === 'personal' ? 'brand' : 'neutral'}>
                          {post.authorRole === 'personal' ? 'Personal' : 'Aluno'}
                        </StatusBadge>
                      </div>
                      <span className="text-[11px] text-[#646c75] tabular-nums">
                        {formatDatePtBr(post.createdAt)}
                      </span>
                    </div>
                    <p className="text-sm leading-relaxed text-[#16181C]">{post.content}</p>
                    <div className="flex items-center justify-between border-t border-[#eef1f0] pt-2">
                      <span className="text-[11px] uppercase tracking-wide text-[#4a5058]">
                        {post.category}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCheer(post)}
                        className="inline-flex min-h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium text-[#0E7482] hover:bg-[#e6f7f9]"
                      >
                        <ThumbsUp className="h-3.5 w-3.5" aria-hidden="true" />
                        Aplaudir ({post.cheersCount})
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
