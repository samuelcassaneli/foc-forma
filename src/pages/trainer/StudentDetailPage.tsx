import { AssessmentActions } from '../../components/AssessmentActions';
import { Collapse } from '../../components/Motion';
import { AttendanceCalendar } from '../../components/progress/AttendanceCalendar';
import { LoadProgressChart } from '../../components/progress/LoadProgressChart';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  CalendarClock,
  ClipboardCheck,
  Dumbbell,
  Mail,
  MessageCircle,
  Pencil,
  QrCode,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../components/ToastProvider';
import { InviteQrPanel } from '../../components/InviteQrPanel';
import { PhoneInput } from '../../components/PhoneInput';
import { formatAgeSex } from '../../domain/assessment';
import { assertValidPhone, phoneDigits } from '../../domain/phone';
import { dataService, isOwnStudentRecord } from '../../services/dataService';
import type {
  Consultoria,
  Exercise,
  PhysicalAssessment,
  Student,
  StudentPayment,
  WorkoutCheckin,
  WorkoutPlan,
} from '../../types/domain';
import {
  Avatar,
  Button,
  Card,
  CardHeader,
  ErrorState,
  EmptyState,
  Field,
  formatDatePtBr,
  ICON_STROKE,
  SelectInput,
  Skeleton,
  StatusBadge,
  Tabs,
  TextInput,
} from '../../components/ui';

type TabKey = 'treino' | 'avaliacao' | 'evolucao' | 'pagamentos' | 'consultoria';
const TABS: Array<{ key: TabKey; label: string }> = [
  { key: 'treino', label: 'Treino' },
  { key: 'avaliacao', label: 'Avaliação' },
  { key: 'evolucao', label: 'Evolução' },
  { key: 'pagamentos', label: 'Pagamentos' },
  { key: 'consultoria', label: 'Consultoria' },
];

const PAYMENT_LABEL: Record<string, string> = {
  pago: 'Pago',
  pendente: 'Pendente',
  atrasado: 'Atrasado',
  aguardando_confirmacao: 'Aguardando confirmação',
};
const CONSULTORIA_LABEL: Record<string, string> = {
  solicitada: 'Solicitada',
  confirmada: 'Confirmada',
  recusada: 'Recusada',
  cancelada: 'Cancelada',
  realizada: 'Realizada',
};

