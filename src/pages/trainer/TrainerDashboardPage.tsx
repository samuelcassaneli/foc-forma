import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Dumbbell,
  ShieldAlert,
  Users,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { dataService } from '../../services/dataService';
import type {
  PhysicalAssessment,
  Student,
  WorkoutCheckin,
  WorkoutPlan,
} from '../../types/domain';
import { Button, daysUntil, formatDatePtBr, StatusBadge } from '../../components/ui';

export function TrainerDashboardPage() {
  const { user } = useAuth();
  const [students, setStudents] = useState<Student[]>([]);
  const [plans, setPlans] = useState<WorkoutPlan[]>([]);
  const [checkins, setCheckins] = useState<WorkoutCheckin[]>([]);
  const [assessments, setAssessments] = useState<PhysicalAssessment[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    let active = true;
    Promise.all([
      dataService.listStudents(user),
      dataService.listWorkoutPlans(user),
      dataService.listCheckins(user),
      dataService.listAssessments(user),
    ])
      .then(([st, pl, ch, as]) => {
        if (!active) return;
        setStudents(st);
        setPlans(pl);
        setCheckins(ch);
        setAssessments(as);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user]);

  const activeStudents = students.filter((s) => s.status === 'ativo');
  const dueAssessments = students
    .map((s) => ({ student: s, days: daysUntil(s.nextAssessmentDue) }))
    .filter((item) => item.days !== null && item.days <= 14)
    .sort((a, b) => (a.days ?? 999) - (b.days ?? 999));

  const pendingLgpd = students.filter((s) => !s.lgpdHealthConsent);

  const studentNameById = new Map(students.map((s) => [s.id, s.fullName]));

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

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#16181C] sm:text-3xl">
            Painel do Personal
          </h1>
          <p className="mt-1 text-sm text-[#4a5058]">
            Resumo operacional de alunos, fichas ativas, check-ins recentes e reavaliações.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/personal/treinos">
            <Button variant="secondary">
              <Dumbbell className="h-4 w-4" aria-hidden="true" />
              Montar treino
            </Button>
          </Link>
          <Link to="/personal/avaliacoes">
            <Button variant="dark">
              <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
              Nova avaliação
            </Button>
          </Link>
        </div>
      </div>

      {/* Faixa de indicadores operacionais */}
      <section
        aria-label="Indicadores operacionais"
        className="grid grid-cols-2 gap-3 lg:grid-cols-4"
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
        </div>

        <div className="rounded-xl border border-[#dce1de] bg-white p-4">
          <div className="flex items-center justify-between text-xs font-medium text-[#4a5058]">
            <span>Fichas ativas</span>
            <Dumbbell className="h-4 w-4 text-[#0E7482]" aria-hidden="true" />
          </div>
          <p className="mt-2 font-display text-2xl font-bold text-[#16181C] tabular-nums">
            {plans.filter((p) => p.active).length}
          </p>
        </div>

        <div className="rounded-xl border border-[#dce1de] bg-white p-4">
          <div className="flex items-center justify-between text-xs font-medium text-[#4a5058]">
            <span>Avaliações a vencer (14d)</span>
            <CalendarClock className="h-4 w-4 text-[#9A5B00]" aria-hidden="true" />
          </div>
          <p className="mt-2 font-display text-2xl font-bold text-[#16181C] tabular-nums">
            {dueAssessments.length}
          </p>
        </div>

        <div className="rounded-xl border border-[#dce1de] bg-white p-4">
          <div className="flex items-center justify-between text-xs font-medium text-[#4a5058]">
            <span>Avaliações registradas</span>
            <ClipboardCheck className="h-4 w-4 text-[#157F4C]" aria-hidden="true" />
          </div>
          <p className="mt-2 font-display text-2xl font-bold text-[#16181C] tabular-nums">
            {assessments.length}
          </p>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Próximas avaliações a vencer */}
        <section className="rounded-xl border border-[#dce1de] bg-white p-5 lg:col-span-6">
          <div className="flex items-center justify-between gap-2 pb-4 border-b border-[#eef1f0]">
            <h2 className="font-display text-lg font-bold text-[#16181C]">
              Avaliações a vencer
            </h2>
            <Link
              to="/personal/avaliacoes"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#0E7482] hover:underline"
            >
              Ver todas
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
                      <p className="text-sm font-semibold text-[#16181C]">{student.fullName}</p>
                      <p className="text-xs text-[#4a5058]">
                        Prevista: {formatDatePtBr(student.nextAssessmentDue)} · {student.planName}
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
                        to={`/personal/avaliacoes?aluno=${student.id}`}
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
                {pendingLgpd.map((s) => s.fullName).join(', ')} ainda precisa confirmar o termo de
                dados sensíveis ao acessar o app.
              </p>
            </div>
          )}
        </section>

        {/* Próximos treinos / Fichas ativas e check-ins */}
        <section className="rounded-xl border border-[#dce1de] bg-white p-5 lg:col-span-6">
          <div className="flex items-center justify-between gap-2 pb-4 border-b border-[#eef1f0]">
            <h2 className="font-display text-lg font-bold text-[#16181C]">
              Treinos e check-ins recentes
            </h2>
            <Link
              to="/personal/treinos"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#0E7482] hover:underline"
            >
              Gerenciar fichas
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>

          <ul className="divide-y divide-[#eef1f0]">
            {plans
              .filter((p) => p.active)
              .map((plan) => {
                const lastCheckin = checkins.find((c) => c.studentId === plan.studentId);
                return (
                  <li
                    key={plan.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[#16181C]">
                        {studentNameById.get(plan.studentId) ?? 'Aluno'}
                      </p>
                      <p className="truncate text-xs text-[#4a5058]">
                        {plan.title} · {plan.days.map((d) => `Treino ${d.code}`).join(', ')}
                      </p>
                    </div>
                    <div className="text-right">
                      {lastCheckin ? (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-[#157F4C]">
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Último check-in {formatDatePtBr(lastCheckin.performedDate)}
                        </span>
                      ) : (
                        <span className="text-xs text-[#4a5058]">Sem check-in recente</span>
                      )}
                    </div>
                  </li>
                );
              })}
          </ul>
        </section>
      </div>

      {/* Tabela resumida de alunos */}
      <section className="rounded-xl border border-[#dce1de] bg-white overflow-hidden">
        <div className="flex items-center justify-between gap-2 px-5 py-4 border-b border-[#eef1f0]">
          <h2 className="font-display text-lg font-bold text-[#16181C]">Meus alunos</h2>
          <Link
            to="/personal/alunos"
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
                <th className="px-5 py-3">Plano / Frequência</th>
                <th className="px-5 py-3">Próxima avaliação</th>
                <th className="px-5 py-3">LGPD</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#eef1f0]">
              {students.map((st) => (
                <tr key={st.id} className="hover:bg-[#f7f8f7]/70">
                  <td className="px-5 py-3.5">
                    <p className="font-semibold text-[#16181C]">{st.fullName}</p>
                    <p className="text-xs text-[#4a5058]">{st.goal}</p>
                  </td>
                  <td className="px-5 py-3.5">
                    <StatusBadge tone={st.status === 'ativo' ? 'success' : 'neutral'}>
                      {st.status === 'ativo' ? 'Ativo' : 'Pausado'}
                    </StatusBadge>
                  </td>
                  <td className="px-5 py-3.5 text-xs text-[#4a5058]">
                    <p className="font-medium text-[#16181C]">{st.planName}</p>
                    <p className="tabular-nums">{st.frequencyPerWeek}x / semana</p>
                  </td>
                  <td className="px-5 py-3.5 text-xs tabular-nums text-[#16181C]">
                    {formatDatePtBr(st.nextAssessmentDue)}
                  </td>
                  <td className="px-5 py-3.5">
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
  );
}
