import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  Camera,
  ClipboardCheck,
  Dumbbell,
  Phone,
  Plus,
  Search,
  ShieldCheck,
  TrendingUp,
  UserCheck,
  UserMinus,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { calculateAge } from '../../domain/assessment';
import { dataService } from '../../services/dataService';
import type { Sex, Student, StudentStatus } from '../../types/domain';
import { Button, Field, formatDatePtBr, StatusBadge, TextInput } from '../../components/ui';

export function StudentsPage() {
  const { user } = useAuth();
  const [students, setStudents] = useState<Student[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'todos' | StudentStatus>('todos');
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Campos de novo aluno
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [birthDate, setBirthDate] = useState('1996-06-15');
  const [sex, setSex] = useState<Sex>('F');
  const [planName, setPlanName] = useState('Presencial 3x/semana');
  const [frequencyPerWeek, setFrequencyPerWeek] = useState(3);
  const [goal, setGoal] = useState('');
  const [nextAssessmentDue, setNextAssessmentDue] = useState('2027-01-20');
  const [notes, setNotes] = useState('');

  const loadStudents = async () => {
    if (!user) return;
    const list = await dataService.listStudents(user);
    setStudents(list);
  };

  useEffect(() => {
    loadStudents();
  }, [user]);

  const filtered = students.filter((s) => {
    const matchesStatus = statusFilter === 'todos' || s.status === statusFilter;
    const q = search.trim().toLowerCase();
    const matchesQuery =
      !q ||
      s.fullName.toLowerCase().includes(q) ||
      s.email.toLowerCase().includes(q) ||
      s.goal.toLowerCase().includes(q);
    return matchesStatus && matchesQuery;
  });

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setError(null);
    setFeedback(null);
    setSaving(true);
    try {
      await dataService.createStudent(user, {
        fullName,
        email,
        phone,
        birthDate,
        sex,
        status: 'ativo',
        planName,
        frequencyPerWeek,
        goal,
        nextAssessmentDue,
        notes,
      });
      await loadStudents();
      setFullName('');
      setEmail('');
      setPhone('');
      setGoal('');
      setNotes('');
      setShowForm(false);
      setFeedback(
        'Aluno cadastrado com sucesso. O acesso individual foi preparado (senha demo inicial: demo123).'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao cadastrar aluno.');
    } finally {
      setSaving(false);
    }
  };

  const toggleStatus = async (student: Student) => {
    if (!user) return;
    const nextStatus: StudentStatus = student.status === 'ativo' ? 'pausado' : 'ativo';
    await dataService.updateStudent(user, student.id, { status: nextStatus });
    await loadStudents();
    setFeedback(
      `Status de ${student.fullName} atualizado para ${nextStatus === 'ativo' ? 'Ativo' : 'Pausado'}.`
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#16181C] sm:text-3xl">
            Gestão de Alunos
          </h1>
          <p className="mt-1 text-sm text-[#4a5058]">
            Cadastre alunos, controle status ativo/pausado, frequência do plano e consentimento LGPD.
          </p>
        </div>

        <Button
          type="button"
          variant={showForm ? 'secondary' : 'dark'}
          onClick={() => {
            setShowForm((prev) => !prev);
            setError(null);
          }}
        >
          {showForm ? (
            <>
              <X className="h-4 w-4" aria-hidden="true" />
              Fechar formulário
            </>
          ) : (
            <>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Novo aluno
            </>
          )}
        </Button>
      </div>

      {feedback && (
        <div
          role="status"
          className="rounded-lg border border-[#bde4d0] bg-[#e7f5ee] px-4 py-3 text-sm text-[#157F4C]"
        >
          {feedback}
        </div>
      )}

      {/* Formulário Inline Progressivo (sem modal desnecessário) */}
      {showForm && (
        <form
          onSubmit={handleCreate}
          className="rounded-xl border border-[#c3cbc6] bg-white p-6 space-y-5"
        >
          <div>
            <h2 className="font-display text-lg font-bold text-[#16181C]">
              Cadastrar novo aluno
            </h2>
            <p className="text-xs text-[#4a5058]">
              Solicite ao aluno confirmar o termo LGPD no primeiro acesso antes de registrar fotos.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Field label="Nome completo" htmlFor="st-name">
              <TextInput
                id="st-name"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Ex.: Bruno Almeida"
              />
            </Field>
            <Field label="E-mail de acesso do aluno" htmlFor="st-email">
              <TextInput
                id="st-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="bruno@exemplo.com"
              />
            </Field>
            <Field label="Telefone / WhatsApp" htmlFor="st-phone">
              <TextInput
                id="st-phone"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="(11) 99999-0000"
              />
            </Field>
            <Field label="Data de nascimento" htmlFor="st-birth">
              <TextInput
                id="st-birth"
                type="date"
                required
                value={birthDate}
                onChange={(e) => setBirthDate(e.target.value)}
              />
            </Field>
            <Field label="Sexo biológico (protocolo Pollock)" htmlFor="st-sex">
              <select
                id="st-sex"
                value={sex}
                onChange={(e) => setSex(e.target.value as Sex)}
                className="min-h-11 w-full rounded-lg border border-[#c3cbc6] bg-white px-3 py-2 text-sm text-[#16181C]"
              >
                <option value="F">Feminino</option>
                <option value="M">Masculino</option>
              </select>
            </Field>
            <Field label="Modalidade / Plano" htmlFor="st-plan">
              <TextInput
                id="st-plan"
                required
                value={planName}
                onChange={(e) => setPlanName(e.target.value)}
                placeholder="Presencial 3x/semana ou Consultoria"
              />
            </Field>
            <Field label="Frequência semanal" htmlFor="st-freq">
              <TextInput
                id="st-freq"
                type="number"
                min={1}
                max={7}
                required
                value={frequencyPerWeek}
                onChange={(e) => setFrequencyPerWeek(Number(e.target.value))}
              />
            </Field>
            <Field label="Próxima avaliação física" htmlFor="st-due">
              <TextInput
                id="st-due"
                type="date"
                required
                value={nextAssessmentDue}
                onChange={(e) => setNextAssessmentDue(e.target.value)}
              />
            </Field>
            <Field label="Objetivo principal" htmlFor="st-goal">
              <TextInput
                id="st-goal"
                required
                value={goal}
                onChange={(e) => setGoal(e.target.value)}
                placeholder="Hipertrofia, emagrecimento, mobilidade..."
              />
            </Field>
          </div>

          <Field label="Observações clínicas / preferência de horário" htmlFor="st-notes">
            <TextInput
              id="st-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ex.: Restrição leve no joelho esquerdo; treina às 19h."
            />
          </Field>

          {error && (
            <p role="alert" className="text-sm font-medium text-[#B92B27]">
              {error}
            </p>
          )}

          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setShowForm(false)}>
              Cancelar
            </Button>
            <Button type="submit" variant="primary" disabled={saving}>
              {saving ? 'Salvando...' : 'Salvar aluno'}
            </Button>
          </div>
        </form>
      )}

      {/* Filtros e Busca */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#646c75]"
            aria-hidden="true"
          />
          <TextInput
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar aluno por nome, e-mail ou objetivo..."
            aria-label="Buscar aluno"
            className="pl-10"
          />
        </div>

        <div className="inline-flex rounded-lg border border-[#dce1de] bg-white p-1">
          {(['todos', 'ativo', 'pausado'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`min-h-9 rounded-md px-3 text-xs font-medium capitalize transition-colors ${
                statusFilter === st
                  ? 'bg-[#16181C] text-white'
                  : 'text-[#4a5058] hover:text-[#16181C]'
              }`}
            >
              {st === 'todos' ? `Todos (${students.length})` : st === 'ativo' ? 'Ativos' : 'Pausados'}
            </button>
          ))}
        </div>
      </div>

      {/* Lista estruturada de alunos */}
      {filtered.length === 0 ? (
        <div className="rounded-xl border border-[#dce1de] bg-white p-8 text-center">
          <p className="text-sm font-semibold text-[#16181C]">Nenhum aluno encontrado</p>
          <p className="mt-1 text-xs text-[#4a5058]">
            Ajuste a busca ou clique em &quot;Novo aluno&quot; para iniciar o acompanhamento.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-[#dce1de] rounded-xl border border-[#dce1de] bg-white">
          {filtered.map((student) => (
            <article
              key={student.id}
              className="flex flex-col gap-4 p-5 lg:flex-row lg:items-center lg:justify-between"
            >
              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-display text-base font-bold text-[#16181C]">
                    {student.fullName}
                  </h2>
                  <StatusBadge tone={student.status === 'ativo' ? 'success' : 'neutral'}>
                    {student.status === 'ativo' ? 'Ativo' : 'Pausado'}
                  </StatusBadge>
                  <StatusBadge tone={student.lgpdHealthConsent ? 'brand' : 'warning'}>
                    <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                    {student.lgpdHealthConsent ? 'LGPD ok' : 'LGPD pendente'}
                  </StatusBadge>
                  {student.lgpdPhotoConsent && (
                    <StatusBadge tone="brand">
                      <Camera className="h-3 w-3" aria-hidden="true" />
                      Fotos autorizadas
                    </StatusBadge>
                  )}
                </div>

                <p className="text-sm text-[#16181C]">{student.goal}</p>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#4a5058]">
                  <span>
                    {calculateAge(student.birthDate)} anos · {student.sex === 'F' ? 'Feminino' : 'Masculino'}
                  </span>
                  <span>
                    {student.planName} ({student.frequencyPerWeek}x/sem)
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Phone className="h-3 w-3" aria-hidden="true" />
                    {student.phone}
                  </span>
                  <span>Próx. avaliação: {formatDatePtBr(student.nextAssessmentDue)}</span>
                </div>
                {student.notes && (
                  <p className="text-xs text-[#4a5058] italic">Obs.: {student.notes}</p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <Link to={`/personal/treinos?aluno=${student.id}`}>
                  <Button type="button" variant="secondary" className="min-h-10 px-3 text-xs">
                    <Dumbbell className="h-3.5 w-3.5" aria-hidden="true" />
                    Treinos
                  </Button>
                </Link>
                <Link to={`/personal/avaliacoes?aluno=${student.id}`}>
                  <Button type="button" variant="secondary" className="min-h-10 px-3 text-xs">
                    <ClipboardCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    Avaliação
                  </Button>
                </Link>
                <Link to={`/personal/evolucao?aluno=${student.id}`}>
                  <Button type="button" variant="secondary" className="min-h-10 px-3 text-xs">
                    <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" />
                    Evolução
                  </Button>
                </Link>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => toggleStatus(student)}
                  className="min-h-10 px-3 text-xs"
                >
                  {student.status === 'ativo' ? (
                    <>
                      <UserMinus className="h-3.5 w-3.5" aria-hidden="true" />
                      Pausar
                    </>
                  ) : (
                    <>
                      <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                      Reativar
                    </>
                  )}
                </Button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
