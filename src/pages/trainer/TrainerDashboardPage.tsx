import { FeedbackInbox } from '../../components/trainer/home/FeedbackInbox';
import { monthlyRetention } from '../../domain/trainingProgress';
import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  CreditCard,
  Dumbbell,
  Inbox,
  Mail,
  Radio,
  ShieldAlert,
  TrendingUp,
  UserCheck,
  UserPlus,
  Users,
  Wallet,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { buildDailyCheckinFeed } from '../../domain/checkinStats';
import {
  dataService,
  isTrainerOnboardingDoneHere,
  rememberTrainerOnboardingDone,
} from '../../services/dataService';
import type {
  Exercise,
  PhysicalAssessment,
  Student,
  StudentPayment,
  TrainingRequest,
  WorkoutCheckin,
  WorkoutPlan,
} from '../../types/domain';
import { EmptyStudentState } from '../../components/EmptyStudentState';
import { TrainerOnboardingWizard } from '../../components/TrainerOnboardingWizard';
import { isOwnerExempt } from '../../lib/ownerBypass';
import {
  Avatar,
  Button,
  Card,
  CardHeader,
  daysUntil,
  EmptyState,
  ErrorState,
  formatDatePtBr,
  ICON_STROKE,
  Skeleton,
  StatusBadge,
} from '../../components/ui';
import { HomeSummaryCard } from '../../components/trainer/home/HomeSummaryCard';
import { InlineEmpty } from '../../components/trainer/home/InlineEmpty';
import { AttentionList } from '../../components/trainer/home/AttentionList';
import { buildAttentionItems, buildWeekCounts } from '../../components/trainer/home/attention';
import { addDaysToIsoDate, currentMonthIsoLocal, todayIsoLocal } from '../../lib/dates';
import { formatConsultoriaWhen } from '../../domain/consultoria';
import type { Consultoria } from '../../types/domain';

