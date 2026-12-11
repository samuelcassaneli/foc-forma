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
  Button,
  Card,
  CardHeader,
  daysUntil,
  EmptyState,
  formatDatePtBr,
  StatTile,
  StatusBadge,
} from '../../components/ui';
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
        .finally(() => {
          if (active) setLoading(false);
        });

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
  }, [user]);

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
      <div className="space-y-4">
        <div className="h-8 w-56 animate-pulse rounded bg-[#dce1de]" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-24 animate-pulse rounded-xl bg-[#eef1f0]" />
          ))}
        </div>
      </div>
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
  const initialsOf = (name: string) =>
    name
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('');
  const Avatar = ({ name }: { name: string }) => (
    <span
      aria-hidden="true"
      className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#eef1f0] text-xs font-semibold text-[#4a5058]"
    >
      {initialsOf(name)}
    </span>
  );
  const overdueDueCount = duePayments.filter((p) => p.status === 'atrasado' || p.dueDate < today).length;

  return (
    <div className="foc-enter space-y-6">
      <header>
        <h2 className="text-xs font-semibold uppercase tracking-wide text-[#646c75]">
          Painel do Personal
        </h2>
        <h1 className="mt-1 font-display text-3xl font-bold text-[#16181C] sm:text-4xl">
          {greeting}
          {firstName ? `, ${firstName}` : ''}
        </h1>
        <p className="mt-1 text-sm text-[#646c75] first-letter:uppercase">{todayLabel}</p>
      </header>

      <section aria-label="Resumo do dia" className="grid grid-cols-3 gap-3">
        <StatTile label="Treinaram hoje" value={trainedToday.length} icon={CheckCircle2} tone="success" />
        <StatTile label="Faltam treinar" value={notTrainedToday.length} icon={Clock} />
        <StatTile
          label="Mensalidades"
          value={duePayments.length}
          icon={Wallet}
          tone={overdueDueCount > 0 ? 'warning' : 'neutral'}
          hint={overdueDueCount > 0 ? `${overdueDueCount} vencida(s)` : undefined}
        />
      </section>

      <Link
        to="/app/personal/alunos?novo=1"
        className="block rounded-2xl focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0E7482]"
      >
        <Card interactive className="flex items-center gap-4 p-4 sm:p-5">
          <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#e6f7f9] text-[#0E7482]">
            <UserPlus className="h-6 w-6" strokeWidth={1.75} aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-display text-base font-bold text-[#16181C]">Novo aluno</span>
            <span className="block text-sm text-[#4a5058]">Cadastre em segundos: nome e WhatsApp</span>
          </span>
          <Button variant="primary" className="min-h-12 shrink-0 px-5 text-base" tabIndex={-1}>
            + Aluno
          </Button>
        </Card>
      </Link>

      {(pendingRequests.length > 0 || pendingConsultorias.length > 0) && (
        <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm font-semibold text-[#0E7482]">
          {pendingRequests.length > 0 && (
            <Link to="/app/personal/alunos?aba=solicitacoes" className="hover:underline">
              {pendingRequests.length} solicitação(ões) de aluno aguardando
            </Link>
          )}
          {pendingConsultorias.length > 0 && (
            <Link to="/app/personal/consultorias" className="hover:underline">
              {pendingConsultorias.length} consultoria(s) para responder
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
              className="inline-flex min-h-11 items-center text-xs font-semibold text-[#0E7482] hover:underline"
            >
              Ver consultorias
            </Link>
          }
        />
        {todayConsultorias.length === 0 ? (
          <EmptyState compact icon={CalendarClock} title="Nenhuma consultoria hoje." />
        ) : (
          <ul className="mt-3 divide-y divide-[#eef1f0]">
            {todayConsultorias.map((c) => (
              <li
                key={c.id}
                className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm"
              >
                <span className="flex items-center gap-3 font-semibold text-[#16181C]">
                  <Avatar name={c.alunoNome} />
                  {c.alunoNome}
                </span>
                <span className="flex items-center gap-2 tabular-nums text-[#4a5058]">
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

      <section aria-label="Treinos de hoje" className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Card className="p-5">
          <CardHeader icon={CheckCircle2} title={`Treinou hoje (${trainedToday.length})`} />
          {trainedToday.length === 0 ? (
            <EmptyState compact icon={Dumbbell} title="Ninguém treinou ainda hoje." />
          ) : (
            <ul className="mt-3 space-y-2 text-sm text-[#16181C]">
              {trainedToday.map((s) => (
                <li key={s.id} className="flex items-center gap-3">
                  <Avatar name={s.fullName} />
                  <span className="flex-1">{s.fullName}</span>
                  <CheckCircle2 className="h-4 w-4 text-[#157F4C]" aria-hidden="true" />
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
            <ul className="mt-3 space-y-2 text-sm text-[#16181C]">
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
              className="inline-flex min-h-11 items-center text-xs font-semibold text-[#0E7482] hover:underline"
            >
              Ver pagamentos
            </Link>
          }
        />
        {duePayments.length === 0 ? (
          <EmptyState compact icon={Wallet} title="Nada vencendo nos próximos 7 dias." />
        ) : (
          <ul className="mt-3 divide-y divide-[#eef1f0]">
            {duePayments.map((p) => {
              const overdue = p.status === 'atrasado' || p.dueDate < today;
              return (
                <li
                  key={p.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm"
                >
                  <span className="flex items-center gap-3 font-semibold text-[#16181C]">
                    <Avatar name={studentName(p.studentId)} />
                    {studentName(p.studentId)}
                  </span>
                  <span className="flex items-center gap-2 tabular-nums text-[#4a5058]">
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

      <details className="group rounded-xl border border-[#dce1de] bg-white">
        <summary className="flex min-h-12 cursor-pointer items-center justify-between gap-2 px-5 py-3 font-display text-base font-bold text-[#16181C]">
          Ver tudo
          <ArrowRight
            className="h-4 w-4 transition-transform group-open:rotate-90"
            aria-hidden="true"
          />
        </summary>
        <div className="space-y-8 border-t border-[#eef1f0] p-5">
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
                  className="flex items-center justify-between gap-3 rounded-xl border border-[#b7e6ec] bg-[#f2fafb] p-4 transition-colors hover:border-[#0E7482]"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Inbox className="h-5 w-5 shrink-0 text-[#0E7482]" aria-hidden="true" />
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#16181C]">
                        {pendingRequests.length}{' '}
                        {pendingRequests.length === 1
                          ? 'nova solicitação de aluno'
                          : 'novas solicitações de alunos'}
                      </p>
                      <p className="text-xs text-[#4a5058]">
                        Revise os pedidos de &quot;Quero treinar com ele&quot; para aprovar e enviar
                        convite.
                      </p>
                    </div>
                  </div>
                  <ArrowRight className="h-4 w-4 shrink-0 text-[#0E7482]" aria-hidden="true" />
                </Link>
              )}

              {pendingInvites.length > 0 && (
                <Link
                  to="/app/personal/alunos?aba=convites"
                  className="flex items-center justify-between gap-3 rounded-xl border border-[#f2d6a6] bg-[#fef4e4] p-4 transition-colors hover:border-[#9A5B00]"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Mail className="h-5 w-5 shrink-0 text-[#9A5B00]" aria-hidden="true" />
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#16181C]">
                        {pendingInvites.length}{' '}
                        {pendingInvites.length === 1
                          ? 'convite pendente de aceitação'
                          : 'convites pendentes de aceitação'}
                      </p>
                      <p className="text-xs text-[#4a5058]">
                        Reenvie o e-mail ou compartilhe o link/QR Code no WhatsApp.
                      </p>
                    </div>
                  </div>
                  <ArrowRight className="h-4 w-4 shrink-0 text-[#9A5B00]" aria-hidden="true" />
                </Link>
              )}
            </section>
          )}

          {/* Novos alunos com onboarding concluído (prontos para 1º treino e 1ª avaliação) */}
          {newlyOnboardedWithoutPlan.length > 0 && (
            <section
              aria-label="Novos alunos prontos para prescrição inicial"
              className="rounded-xl border border-[#b7e6ec] bg-white p-5 space-y-3"
            >
              <div className="flex items-center gap-2">
                <UserCheck className="h-5 w-5 text-[#0E7482]" aria-hidden="true" />
                <div>
                  <h2 className="font-display text-base font-bold text-[#16181C]">
                    Novos alunos prontos para o 1º treino e 1ª avaliação
                  </h2>
                  <p className="text-xs text-[#4a5058]">
                    Estes alunos finalizaram o onboarding (rotina, experiência, PAR-Q e LGPD).
                  </p>
                </div>
              </div>

              <div className="divide-y divide-[#eef1f0]">
                {newlyOnboardedWithoutPlan.map((st) => (
                  <div
                    key={st.id}
                    className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="space-y-1">
                      <p className="text-sm font-bold text-[#16181C]">{st.fullName}</p>
                      <p className="text-xs text-[#4a5058]">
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
                        <p className="text-xs font-medium text-[#9A5B00]">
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
            <div className="rounded-xl border border-[#dce1de] bg-white p-4">
              <div className="flex items-center justify-between text-xs font-medium text-[#4a5058]">
                <span>Alunos ativos</span>
                <Users className="h-4 w-4 text-[#0E7482]" aria-hidden="true" />
              </div>
              <p className="mt-2 font-display text-2xl font-bold text-[#16181C] tabular-nums">
                {activeStudents.length}{' '}
                <span className="text-sm font-normal text-[#4a5058]">/ {students.length}</span>
              </p>
              {students.length > 0 && (
                <p className="mt-0.5 text-[11px] text-[#4a5058] tabular-nums">
                  {retentionPercent}% ativos
                </p>
              )}
            </div>

            <div className="rounded-xl border border-[#dce1de] bg-white p-4">
              <div className="flex items-center justify-between text-xs font-medium text-[#4a5058]">
                <span>Treinos no mês</span>
                <CheckCircle2 className="h-4 w-4 text-[#157F4C]" aria-hidden="true" />
              </div>
              <p className="mt-2 font-display text-2xl font-bold text-[#16181C] tabular-nums">
                {monthWorkoutDays}
              </p>
              <p className="mt-0.5 text-[11px] text-[#4a5058] tabular-nums">
                {plans.filter((p) => p.active).length} ficha(s) ativa(s)
              </p>
            </div>

            <Link
              to="/app/personal/pagamentos"
              className="rounded-xl border border-[#dce1de] bg-white p-4 transition-colors hover:border-[#0E7482]"
            >
              <div className="flex items-center justify-between text-xs font-medium text-[#4a5058]">
                <span>Receita no mês</span>
                <CreditCard className="h-4 w-4 text-[#157F4C]" aria-hidden="true" />
              </div>
              <p className="mt-2 font-display text-xl font-bold text-[#157F4C] tabular-nums">
                {(monthPaidCents / 100).toLocaleString('pt-BR', {
                  style: 'currency',
                  currency: 'BRL',
                })}
              </p>
              <p className="mt-0.5 text-[11px] text-[#4a5058] tabular-nums">
                {overdueCount > 0 ? `${overdueCount} inadimplente(s)` : 'Sem inadimplência'}
              </p>
            </Link>

            <div className="rounded-xl border border-[#dce1de] bg-white p-4">
              <div className="flex items-center justify-between text-xs font-medium text-[#4a5058]">
                <span>Avaliações a vencer</span>
                <CalendarClock className="h-4 w-4 text-[#9A5B00]" aria-hidden="true" />
              </div>
              <p className="mt-2 font-display text-2xl font-bold text-[#16181C] tabular-nums">
                {dueAssessments.length}
              </p>
              <p className="mt-0.5 text-[11px] text-[#4a5058]">Próximos 14 dias</p>
            </div>

            <div className="rounded-xl border border-[#dce1de] bg-white p-4 col-span-2 lg:col-span-1">
              <div className="flex items-center justify-between text-xs font-medium text-[#4a5058]">
                <span>Check-ins totais</span>
                <Dumbbell className="h-4 w-4 text-[#0E7482]" aria-hidden="true" />
              </div>
              <p className="mt-2 font-display text-2xl font-bold text-[#16181C] tabular-nums">
                {checkins.filter((c) => c.completed).length}
              </p>
              <p className="mt-0.5 text-[11px] text-[#4a5058]">Exercícios concluídos</p>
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
              <section className="rounded-xl border border-[#dce1de] bg-white p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#eef1f0] pb-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-display text-lg font-bold text-[#16181C]">
                        Check-ins na academia e evolução diária
                      </h2>
                      <StatusBadge tone="brand">
                        <Radio className="h-3 w-3" aria-hidden="true" />
                        Tempo real
                      </StatusBadge>
                    </div>
                    <p className="text-xs text-[#4a5058]">
                      Acompanhe ao vivo o treino, duração, exercícios, séries, cargas e evolução de
                      cada aluno por dia.
                    </p>
                  </div>
                  <select
                    aria-label="Filtrar check-ins por aluno"
                    value={feedStudentFilter}
                    onChange={(e) => setFeedStudentFilter(e.target.value)}
                    className="min-h-10 rounded-lg border border-[#c3cbc6] bg-white px-3 py-1.5 text-xs font-medium text-[#16181C]"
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
                  <p className="py-6 text-sm text-[#4a5058]">
                    Nenhum check-in concluído ainda. Quando o aluno marcar exercícios na academia, o
                    detalhamento completo do dia e a evolução de cargas aparecerão aqui.
                  </p>
                ) : (
                  <div className="space-y-4">
                    {dailyFeed.map((entry) => (
                      <article
                        key={entry.key}
                        className="rounded-lg border border-[#dce1de] bg-[#f7f8f7] p-4 space-y-3"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <p className="font-display text-base font-bold text-[#16181C]">
                              {entry.studentName} ·{' '}
                              <span className="font-normal text-[#4a5058]">
                                {formatDatePtBr(entry.performedDate)}
                              </span>
                            </p>
                            <p className="text-xs text-[#4a5058]">{entry.workoutLabel}</p>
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
                                className="inline-flex items-center gap-1 rounded-md border border-[#bde4d0] bg-[#e7f5ee] px-2.5 py-1 text-xs font-semibold text-[#157F4C] tabular-nums"
                              >
                                <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" />+
                                {h.deltaKg} kg em {h.exerciseName} ({h.loadKg} kg)
                              </span>
                            ))}
                          </div>
                        )}

                        <ul className="divide-y divide-[#e4e8e6] rounded-md border border-[#dce1de] bg-white">
                          {entry.items.map((item) => (
                            <li
                              key={item.id}
                              className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
                            >
                              <div className="min-w-0">
                                <p className="font-semibold text-[#16181C]">{item.exerciseName}</p>
                                {item.studentNote && (
                                  <p className="text-[#4a5058] italic">Nota: {item.studentNote}</p>
                                )}
                              </div>
                              <div className="flex flex-wrap items-center gap-2 tabular-nums">
                                <span className="font-medium text-[#16181C]">
                                  {item.actualReps}
                                  {item.actualLoadKg > 0 ? ` · ${item.actualLoadKg} kg` : ''}
                                </span>
                                {item.rpe && (
                                  <span className="rounded bg-[#eef1f0] px-1.5 py-0.5 text-[11px] text-[#4a5058]">
                                    RPE {item.rpe}
                                  </span>
                                )}
                                {item.progress.deltaKg !== null && item.progress.deltaKg !== 0 && (
                                  <span
                                    className={`font-semibold ${
                                      item.progress.deltaKg > 0
                                        ? 'text-[#157F4C]'
                                        : 'text-[#9A5B00]'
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
                <section className="rounded-xl border border-[#dce1de] bg-white p-5 lg:col-span-6">
                  <div className="flex items-center justify-between gap-2 pb-4 border-b border-[#eef1f0]">
                    <h2 className="font-display text-lg font-bold text-[#16181C]">
                      Avaliações a vencer
                    </h2>
                    <Link
                      to="/app/personal/avaliacoes"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#0E7482] hover:underline"
                    >
                      Ver todas ({assessments.length})
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </div>

                  {dueAssessments.length === 0 ? (
                    <p className="py-6 text-sm text-[#4a5058]">
                      Nenhuma avaliação prevista para os próximos 14 dias.
                    </p>
                  ) : (
                    <ul className="divide-y divide-[#eef1f0]">
                      {dueAssessments.map(({ student, days }) => {
                        const overdue = (days ?? 0) < 0;
                        return (
                          <li
                            key={student.id}
                            className="flex flex-wrap items-center justify-between gap-3 py-3.5"
                          >
                            <div>
                              <p className="text-sm font-semibold text-[#16181C]">
                                {student.fullName}
                              </p>
                              <p className="text-xs text-[#4a5058]">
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
                                className="text-xs font-semibold text-[#0E7482] hover:underline"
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
                    <div className="mt-4 rounded-lg border border-[#f2d6a6] bg-[#fef4e4] p-3 text-xs text-[#9A5B00]">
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
                <section className="rounded-xl border border-[#dce1de] bg-white overflow-hidden lg:col-span-6">
                  <div className="flex items-center justify-between gap-2 px-5 py-4 border-b border-[#eef1f0]">
                    <h2 className="font-display text-lg font-bold text-[#16181C]">Meus alunos</h2>
                    <Link
                      to="/app/personal/alunos"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#0E7482] hover:underline"
                    >
                      Gerenciar cadastro
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="bg-[#f7f8f7] text-xs font-semibold text-[#4a5058]">
                        <tr>
                          <th className="px-5 py-3">Aluno</th>
                          <th className="px-5 py-3">Status</th>
                          <th className="px-5 py-3">Próx. avaliação</th>
                          <th className="px-5 py-3">LGPD</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#eef1f0]">
                        {students.map((st) => (
                          <tr key={st.id} className="hover:bg-[#f7f8f7]/70">
                            <td className="px-5 py-3">
                              <p className="font-semibold text-[#16181C]">{st.fullName}</p>
                              <p className="text-xs text-[#4a5058]">{st.planName}</p>
                            </td>
                            <td className="px-5 py-3">
                              <StatusBadge tone={st.status === 'ativo' ? 'success' : 'neutral'}>
                                {st.status === 'ativo' ? 'Ativo' : 'Pausado'}
                              </StatusBadge>
                            </td>
                            <td className="px-5 py-3 text-xs tabular-nums text-[#16181C]">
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