function brl(cents: number): string {
  return (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function inviteLabel(student: Student): { text: string; tone: 'success' | 'warning' | 'neutral' } {
  if (student.userId) return { text: 'Com conta no app', tone: 'success' };
  if (student.inviteStatus === 'pendente' || student.inviteToken) {
    return { text: 'Convite pendente', tone: 'warning' };
  }
  return { text: 'Sem conta', tone: 'neutral' };
}

export function StudentDetailPage() {
  const { id = '' } = useParams();
  const { user } = useAuth();
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const rawTab = searchParams.get('aba');
  const tab: TabKey = TABS.some((t) => t.key === rawTab) ? (rawTab as TabKey) : 'treino';

  const [student, setStudent] = useState<Student | null>(null);
  const [loading, setLoading] = useState(true);
  const [plans, setPlans] = useState<WorkoutPlan[]>([]);
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [assessments, setAssessments] = useState<PhysicalAssessment[]>([]);
  const [checkins, setCheckins] = useState<WorkoutCheckin[]>([]);
  const [payments, setPayments] = useState<StudentPayment[]>([]);
  const [consultorias, setConsultorias] = useState<Consultoria[]>([]);

  const [editing, setEditing] = useState(false);
  const [showInvite, setShowInvite] = useState(false);
  const [qr, setQr] = useState(false);
  const [sendingEmail, setSendingEmail] = useState(false);

  // Carga mais recente vence: resposta antiga (re-render, troca de aluno) nunca sobrescreve a ficha
  const loadSeq = useRef(0);
  const [loadError, setLoadError] = useState(false);
  const [plansFailed, setPlansFailed] = useState(false);

  const load = useCallback(async () => {
    if (!user) return;
    const seq = ++loadSeq.current;
    const stale = () => seq !== loadSeq.current;
    setLoading(true); setLoadError(false);
    try {
      const st = await dataService.getStudentById(user, id);
      if (stale()) return;
      setStudent(st);
      if (!st) return;
      let plansOk = true;
      const [pl, ex, as, ck, pa, co] = await Promise.all([
        dataService.listWorkoutPlans(user, st.id).catch(() => {
          plansOk = false;
          return null;
        }),
        dataService.listExercises(user),
        dataService.listAssessments(user, st.id),
        dataService.listCheckins(user, st.id),
        dataService.listPayments(user, st.id),
        dataService.listConsultorias(user),
      ]);
      if (stale()) return;
      // Falha ao ler a ficha NÃO vira "sem ficha": mantém a ficha já exibida e avisa
      if (pl) setPlans(pl);
      setPlansFailed(!plansOk);
      setExercises(ex);
      setAssessments(as);
      setCheckins(ck);
      setPayments(pa);
      setConsultorias(co);
    } catch {
      if (!stale()) setLoadError(true);
    } finally {
      if (seq === loadSeq.current) setLoading(false);
    }
  }, [user, id]);

  useEffect(() => {
    void load();
  }, [load]);

  const changeTab = (key: TabKey) => {
    const next = new URLSearchParams(searchParams);
    next.set('aba', key);
    setSearchParams(next, { replace: true });
  };

  if (loading) {
    return (
      <div role="status" aria-live="polite" className="space-y-4">
        <span className="sr-only">Carregando ficha...</span>
        <Skeleton className="h-6 w-24" />
        <Skeleton className="h-36" />
        <Skeleton className="h-10" />
        <Skeleton className="h-40" />
      </div>
    );
  }
  if (loadError) return <ErrorState title="Não foi possível carregar a ficha." onRetry={() => void load()} />;
  if (!student || !user) {
    return (
      <Card className="px-4 py-6">
        <EmptyState
          icon={ArrowLeft}
          title="Aluno não encontrado."
          action={
            <Link to="/app/personal/alunos" className="text-sm font-semibold text-brand-ink underline">
              Voltar para Alunos
            </Link>
          }
        />
      </Card>
    );
  }

  const invite = inviteLabel(student);
  const digits = phoneDigits(student.phone);
  const waUrl = digits
    ? `https://wa.me/${digits.startsWith('55') ? digits : `55${digits}`}`
    : undefined;
  const ownRecord = isOwnStudentRecord(user, student);
  const activePlan = plans.find((p) => p.active) ?? plans[0];
  const exerciseName = (exId: string) => exercises.find((e) => e.id === exId)?.namePt ?? 'Exercício';
  const sortedCheckins = [...checkins].sort((a, b) => b.performedDate.localeCompare(a.performedDate));
  const studentConsultorias = consultorias.filter(
    (c) => student.userId && c.alunoId === student.userId
  );

  const handleSendEmail = async () => {
    if (!student.email) return;
    setSendingEmail(true);
    try {
      await dataService.sendStudentActivationEmail(student.email, student.fullName, student.inviteToken);
      toast.success('E-mail de convite enviado', `Convite enviado para ${student.email}.`);
    } catch (err) {
      toast.warning(
        'Aviso no envio de e-mail',
        err instanceof Error ? err.message : 'Use o link ou o QR Code do convite.'
      );
    } finally {
      setSendingEmail(false);
    }
  };

  return (
    <div className="foc-enter space-y-6">
      <Link
        to="/app/personal/alunos"
        className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-brand-ink"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Alunos
      </Link>

      <Card className="p-5 sm:p-6">
        <div className="flex flex-wrap items-start gap-4">
          <Avatar name={student.fullName} size="lg" />
          <div className="min-w-0 flex-1 space-y-2">
            <h1 className="font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">
              {student.fullName}
            </h1>
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge tone={student.status === 'ativo' ? 'success' : 'neutral'}>
                {student.status === 'ativo' ? 'Ativo' : 'Pausado'}
              </StatusBadge>
              <StatusBadge tone={invite.tone}>{invite.text}</StatusBadge>
              {student.planName && <StatusBadge tone="neutral">{student.planName}</StatusBadge>}
              {ownRecord && <StatusBadge tone="brand">Sua própria ficha</StatusBadge>}
            </div>
            <p className="text-sm text-ink-secondary">
              {formatAgeSex(student.birthDate, student.sex)}
            </p>
            <p className="text-sm text-ink-muted">
              {student.email || 'Sem e-mail'} · {student.phone || 'Sem WhatsApp'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {waUrl && (
              <a href={waUrl} target="_blank" rel="noreferrer">
                <Button type="button" variant="secondary">
                  <MessageCircle className="h-4 w-4" strokeWidth={ICON_STROKE} aria-hidden="true" />
                  WhatsApp
                </Button>
              </a>
            )}
            <Button type="button" variant="dark" onClick={() => setEditing((v) => !v)}>
              <Pencil className="h-4 w-4" strokeWidth={ICON_STROKE} aria-hidden="true" />
              Editar dados
            </Button>
          </div>
        </div>
      </Card>

      <Collapse open={Boolean(editing)}>{editing && (<EditStudentForm
          student={student}
          onCancel={() => setEditing(false)}
          onSaved={(updated, emailAdded) => {
            setStudent(updated);
            setEditing(false);
            toast.success('Dados atualizados', `${updated.fullName} foi atualizado.`);
            if (emailAdded) setShowInvite(true);
          }}
        />)}</Collapse>

      <Collapse open={Boolean(showInvite && !student.userId && student.email)}>{showInvite && !student.userId && student.email && (<section
          aria-label="Convite por e-mail"
          className="space-y-3 rounded-card border border-brand-line bg-brand-soft p-4 sm:p-5"
        >
          <p className="text-sm font-semibold text-brand-ink">
            E-mail salvo. Agora você pode convidar {student.fullName}.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="primary" disabled={sendingEmail} onClick={handleSendEmail}>
              <Mail className="h-4 w-4" aria-hidden="true" />
              {sendingEmail ? 'Enviando...' : 'Enviar convite por e-mail'}
            </Button>
            <Button type="button" variant="secondary" onClick={() => setShowInvite(false)}>
              Fechar
            </Button>
          </div>
        </section>)}</Collapse>

      {!student.userId && student.inviteToken && (
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="secondary" onClick={() => setQr(true)}>
            <QrCode className="h-4 w-4" aria-hidden="true" />
            Link / QR do convite
          </Button>
        </div>
      )}
      {qr && (
        <InviteQrPanel
          studentName={student.fullName}
          studentEmail={student.email}
          studentPhone={student.phone}
          trainerName={user.fullName}
          inviteToken={student.inviteToken}
          onResendEmail={student.email ? handleSendEmail : undefined}
          onClose={() => setQr(false)}
        />
      )}

      <Tabs<TabKey> label="Seções da ficha" tabs={TABS.map(t => ({ ...t, badge: ({ treino: activePlan?.days.length ?? 0, avaliacao: assessments.length, evolucao: new Set(checkins.filter(c => c.completed).map(c => c.performedDate)).size, pagamentos: payments.filter(p => p.status !== 'pago').length, consultoria: studentConsultorias.filter(c => c.status === 'solicitada' || c.status === 'confirmada').length })[t.key] }))} value={tab} onChange={changeTab} />

      <section
        key={tab}
        role="tabpanel"
        aria-label={TABS.find((t) => t.key === tab)?.label}
        className="foc-enter space-y-4"
      >
        {tab === 'treino' && (
          <>
            {!activePlan && loading ? (
              <div role="status" aria-live="polite">
                <span className="sr-only">Carregando ficha de treino...</span>
                <Skeleton className="h-28" />
              </div>
            ) : !activePlan && plansFailed ? (
              <Card className="px-4 py-4">
                <EmptyState
                  compact
                  icon={Dumbbell}
                  title="Não foi possível carregar a ficha de treino."
                  action={
                    <Button type="button" variant="secondary" onClick={() => void load()}>
                      Tentar de novo
                    </Button>
                  }
                />
              </Card>
            ) : !activePlan ? (
              <Card className="px-4 py-4">
                <EmptyState compact icon={Dumbbell} title="Este aluno ainda não tem ficha de treino." />
              </Card>
            ) : (
              <Card className="overflow-hidden">
                <div className="p-4 sm:p-5">
                  <CardHeader icon={Dumbbell} title={activePlan.title} />
                </div>
                {activePlan.days.map((day) => (
                  <div key={day.id} className="border-t border-line p-4 sm:p-5">
                    <p className="text-sm font-bold text-ink">
                      {day.alternativeForCode ? `Alternativo ${day.alternativeForCode}` : day.code} · {day.name}
                    </p>
                    <ul className="mt-2 space-y-1.5 text-sm text-ink-secondary">
                      {day.exercises.map((ex) => (
                        <li key={ex.id}>
                          {exerciseName(ex.exerciseId)} — {ex.sets}x{ex.reps}
                          {ex.loadKg > 0 ? ` · ${ex.loadKg} kg` : ''}
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
                <div className="border-t border-line bg-surface-subtle p-4 sm:px-5">
                  <Link to={`/app/personal/treinos?aluno=${student.id}`}>
                    <Button type="button" variant="primary">
                      Editar treino
                    </Button>
                  </Link>
                </div>
              </Card>
            )}
            {!activePlan && !plansFailed && (
              <Link to={`/app/personal/treinos?aluno=${student.id}`}>
                <Button type="button" variant="primary">
                  Criar treino
                </Button>
              </Link>
            )}
          </>
        )}

        {tab === 'avaliacao' && (
          <>
            {assessments.length === 0 ? (
              <Card className="px-4 py-4">
                <EmptyState compact icon={ClipboardCheck} title="Nenhuma avaliação registrada." />
              </Card>
            ) : (
              <Card as="section" className="overflow-hidden"><ul className="divide-y divide-line">
                {assessments.map((a, idx) => (
                  <li key={a.id} className="flex flex-wrap justify-between gap-2 p-4 text-sm">
                    <span className="font-semibold text-ink">{formatDatePtBr(a.assessedAt)}</span>
                    <span className="text-ink-secondary">
                      {a.weightKg} kg · {a.heightCm} cm
                    </span>
                    {user?.role === 'personal' && <AssessmentActions actor={user} student={student} current={a} previous={assessments[idx + 1]} onStudentUpdated={setStudent} />}
                  </li>
                ))}
              </ul></Card>
            )}
            <Link to={`/app/personal/avaliacoes?aluno=${student.id}`}>
              <Button type="button" variant="primary">
                Nova avaliação
              </Button>
            </Link>
          </>
        )}

        {tab === 'evolucao' && (
          <>
            <AttendanceCalendar checkins={checkins} />
            <LoadProgressChart checkins={checkins} exercises={exercises} />
            {sortedCheckins.length === 0 ? (
              <Card className="px-4 py-4">
                <EmptyState compact icon={TrendingUp} title="Nenhum treino registrado ainda." />
              </Card>
            ) : (
              <Card as="section" className="overflow-hidden"><ul className="divide-y divide-line">
                {sortedCheckins.slice(0, 8).map((c) => (
                  <li key={c.id} className="flex flex-wrap justify-between gap-2 p-4 text-sm">
                    <span className="font-semibold text-ink">{formatDatePtBr(c.performedDate)}</span>
                    <span className="text-ink-secondary">
                      {exerciseName(c.exerciseId)}
                      {c.actualLoadKg > 0 ? ` · ${c.actualLoadKg} kg` : ''}
                    </span>
                  </li>
                ))}
              </ul></Card>
            )}
            <Link to={`/app/personal/evolucao?aluno=${student.id}`}>
              <Button type="button" variant="secondary">
                Ver evolução completa
              </Button>
            </Link>
          </>
        )}

        {tab === 'pagamentos' && (
          <>
            {ownRecord ? (
              <Card className="px-4 py-4">
                <EmptyState compact icon={Wallet} title="Sem cobrança: é a sua própria ficha." />
              </Card>
            ) : payments.length === 0 ? (
              <Card className="px-4 py-4">
                <EmptyState compact icon={Wallet} title="Nenhuma cobrança lançada." />
              </Card>
            ) : (
              <Card as="section" className="overflow-hidden"><ul className="divide-y divide-line">
                {payments.map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 p-4 text-sm">
                    <span className="text-ink">
                      {p.description || p.referenceMonth} · vence {formatDatePtBr(p.dueDate)}
                    </span>
                    <span className="flex items-center gap-2">
                      <strong>{brl(p.amountCents)}</strong>
                      <StatusBadge tone={p.status === 'pago' ? 'success' : p.status === 'atrasado' ? 'danger' : 'warning'}>
                        {PAYMENT_LABEL[p.status] ?? p.status}
                      </StatusBadge>
                    </span>
                  </li>
                ))}
              </ul></Card>
            )}
            <Link to="/app/personal/pagamentos">
              <Button type="button" variant="secondary">
                Abrir pagamentos
              </Button>
            </Link>
          </>
        )}

        {tab === 'consultoria' && (
          <>
            {!student.userId ? (
              <Card className="px-4 py-4">
                <EmptyState
                  compact
                  icon={CalendarClock}
                  title="Consultorias aparecem aqui quando o aluno tem conta no app."
                />
              </Card>
            ) : studentConsultorias.length === 0 ? (
              <Card className="px-4 py-4">
                <EmptyState compact icon={CalendarClock} title="Nenhuma consultoria com este aluno." />
              </Card>
            ) : (
              <Card as="section" className="overflow-hidden"><ul className="divide-y divide-line">
                {studentConsultorias.map((c) => (
                  <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 p-4 text-sm">
                    <span className="text-ink">
                      {new Date(c.dataHora).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })} ·{' '}
                      {c.modo === 'online' ? 'Online' : 'Presencial'}
                    </span>
                    <StatusBadge tone={c.status === 'confirmada' ? 'success' : c.status === 'solicitada' ? 'warning' : 'neutral'}>
                      {CONSULTORIA_LABEL[c.status] ?? c.status}
                    </StatusBadge>
                  </li>
                ))}
              </ul></Card>
            )}
            <Link to="/app/personal/consultorias">
              <Button type="button" variant="secondary">
                Abrir consultorias
              </Button>
            </Link>
          </>
        )}
      </section>
    </div>
  );
}

function EditStudentForm({
  student,
  onCancel,
  onSaved,
}: {
  student: Student;
  onCancel: () => void;
  onSaved: (updated: Student, emailAdded: boolean) => void;
}) {
  const { user } = useAuth();
  const [fullName, setFullName] = useState(student.fullName);
  const [phone, setPhone] = useState(student.phone);
  const [email, setEmail] = useState(student.email);
  const [planName, setPlanName] = useState(student.planName);
  const [goal, setGoal] = useState(student.goal);
  const [frequency, setFrequency] = useState(student.frequencyPerWeek == null ? '' : String(student.frequencyPerWeek));
  const [notes, setNotes] = useState(student.notes ?? '');
  const [status, setStatus] = useState(student.status);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const hasAccount = Boolean(student.userId);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setError(null);
    const freq = Number(frequency);
    if (!fullName.trim()) return setError('Informe o nome do aluno.');
    if (frequency && (!Number.isInteger(freq) || freq < 1 || freq > 7)) {
      return setError('A frequência semanal deve ser de 1 a 7 vezes.');
    }
    setSaving(true);
    try {
      assertValidPhone(phone);
      const phoneValue = phone.trim();
      const patch: Parameters<typeof dataService.updateStudent>[2] = {
        fullName: fullName.trim(),
        phone: phoneValue,
        planName: planName.trim(),
        goal: goal.trim(),
        frequencyPerWeek: frequency ? freq : null,
        notes: notes.trim(),
        status,
        ...(hasAccount ? {} : { email }),
      };
      const hadEmail = Boolean(student.email);
      const updated = await dataService.updateStudent(user, student.id, patch);
      onSaved(updated, !hasAccount && !hadEmail && Boolean(updated.email));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível salvar.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} aria-label="Editar dados do aluno" className="space-y-4 rounded-card border border-line bg-surface p-5 shadow-card">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Nome" htmlFor="ed-name">
          <TextInput id="ed-name" value={fullName} onChange={(e) => setFullName(e.target.value)} required />
        </Field>
        <Field label="WhatsApp" htmlFor="ed-phone">
          <PhoneInput id="ed-phone" value={phone} onChange={setPhone} placeholder="(11) 99999-0000" />
        </Field>
        <Field
          label="E-mail"
          htmlFor="ed-email"
          helper={
            hasAccount
              ? 'Este aluno já tem conta: o e-mail não pode ser alterado.'
              : 'Adicionar o e-mail libera o convite por e-mail.'
          }
        >
          <TextInput
            id="ed-email"
            type="email"
            value={email}
            disabled={hasAccount}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="aluno@exemplo.com"
          />
        </Field>
        <Field label="Plano" htmlFor="ed-plan">
          <TextInput id="ed-plan" value={planName} onChange={(e) => setPlanName(e.target.value)} />
        </Field>
        <Field label="Objetivo" htmlFor="ed-goal">
          <TextInput id="ed-goal" value={goal} onChange={(e) => setGoal(e.target.value)} />
        </Field>
        <Field label="Frequência semanal (1 a 7)" htmlFor="ed-freq">
          <TextInput
            id="ed-freq"
            type="number"
            min={1}
            max={7}
            value={frequency}
            onChange={(e) => setFrequency(e.target.value)}
          />
        </Field>
        <Field label="Status" htmlFor="ed-status">
          <SelectInput
            id="ed-status"
            value={status}
            onChange={(e) => setStatus(e.target.value as Student['status'])}
          >
            <option value="ativo">Ativo</option>
            <option value="pausado">Pausado</option>
          </SelectInput>
        </Field>
        <Field label="Observações" htmlFor="ed-notes">
          <TextInput id="ed-notes" value={notes} onChange={(e) => setNotes(e.target.value)} />
        </Field>
      </div>
      <p className="text-xs text-ink-muted">
        Nascimento e sexo: {student.birthDate || student.sex ? 'informado pelo aluno' : 'não informado'}. Só o
        próprio aluno preenche.
      </p>
      {error && (
        <p role="alert" className="text-sm font-medium text-danger">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="primary" disabled={saving}>
          {saving ? 'Salvando...' : 'Salvar'}
        </Button>
        <Button type="button" variant="secondary" onClick={onCancel}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}