export function TrainerDashboardPage() {
  const { user, refreshSession } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const forceOnboarding = searchParams.get('onboarding') === '1';
  const [onboardingDismissed, setOnboardingDismissed] = useState(false);
  const [students, setStudents] = useState<Student[]>([]);
  const [plans, setPlans] = useState<WorkoutPlan[]>([]);
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [checkins, setCheckins] = useState<WorkoutCheckin[]>([]);
  const [assessments, setAssessments] = useState<PhysicalAssessment[]>([]);
  const [payments, setPayments] = useState<StudentPayment[]>([]);
  const [requests, setRequests] = useState<TrainingRequest[]>([]);
  const [consultorias, setConsultorias] = useState<Consultoria[]>([]);
  const [feedStudentFilter, setFeedStudentFilter] = useState<string>('todos');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!user) return;
    let active = true;
    const loadAll = () =>
      Promise.all([
        dataService.listStudents(user),
        dataService.listWorkoutPlans(user),
        dataService.listExercises(user),
        dataService.listCheckins(user),
        dataService.listAssessments(user),
        dataService.listPayments(user).catch(() => [] as StudentPayment[]),
        dataService.listTrainingRequests(user).catch(() => [] as TrainingRequest[]),
        dataService.listConsultorias(user).catch(() => [] as Consultoria[]),
      ])
        .then(([st, pl, ex, ch, as, pay, reqs, cons]) => {
          if (!active) return;
          setStudents(st);
          setPlans(pl);
          setExercises(ex);
          setCheckins(ch);
          setAssessments(as);
          setPayments(pay);
          setRequests(reqs);
          setConsultorias(cons);
        })
        .catch(() => {
          if (active) setLoadError(true);
        })
        .finally(() => {
          if (active) setLoading(false);
        });

    setLoadError(false);
    loadAll();
    const unsubscribe = dataService.subscribeCheckinsRealtime(() => {
      if (active) {
        dataService.listCheckins(user).then((ch) => {
          if (active) setCheckins(ch);
        });
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [user, reloadKey]);

  const activeStudents = students.filter((s) => s.status === 'ativo');
  const dueAssessments = students
    .map((s) => ({ student: s, days: daysUntil(s.nextAssessmentDue) }))
    .filter((item) => item.days !== null && item.days <= 14)
    .sort((a, b) => (a.days ?? 999) - (b.days ?? 999));

  const pendingLgpd = students.filter((s) => !s.lgpdHealthConsent);
  const pendingInvites = students.filter((s) => s.inviteStatus === 'pendente' || !s.userId);
  const pendingRequests = requests.filter((r) => r.status === 'pendente');
  const newlyOnboardedWithoutPlan = students.filter(
    (s) => s.onboardingCompleted && !plans.some((p) => p.studentId === s.id && p.active)
  );

  const currentMonth = currentMonthIsoLocal();
  const monthPaidCents = payments
    .filter((p) => p.status === 'pago' && p.referenceMonth === currentMonth)
    .reduce((acc, p) => acc + p.amountCents, 0);
  const overdueCount = payments.filter((p) => p.status === 'atrasado').length;
  const monthWorkoutDays = new Set(
    checkins
      .filter((c) => c.completed && c.performedDate.startsWith(currentMonth))
      .map((c) => `${c.studentId}::${c.performedDate}`)
  ).size;
  const retentionPercent =
    students.length > 0 ? Math.round((activeStudents.length / students.length) * 100) : 0;

  const retention = monthlyRetention(checkins, currentMonth, students.map((s) => s.id));
  const today = todayIsoLocal();
  const todayConsultorias = consultorias
    .filter(
      (c) =>
        (c.status === 'confirmada' || c.status === 'solicitada') &&
        todayIsoLocal(new Date(c.dataHora)) === today
    )
    .sort((a, b) => a.dataHora.localeCompare(b.dataHora));
  const pendingConsultorias = consultorias.filter((c) => c.status === 'solicitada');
  const trainedTodayIds = new Set(
    checkins.filter((c) => c.completed && c.performedDate === today).map((c) => c.studentId)
  );
  const trainedToday = activeStudents.filter((s) => trainedTodayIds.has(s.id));
  const notTrainedToday = activeStudents.filter((s) => !trainedTodayIds.has(s.id));
  const weekLimit = addDaysToIsoDate(today, 7);
  const duePayments = payments
    .filter(
      (p) =>
        p.status !== 'pago' &&
        (p.status === 'atrasado' || p.dueDate < today || p.dueDate <= weekLimit)
    )
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const studentName = (id: string) => students.find((s) => s.id === id)?.fullName ?? 'Aluno';
  const todayLabel = new Date().toLocaleDateString('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    weekday: 'long',
    day: '2-digit',
    month: 'long',
  });

  const dailyFeed = useMemo(() => {
    const all = buildDailyCheckinFeed({ checkins, students, plans, exercises });
    if (feedStudentFilter === 'todos') return all.slice(0, 8);
    return all.filter((entry) => entry.studentId === feedStudentFilter).slice(0, 8);
  }, [checkins, students, plans, exercises, feedStudentFilter]);

  if (loading) {
    return (
      <div className="space-y-4" role="status" aria-live="polite">
        <span className="sr-only">Carregando painel</span>
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-44" />
        <Skeleton className="h-20" />
        <Skeleton className="h-56" />
      </div>
    );
  }

  if (loadError) {
    return (
      <ErrorState
        title="Não foi possível carregar o painel."
        description="Confira a conexão e tente de novo."
        onRetry={() => {
          setLoading(true);
          setReloadKey((k) => k + 1);
        }}
      />
    );
  }

  if (
    user &&
    user.role === 'personal' &&
    // Configuração inicial só para quem nunca concluiu nem pulou (perfil OU marca neste aparelho)
    ((!onboardingDismissed &&
      (forceOnboarding ||
        (!user.trainerOnboardingCompleted && !isTrainerOnboardingDoneHere(user.id)))) ||
      // Personal sem CPF (cadastro anterior à migração 009) precisa registrar antes de seguir
      (user.cpfRegistered === false && !isOwnerExempt(user)))
  ) {
    return (
      <TrainerOnboardingWizard
        user={user}
        onFinished={async () => {
          rememberTrainerOnboardingDone(user.id);
          setOnboardingDismissed(true);
          if (forceOnboarding) setSearchParams({});
          await refreshSession();
        }}
      />
    );
  }

  const hourSp = Number(
    new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', hour12: false })
  );
  const greeting = hourSp < 12 ? 'Bom dia' : hourSp < 18 ? 'Boa tarde' : 'Boa noite';
  const firstName = (user?.fullName ?? '').trim().split(/\s+/)[0];
  const weekCounts = buildWeekCounts(checkins, today);
  const attentionItems = buildAttentionItems({ students, checkins, payments, consultorias, today });

  return (
    <div className="foc-enter space-y-6">
      <header className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
            Painel do Personal
          </h2>
          <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">
            {greeting}
            {firstName ? `, ${firstName}` : ''}
          </h1>
          <p className="mt-1 text-sm text-ink-muted first-letter:uppercase">{todayLabel}</p>
        </div>
        {/* No celular o avatar já está no topo da tela */}
        <span className="hidden md:block">
          <Avatar name={user?.fullName ?? ''} src={user?.avatarUrl} size="lg" />
        </span>
      </header>

      {activeStudents.length === 0 && students.length === 0 ? (
        <Card as="section" aria-label="Primeiros passos" className="p-5">
          <EmptyState
            icon={UserPlus}
            title="Cadastre seu primeiro aluno"
            description="Nome e WhatsApp bastam. Depois é só montar o treino."
            action={
              <Link to="/app/personal/alunos?novo=1">
                <Button variant="primary" size="lg">
                  + Aluno
                </Button>
              </Link>
            }
          />
        </Card>
      ) : (
        <>
          <HomeSummaryCard
            trained={trainedToday.length}
            total={activeStudents.length}
            week={weekCounts}
          />

          <Link
            to="/app/personal/alunos?novo=1"
            className="flex min-h-14 items-center justify-between gap-4 rounded-card bg-brand-ink px-5 py-3 text-white shadow-raised transition-colors hover:bg-brand-ink-hover focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
          >
            <span className="flex items-center gap-3">
              <UserPlus className="h-5 w-5" strokeWidth={ICON_STROKE} aria-hidden="true" />
              <span>
                <span className="block text-base font-bold">Novo aluno</span>
                <span className="block text-xs text-white/80">Cadastre em segundos: nome e WhatsApp</span>
              </span>
            </span>
            <span className="shrink-0 whitespace-nowrap text-base font-bold">+ Aluno</span>
          </Link>

          <Card as="section" className="p-4" aria-label="Alunos e retenção">
            <dl className="grid grid-cols-3 gap-3">
              <div><dt className="text-xs text-ink-muted">Ativos</dt><dd className="text-xl font-bold tabular-nums">{activeStudents.length}</dd></div>
              <div><dt className="text-xs text-ink-muted">Inativos</dt><dd className="text-xl font-bold tabular-nums">{students.length - activeStudents.length}</dd></div>
              <div><dt className="text-xs text-ink-muted">Retenção de treino</dt><dd className="text-xl font-bold tabular-nums">{retention.percent === null ? '—' : `${retention.percent}%`}</dd></div>
            </dl>
            <p className="mt-3 text-xs text-ink-muted">{retention.cohort ? `${retention.returned} de ${retention.cohort} alunos que treinaram no mês passado já voltaram neste mês.` : 'Retenção disponível após haver treinos no mês anterior.'}</p>
          </Card>
          <FeedbackInbox checkins={checkins} students={students} />
          <AttentionList items={attentionItems} />
        </>
      )}

      {(pendingRequests.length > 0 || pendingConsultorias.length > 0) && (
        <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm font-semibold text-brand-ink">
          {pendingRequests.length > 0 && (
            <Link to="/app/personal/alunos?aba=solicitacoes" className="hover:underline">
              {pendingRequests.length} {pendingRequests.length === 1 ? 'solicitação de aluno aguardando' : 'solicitações de alunos aguardando'}
            </Link>
          )}
          {pendingConsultorias.length > 0 && (
            <Link to="/app/personal/consultorias" className="hover:underline">
              {pendingConsultorias.length} {pendingConsultorias.length === 1 ? 'consultoria' : 'consultorias'} para responder
            </Link>
          )}
        </p>
      )}

      <Card as="section" aria-label="Consultorias de hoje" className="p-5">
        <CardHeader
          icon={CalendarClock}
          title="Consultorias de hoje"
          action={
            <Link
              to="/app/personal/consultorias"
              className="inline-flex min-h-11 items-center text-xs font-semibold text-brand-ink hover:underline"
            >
              Ver consultorias
            </Link>
          }
        />
        {todayConsultorias.length === 0 ? (
          <div className="mt-3">
            <InlineEmpty icon={CalendarClock}>Nenhuma consultoria hoje.</InlineEmpty>
          </div>
        ) : (
          <ul className="mt-3 divide-y divide-line">
            {todayConsultorias.map((c) => (
              <li
                key={c.id}
                className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm"
              >
                <span className="flex items-center gap-3 font-semibold text-ink">
                  <Avatar name={c.alunoNome} />
                  {c.alunoNome}
                </span>
                <span className="flex items-center gap-2 tabular-nums text-ink-secondary">
                  {formatConsultoriaWhen(c.dataHora)}
                  <StatusBadge tone={c.status === 'confirmada' ? 'success' : 'warning'}>
                    {c.status === 'confirmada' ? 'Confirmada' : 'Pendente'}
                  </StatusBadge>
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <details className="group rounded-card border border-border bg-surface">
        <summary className="flex min-h-12 cursor-pointer items-center justify-between gap-2 px-5 py-3 font-display text-base font-bold text-ink">
          Ver tudo
          <ArrowRight
            className="h-4 w-4 transition-transform group-open:rotate-90"
            aria-hidden="true"
          />
        </summary>
        <div className="space-y-8 border-t border-line p-5">
          <section aria-label="Treinos de hoje" className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Card className="p-5">
              <CardHeader icon={CheckCircle2} title={`Treinou hoje (${trainedToday.length})`} />
              {trainedToday.length === 0 ? (
                <EmptyState compact icon={Dumbbell} title="Ninguém treinou ainda hoje." />
              ) : (
                <ul className="mt-3 space-y-2 text-sm text-ink">
                  {trainedToday.map((s) => (
                    <li key={s.id} className="flex items-center gap-3">
                      <Avatar name={s.fullName} />
                      <span className="flex-1">{s.fullName}</span>
                      <CheckCircle2 className="h-4 w-4 text-success" aria-hidden="true" />
                    </li>
                  ))}
                </ul>
              )}
            </Card>
            <Card className="p-5">
              <CardHeader icon={Clock} title={`Não treinou hoje (${notTrainedToday.length})`} />
              {notTrainedToday.length === 0 ? (
                <EmptyState
                  compact
                  icon={activeStudents.length === 0 ? Users : CheckCircle2}
                  title={
                    activeStudents.length === 0
                      ? 'Nenhum aluno ativo ainda. Toque em + Aluno para cadastrar.'
                      : 'Todos os alunos ativos já treinaram.'
                  }
                />
              ) : (
                <ul className="mt-3 space-y-2 text-sm text-ink">
                  {notTrainedToday.map((s) => (
                    <li key={s.id} className="flex items-center gap-3">
                      <Avatar name={s.fullName} />
                      {s.fullName}
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </section>

          <Card as="section" aria-label="Mensalidades" className="p-5">
            <CardHeader
              icon={Wallet}
              title="Mensalidades vencendo ou vencidas"
              action={
                <Link
                  to="/app/personal/pagamentos"
                  className="inline-flex min-h-11 items-center text-xs font-semibold text-brand-ink hover:underline"
                >
                  Ver pagamentos
                </Link>
              }
            />
            {duePayments.length === 0 ? (
              <EmptyState compact icon={Wallet} title="Nada vencendo nos próximos 7 dias." />
            ) : (
              <ul className="mt-3 divide-y divide-line">
                {duePayments.map((p) => {
                  const overdue = p.status === 'atrasado' || p.dueDate < today;
                  return (
                    <li
                      key={p.id}
                      className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm"
                    >
                      <span className="flex items-center gap-3 font-semibold text-ink">
                        <Avatar name={studentName(p.studentId)} />
                        {studentName(p.studentId)}
                      </span>
                      <span className="flex items-center gap-2 tabular-nums text-ink-secondary">
                        {(p.amountCents / 100).toLocaleString('pt-BR', {
                          style: 'currency',
                          currency: 'BRL',
                        })}{' '}
                        · {formatDatePtBr(p.dueDate)}
                        <StatusBadge tone={overdue ? 'danger' : 'warning'}>
                          {overdue ? 'Vencida' : 'Vence em breve'}
                        </StatusBadge>
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>

          <div className="flex flex-wrap gap-2">
            <Link to="/app/personal/treinos">
              <Button variant="secondary">
                <Dumbbell className="h-4 w-4" aria-hidden="true" />
                Montar treino
              </Button>
            </Link>
            <Link to="/app/personal/avaliacoes">
              <Button variant="dark">
                <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
                Nova avaliação
              </Button>
            </Link>
          </div>

          {/* Alertas de Solicitações de Novos Alunos e Convites Pendentes */}
          {(pendingRequests.length > 0 || pendingInvites.length > 0) && (
            <section
              aria-label="Ações de entrada de alunos"
              className="grid grid-cols-1 gap-3 md:grid-cols-2"
            >
              {pendingRequests.length > 0 && (
                <Link
                  to="/app/personal/alunos?aba=solicitacoes"
                  className="flex items-center justify-between gap-3 rounded-card border border-brand-line bg-brand-soft p-4 transition-colors hover:border-brand-ink"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Inbox className="h-5 w-5 shrink-0 text-brand-ink" aria-hidden="true" />
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-ink">
                        {pendingRequests.length}{' '}
                        {pendingRequests.length === 1
                          ? 'nova solicitação de aluno'
                          : 'novas solicitações de alunos'}
                      </p>
                      <p className="text-xs text-ink-secondary">
                        Revise os pedidos de &quot;Quero treinar com ele&quot; para aprovar e enviar
                        convite.
                      </p>
                    </div>
                  </div>
                  <ArrowRight className="h-4 w-4 shrink-0 text-brand-ink" aria-hidden="true" />
                </Link>
              )}

              {pendingInvites.length > 0 && (
                <Link
                  to="/app/personal/alunos?aba=convites"
                  className="flex items-center justify-between gap-3 rounded-card border border-warning-line bg-warning-soft p-4 transition-colors hover:border-warning"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Mail className="h-5 w-5 shrink-0 text-warning" aria-hidden="true" />
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-ink">
                        {pendingInvites.length}{' '}
                        {pendingInvites.length === 1
                          ? 'convite pendente de aceitação'
                          : 'convites pendentes de aceitação'}
                      </p>
                      <p className="text-xs text-ink-secondary">
                        Reenvie o e-mail ou compartilhe o link/QR Code no WhatsApp.
                      </p>
                    </div>
                  </div>
                  <ArrowRight className="h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
                </Link>
              )}
            </section>
          )}

          {/* Novos alunos com onboarding concluído (prontos para 1º treino e 1ª avaliação) */}
          {newlyOnboardedWithoutPlan.length > 0 && (
            <section
              aria-label="Novos alunos prontos para prescrição inicial"
              className="rounded-card border border-brand-line bg-surface p-5 space-y-3"
            >
              <div className="flex items-center gap-2">
                <UserCheck className="h-5 w-5 text-brand-ink" aria-hidden="true" />
                <div>
                  <h2 className="font-display text-base font-bold text-ink">
                    Novos alunos prontos para o 1º treino e 1ª avaliação
                  </h2>
                  <p className="text-xs text-ink-secondary">
                    Estes alunos finalizaram o onboarding (rotina, experiência, PAR-Q e LGPD).
                  </p>
                </div>
              </div>

              <div className="divide-y divide-line">
                {newlyOnboardedWithoutPlan.map((st) => (
                  <div
                    key={st.id}
                    className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="space-y-1">
                      <p className="text-sm font-bold text-ink">{st.fullName}</p>
                      <p className="text-xs text-ink-secondary">
                        Objetivo: <strong>{st.goal}</strong>
                        {st.onboardingData && (
                          <>
                            {' · '}
                            {st.onboardingData.experienceLevel ?? 'Nível não informado'} ·{' '}
                            {st.onboardingData.availableDays.join(', ')} (
                            {st.onboardingData.preferredTime ?? 'turno não informado'}) ·{' '}
                            {st.onboardingData.trainingLocation ?? 'local não informado'}
                          </>
                        )}
                      </p>
                      {st.onboardingData?.injuries && (
                        <p className="text-xs font-medium text-warning">
                          Atenção PAR-Q/Lesões: {st.onboardingData.injuries}
                        </p>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-2 shrink-0">
                      <Link to={`/app/personal/treinos?aluno=${st.id}`}>
                        <Button variant="primary" className="min-h-9 px-3 text-xs">
                          <Dumbbell className="h-3.5 w-3.5" aria-hidden="true" />
                          Prescrever 1º treino
                        </Button>
                      </Link>
                      <Link to={`/app/personal/avaliacoes?aluno=${st.id}`}>
                        <Button variant="secondary" className="min-h-9 px-3 text-xs">
                          <ClipboardCheck className="h-3.5 w-3.5" aria-hidden="true" />
                          1ª avaliação
                        </Button>
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Faixa de indicadores do negócio e operação */}
          <section
            aria-label="Indicadores do negócio e operação"
            className="grid grid-cols-2 gap-3 lg:grid-cols-5"
          >
            <div className="rounded-card border border-border bg-surface p-4">
              <div className="flex items-center justify-between text-xs font-medium text-ink-secondary">
                <span>Alunos ativos</span>
                <Users className="h-4 w-4 text-brand-ink" aria-hidden="true" />
              </div>
              <p className="mt-2 font-display text-2xl font-bold text-ink tabular-nums">
                {activeStudents.length}{' '}
                <span className="text-sm font-normal text-ink-secondary">/ {students.length}</span>
              </p>
              {students.length > 0 && (
                <p className="mt-0.5 text-[11px] text-ink-secondary tabular-nums">
                  {retentionPercent}% ativos
                </p>
              )}
            </div>

            <div className="rounded-card border border-border bg-surface p-4">
              <div className="flex items-center justify-between text-xs font-medium text-ink-secondary">
                <span>Treinos no mês</span>
                <CheckCircle2 className="h-4 w-4 text-success" aria-hidden="true" />
              </div>
              <p className="mt-2 font-display text-2xl font-bold text-ink tabular-nums">
                {monthWorkoutDays}
              </p>
              <p className="mt-0.5 text-[11px] text-ink-secondary tabular-nums">
                {(() => { const n = plans.filter((p) => p.active).length; return `${n} ${n === 1 ? 'ficha ativa' : 'fichas ativas'}`; })()}
              </p>
            </div>

            <Link
              to="/app/personal/pagamentos"
              className="rounded-card border border-border bg-surface p-4 transition-colors hover:border-brand-ink"
            >
              <div className="flex items-center justify-between text-xs font-medium text-ink-secondary">
                <span>Receita no mês</span>
                <CreditCard className="h-4 w-4 text-success" aria-hidden="true" />
              </div>
              <p className="mt-2 font-display text-xl font-bold text-success tabular-nums">
                {(monthPaidCents / 100).toLocaleString('pt-BR', {
                  style: 'currency',
                  currency: 'BRL',
                })}
              </p>
              <p className="mt-0.5 text-[11px] text-ink-secondary tabular-nums">
                {overdueCount > 0 ? `${overdueCount} ${overdueCount === 1 ? 'inadimplente' : 'inadimplentes'}` : 'Sem inadimplência'}
              </p>
            </Link>

            <div className="rounded-card border border-border bg-surface p-4">
              <div className="flex items-center justify-between text-xs font-medium text-ink-secondary">
                <span>Avaliações a vencer</span>
                <CalendarClock className="h-4 w-4 text-warning" aria-hidden="true" />
              </div>
              <p className="mt-2 font-display text-2xl font-bold text-ink tabular-nums">
                {dueAssessments.length}
              </p>
              <p className="mt-0.5 text-[11px] text-ink-secondary">Próximos 14 dias</p>
            </div>

            <div className="rounded-card border border-border bg-surface p-4 col-span-2 lg:col-span-1">
              <div className="flex items-center justify-between text-xs font-medium text-ink-secondary">
                <span>Check-ins totais</span>
                <Dumbbell className="h-4 w-4 text-brand-ink" aria-hidden="true" />
              </div>
              <p className="mt-2 font-display text-2xl font-bold text-ink tabular-nums">
                {checkins.filter((c) => c.completed).length}
              </p>
              <p className="mt-0.5 text-[11px] text-ink-secondary">Exercícios concluídos</p>
            </div>
          </section>

          {students.length === 0 ? (
            <EmptyStudentState
              title="Comece cadastrando seu primeiro aluno"
              description="Após cadastrar um aluno, você poderá montar treinos com animações, receber os check-ins diários feitos na academia e emitir avaliações físicas em PDF."
              actionLabel="Cadastrar primeiro aluno"
            />
          ) : (
            <>
              {/* Diário de Check-ins na Academia (O que o aluno fez no dia e quanto evoluiu) */}
              <section className="rounded-card border border-border bg-surface p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-display text-lg font-bold text-ink">
                        Check-ins na academia e evolução diária
                      </h2>
                      <StatusBadge tone="brand">
                        <Radio className="h-3 w-3" aria-hidden="true" />
                        Tempo real
                      </StatusBadge>
                    </div>
                    <p className="text-xs text-ink-secondary">
                      Acompanhe ao vivo o treino, duração, exercícios, séries, cargas e evolução de
                      cada aluno por dia.
                    </p>
                  </div>
                  <select
                    aria-label="Filtrar check-ins por aluno"
                    value={feedStudentFilter}
                    onChange={(e) => setFeedStudentFilter(e.target.value)}
                    className="min-h-10 rounded-control border border-border-strong bg-surface px-3 py-1.5 text-xs font-medium text-ink"
                  >
                    <option value="todos">Todos os alunos</option>
                    {students.map((st) => (
                      <option key={st.id} value={st.id}>
                        {st.fullName}
                      </option>
                    ))}
                  </select>
                </div>

                {dailyFeed.length === 0 ? (
                  <p className="py-6 text-sm text-ink-secondary">
                    Nenhum check-in concluído ainda. Quando o aluno marcar exercícios na academia, o
                    detalhamento completo do dia e a evolução de cargas aparecerão aqui.
                  </p>
                ) : (
                  <div className="space-y-4">
                    {dailyFeed.map((entry) => (
                      <article
                        key={entry.key}
                        className="rounded-control border border-border bg-canvas p-4 space-y-3"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <p className="font-display text-base font-bold text-ink">
                              {entry.studentName} ·{' '}
                              <span className="font-normal text-ink-secondary">
                                {formatDatePtBr(entry.performedDate)}
                              </span>
                            </p>
                            <p className="text-xs text-ink-secondary">{entry.workoutLabel}</p>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 tabular-nums">
                            {entry.durationMinutes > 0 && (
                              <StatusBadge tone="neutral">
                                <Clock className="h-3 w-3" aria-hidden="true" />
                                {entry.durationMinutes} min
                              </StatusBadge>
                            )}
                            <StatusBadge tone="neutral">
                              {entry.totalExercises} exerc. · {entry.totalSets} séries
                            </StatusBadge>
                            {entry.totalVolumeKg > 0 && (
                              <StatusBadge tone="brand">
                                {entry.totalVolumeKg.toLocaleString('pt-BR')} kg
                              </StatusBadge>
                            )}
                          </div>
                        </div>

                        {entry.highlights.length > 0 && (
                          <div className="flex flex-wrap gap-2">
                            {entry.highlights.map((h) => (
                              <span
                                key={h.exerciseName}
                                className="inline-flex items-center gap-1 rounded-md border border-success-line bg-success-soft px-2.5 py-1 text-xs font-semibold text-success tabular-nums"
                              >
                                <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" />+
                                {h.deltaKg} kg em {h.exerciseName} ({h.loadKg} kg)
                              </span>
                            ))}
                          </div>
                        )}

                        <ul className="divide-y divide-line rounded-md border border-border bg-surface">
                          {entry.items.map((item) => (
                            <li
                              key={item.id}
                              className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
                            >
                              <div className="min-w-0">
                                <p className="font-semibold text-ink">{item.exerciseName}</p>
                                {item.studentNote && (
                                  <p className="text-ink-secondary italic">Nota: {item.studentNote}</p>
                                )}
                              </div>
                              <div className="flex flex-wrap items-center gap-2 tabular-nums">
                                <span className="font-medium text-ink">
                                  {item.actualReps}
                                  {item.actualLoadKg > 0 ? ` · ${item.actualLoadKg} kg` : ''}
                                </span>
                                {item.rpe && (
                                  <span className="rounded bg-surface-subtle px-1.5 py-0.5 text-[11px] text-ink-secondary">
                                    RPE {item.rpe}
                                  </span>
                                )}
                                {item.progress.deltaKg !== null && item.progress.deltaKg !== 0 && (
                                  <span
                                    className={`font-semibold ${
                                      item.progress.deltaKg > 0
                                        ? 'text-success'
                                        : 'text-warning'
                                    }`}
                                  >
                                    {item.progress.deltaKg > 0 ? '+' : ''}
                                    {item.progress.deltaKg} kg
                                    {item.progress.deltaPercent !== null
                                      ? ` (${item.progress.deltaPercent > 0 ? '+' : ''}${item.progress.deltaPercent}%)`
                                      : ''}
                                  </span>
                                )}
                              </div>
                            </li>
                          ))}
                        </ul>
                      </article>
                    ))}
                  </div>
                )}
              </section>

              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                {/* Próximas avaliações a vencer */}
                <section className="rounded-card border border-border bg-surface p-5 lg:col-span-6">
                  <div className="flex items-center justify-between gap-2 pb-4 border-b border-line">
                    <h2 className="font-display text-lg font-bold text-ink">
                      Avaliações a vencer
                    </h2>
                    <Link
                      to="/app/personal/avaliacoes"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-brand-ink hover:underline"
                    >
                      Ver todas ({assessments.length})
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </div>

                  {dueAssessments.length === 0 ? (
                    <p className="py-6 text-sm text-ink-secondary">
                      Nenhuma avaliação prevista para os próximos 14 dias.
                    </p>
                  ) : (
                    <ul className="divide-y divide-line">
                      {dueAssessments.map(({ student, days }) => {
                        const overdue = (days ?? 0) < 0;
                        return (
                          <li
                            key={student.id}
                            className="flex flex-wrap items-center justify-between gap-3 py-3.5"
                          >
                            <div>
                              <p className="text-sm font-semibold text-ink">
                                {student.fullName}
                              </p>
                              <p className="text-xs text-ink-secondary">
                                Prevista: {formatDatePtBr(student.nextAssessmentDue)} ·{' '}
                                {student.planName}
                              </p>
                            </div>
                            <div className="flex items-center gap-2">
                              <StatusBadge tone={overdue ? 'danger' : 'warning'}>
                                <AlertCircle className="h-3 w-3" aria-hidden="true" />
                                {overdue
                                  ? `Vencida há ${Math.abs(days ?? 0)}d`
                                  : days === 0
                                    ? 'Vence hoje'
                                    : `Em ${days} dias`}
                              </StatusBadge>
                              <Link
                                to={`/app/personal/avaliacoes?aluno=${student.id}`}
                                className="text-xs font-semibold text-brand-ink hover:underline"
                              >
                                Avaliar
                              </Link>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}

                  {pendingLgpd.length > 0 && (
                    <div className="mt-4 rounded-control border border-warning-line bg-warning-soft p-3 text-xs text-warning">
                      <p className="flex items-center gap-1.5 font-semibold">
                        <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
                        Consentimento LGPD pendente ({pendingLgpd.length})
                      </p>
                      <p className="mt-1">
                        {pendingLgpd.map((s) => s.fullName).join(', ')} ainda precisa confirmar o
                        termo de dados sensíveis ao acessar o app.
                      </p>
                    </div>
                  )}
                </section>

                {/* Tabela resumida de alunos */}
                <section className="rounded-card border border-border bg-surface overflow-hidden lg:col-span-6">
                  <div className="flex items-center justify-between gap-2 px-5 py-4 border-b border-line">
                    <h2 className="font-display text-lg font-bold text-ink">Meus alunos</h2>
                    <Link
                      to="/app/personal/alunos"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-brand-ink hover:underline"
                    >
                      Gerenciar cadastro
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="bg-canvas text-xs font-semibold text-ink-secondary">
                        <tr>
                          <th className="px-5 py-3">Aluno</th>
                          <th className="px-5 py-3">Status</th>
                          <th className="px-5 py-3">Próx. avaliação</th>
                          <th className="px-5 py-3">LGPD</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line">
                        {students.map((st) => (
                          <tr key={st.id} className="hover:bg-canvas/70">
                            <td className="px-5 py-3">
                              <p className="font-semibold text-ink">{st.fullName}</p>
                              <p className="text-xs text-ink-secondary">{st.planName}</p>
                            </td>
                            <td className="px-5 py-3">
                              <StatusBadge tone={st.status === 'ativo' ? 'success' : 'neutral'}>
                                {st.status === 'ativo' ? 'Ativo' : 'Pausado'}
                              </StatusBadge>
                            </td>
                            <td className="px-5 py-3 text-xs tabular-nums text-ink">
                              {formatDatePtBr(st.nextAssessmentDue)}
                            </td>
                            <td className="px-5 py-3">
                              <StatusBadge tone={st.lgpdHealthConsent ? 'brand' : 'warning'}>
                                {st.lgpdHealthConsent
                                  ? st.lgpdPhotoConsent
                                    ? 'Saúde + Fotos'
                                    : 'Só Saúde'
                                  : 'Pendente'}
                              </StatusBadge>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              </div>
            </>
          )}
        </div>
      </details>
    </div>
  );
}
