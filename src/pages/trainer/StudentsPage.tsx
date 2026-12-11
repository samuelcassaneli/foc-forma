import { useEffect, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  AlertTriangle,
  Camera,
  Check,
  ClipboardCheck,
  Dumbbell,
  Inbox,
  Mail,
  Phone,
  Plus,
  QrCode,
  Search,
  ShieldCheck,
  Trash2,
  TrendingUp,
  UserCheck,
  UserMinus,
  Users,
  X,
} from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../components/ToastProvider";
import { InviteQrPanel } from "../../components/InviteQrPanel";
import { formatAgeSex } from "../../domain/assessment";
import { dataService } from "../../services/dataService";
import type {
  Sex,
  Student,
  StudentStatus,
  TrainingRequest,
} from "../../types/domain";
import {
  Button,
  Card,
  EmptyState,
  Field,
  formatDatePtBr,
  StatusBadge,
  TextInput,
} from "../../components/ui";
import { isoDateFromToday } from "../../lib/dates";
import {
  BIRTH_DATE_INVALID_TRAINER_MESSAGE,
  isPlausibleBirthDate,
} from "../../domain/birthDate";
import { PhoneInput } from "../../components/PhoneInput";
import { assertValidPhone } from "../../domain/phone";

type StudentsTab = "alunos" | "convites" | "solicitacoes";

type StudentDefaults = {
  goal: string;
  planName: string;
  frequencyPerWeek: number;
};
const DEFAULTS_PREFIX = "foc_student_defaults:";

function readStudentDefaults(trainerId?: string): StudentDefaults | null {
  if (!trainerId) return null;
  try {
    const raw = window.localStorage.getItem(`${DEFAULTS_PREFIX}${trainerId}`);
    const v = raw ? (JSON.parse(raw) as Partial<StudentDefaults>) : null;
    if (!v || typeof v.goal !== "string" || typeof v.planName !== "string")
      return null;
    const freq = Number(v.frequencyPerWeek);
    return {
      goal: v.goal,
      planName: v.planName,
      frequencyPerWeek: freq >= 1 && freq <= 7 ? freq : 3,
    };
  } catch {
    return null;
  }
}

function writeStudentDefaults(trainerId: string, value: StudentDefaults) {
  try {
    window.localStorage.setItem(
      `${DEFAULTS_PREFIX}${trainerId}`,
      JSON.stringify(value),
    );
  } catch {
    // só conveniência
  }
}

export function StudentsPage() {
  const { user, refreshSession } = useAuth();
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialTab =
    (searchParams.get("aba") as StudentsTab | null) ?? "alunos";
  const [activeTab, setActiveTab] = useState<StudentsTab>(
    initialTab === "convites" || initialTab === "solicitacoes"
      ? initialTab
      : "alunos",
  );
  const [students, setStudents] = useState<Student[]>([]);
  const [requests, setRequests] = useState<TrainingRequest[]>([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"todos" | StudentStatus>(
    "todos",
  );
  const [showForm, setShowForm] = useState(
    () => searchParams.get("novo") === "1",
  );
  const [sendInviteOnCreate, setSendInviteOnCreate] = useState(true);
  const [sendingInviteId, setSendingInviteId] = useState<string | null>(null);
  const [qrStudent, setQrStudent] = useState<Student | null>(null);
  const [processingReqId, setProcessingReqId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Campos de novo aluno (convite)
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  // F5: nascimento/sexo opcionais aqui — vazios até o aluno informar no onboarding dele
  const [birthDate, setBirthDate] = useState("");
  // Padrão "Não sei": o personal só informa o nascimento se souber de verdade (vazio = null)
  const [birthKnown, setBirthKnown] = useState(false);
  const [sex, setSex] = useState<Sex | "">("");
  // Padrão inteligente: lembra a última escolha do personal neste aparelho
  const savedDefaults = readStudentDefaults(user?.id);
  const [planName, setPlanName] = useState(
    savedDefaults?.planName ?? "Presencial 3x/semana",
  );
  const [frequencyPerWeek, setFrequencyPerWeek] = useState(
    savedDefaults?.frequencyPerWeek ?? 3,
  );
  const [goal, setGoal] = useState(
    savedDefaults?.goal ?? "Hipertrofia e condicionamento",
  );
  const [justCreated, setJustCreated] = useState<Student | null>(null);
  // Campos com padrão sugerido: marcados até o personal editar
  const [touched, setTouched] = useState({
    goal: false,
    plan: false,
    freq: false,
  });
  const [nextAssessmentDue, setNextAssessmentDue] = useState(() =>
    isoDateFromToday(30),
  );
  const [notes, setNotes] = useState("");

  const loadAll = async () => {
    if (!user) return;
    const [list, reqList] = await Promise.all([
      dataService.listStudents(user),
      dataService.listTrainingRequests(user).catch(() => []),
    ]);
    setStudents(list);
    setRequests(reqList);
  };

  useEffect(() => {
    loadAll();
  }, [user]);

  const pendingInvites = students.filter(
    (s) => s.inviteStatus === "pendente" || !s.userId,
  );
  const pendingRequests = requests.filter((r) => r.status === "pendente");

  const filteredStudents = students.filter((s) => {
    const matchesStatus = statusFilter === "todos" || s.status === statusFilter;
    const q = search.trim().toLowerCase();
    const matchesQuery =
      !q ||
      s.fullName.toLowerCase().includes(q) ||
      s.email.toLowerCase().includes(q) ||
      s.goal.toLowerCase().includes(q);
    return matchesStatus && matchesQuery;
  });

  const [renewingId, setRenewingId] = useState<string | null>(null);
  const handleRenewInvite = async (st: Student) => {
    if (!user) return;
    setRenewingId(st.id);
    try {
      await dataService.renewStudentInvite(user, st.id);
      toast.success(
        "Novo link gerado",
        "O link anterior deixou de valer. Vale por mais 30 dias.",
      );
      await loadAll();
    } catch (err) {
      toast.error(
        "Erro ao gerar link",
        err instanceof Error ? err.message : "Tente novamente.",
      );
    } finally {
      setRenewingId(null);
    }
  };

  const handleSendInviteEmail = async (st: Student) => {
    setSendingInviteId(st.id);
    try {
      await dataService.sendStudentActivationEmail(
        st.email,
        st.fullName,
        st.inviteToken,
      );
      toast.success(
        "E-mail de convite enviado",
        `Oriente ${st.fullName} a verificar a caixa de entrada (ou spam) de ${st.email}.`,
      );
    } catch (err) {
      toast.warning(
        "Aviso no envio de e-mail",
        err instanceof Error
          ? err.message
          : "Use o link ou QR Code do convite para enviar pelo WhatsApp.",
      );
    } finally {
      setSendingInviteId(null);
    }
  };

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setError(null);
    setFeedback(null);
    setSaving(true);
    try {
      assertValidPhone(phone, { required: true });
      if (birthKnown && !isPlausibleBirthDate(birthDate)) {
        throw new Error(BIRTH_DATE_INVALID_TRAINER_MESSAGE);
      }
      const created = await dataService.createStudent(user, {
        fullName,
        email,
        phone,
        birthDate: birthKnown ? birthDate : undefined,
        sex: sex || undefined,
        status: "ativo",
        planName,
        frequencyPerWeek: Math.min(
          7,
          Math.max(1, Math.round(frequencyPerWeek) || 3),
        ),
        goal,
        nextAssessmentDue,
        notes,
      });

      // Conta dupla: o próprio e-mail vira a sua ficha de aluno, já ativa (sem convite)
      if (created.userId && created.userId === user.id) {
        await refreshSession();
        await loadAll();
        setFullName("");
        setEmail("");
        setPhone("");
        setNotes("");
        setBirthDate("");
        setBirthKnown(false);
        setShowForm(false);
        if (searchParams.get("novo")) {
          setSearchParams({});
        }
        setJustCreated(created);
        const selfNote =
          'A ficha já está ativa, sem convite. Monte seu treino aqui e use "Entrar como Aluno" no menu para treinar.';
        setFeedback(`Você se cadastrou como seu próprio aluno. ${selfNote}`);
        toast.success("Você se cadastrou como seu próprio aluno", selfNote);
        return;
      }

      writeStudentDefaults(user.id, { goal, planName, frequencyPerWeek });
      let inviteNote = created.email
        ? "Convite pronto: envie pelo WhatsApp ou QR Code."
        : "Sem e-mail: envie o convite pelo WhatsApp quando quiser.";
      if (sendInviteOnCreate && created.email) {
        try {
          await dataService.sendStudentActivationEmail(
            created.email,
            created.fullName,
            created.inviteToken,
          );
          inviteNote = `E-mail de convite enviado para ${created.email}. O link também vai pelo WhatsApp.`;
        } catch (invErr) {
          inviteNote =
            invErr instanceof Error
              ? `Convite criado! Aviso no e-mail: ${invErr.message}`
              : inviteNote;
        }
      }

      await loadAll();
      setJustCreated(created);
      setFullName("");
      setEmail("");
      setPhone("");
      setNotes("");
      setBirthDate("");
      setBirthKnown(false);
      setShowForm(false);
      if (searchParams.get("novo")) {
        setSearchParams({});
      }
      setFeedback(`${created.fullName} cadastrado. ${inviteNote}`);
      toast.success("Aluno cadastrado", inviteNote);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Erro ao criar convite.";
      setError(msg);
      toast.error("Erro ao cadastrar aluno", msg);
    } finally {
      setSaving(false);
    }
  };

  const toggleStatus = async (student: Student) => {
    if (!user) return;
    const nextStatus: StudentStatus =
      student.status === "ativo" ? "pausado" : "ativo";
    await dataService.updateStudent(user, student.id, { status: nextStatus });
    await loadAll();
    const msg = `Status de ${student.fullName} atualizado para ${nextStatus === "ativo" ? "Ativo" : "Pausado"}.`;
    setFeedback(msg);
    toast.info("Status atualizado", msg);
  };

  const handleRemoveStudent = async (student: Student) => {
    if (!user) return;
    const confirmed = window.confirm(
      `Desvincular ${student.fullName} da sua lista?\n\nNenhum aluno fica sem acompanhamento: ao entrar no app, ele será orientado a escolher outro personal no diretório FOC Forma.`,
    );
    if (!confirmed) return;
    try {
      await dataService.removeStudent(user, student.id);
      if (qrStudent?.id === student.id) setQrStudent(null);
      await loadAll();
      toast.info(
        "Aluno desvinculado",
        `${student.fullName} foi removido da sua lista e será orientado a escolher outro personal.`,
      );
    } catch (err) {
      toast.error(
        "Não foi possível desvincular",
        err instanceof Error ? err.message : "Tente novamente.",
      );
    }
  };

  const handleApproveRequest = async (req: TrainingRequest) => {
    if (!user) return;
    setProcessingReqId(req.id);
    try {
      const { student, emailSent, emailWarning } =
        await dataService.approveTrainingRequest(user, req);
      await loadAll();
      setQrStudent(student);
      setActiveTab("convites");
      toast.success(
        "Solicitação aprovada",
        emailSent
          ? `Convite enviado por e-mail para ${req.requesterEmail} e QR Code liberado abaixo.`
          : emailWarning ||
              `Convite criado! Envie o link/QR Code abaixo pelo WhatsApp.`,
      );
    } catch (err) {
      toast.error(
        "Erro ao aprovar solicitação",
        err instanceof Error ? err.message : "Tente novamente.",
      );
    } finally {
      setProcessingReqId(null);
    }
  };

  const handleRejectRequest = async (req: TrainingRequest) => {
    if (!user) return;
    setProcessingReqId(req.id);
    try {
      await dataService.rejectTrainingRequest(user, req.id);
      await loadAll();
      toast.info(
        "Solicitação recusada",
        `Pedido de ${req.requesterName} arquivado.`,
      );
    } catch (err) {
      toast.error(
        "Erro ao recusar solicitação",
        err instanceof Error ? err.message : "Tente novamente.",
      );
    } finally {
      setProcessingReqId(null);
    }
  };

  return (
    <div className="foc-enter space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-[#16181C] sm:text-4xl">
            Alunos
          </h1>
          <p className="mt-1 text-sm text-[#646c75]">
            Cadastre seus alunos, aprove solicitações do diretório e acompanhe o
            onboarding.
          </p>
        </div>

        <Button
          type="button"
          variant={showForm ? "secondary" : "dark"}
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

      {/* Abas: Alunos / Convites pendentes / Solicitações */}
      {(students.length > 0 || requests.length > 0) && (
        <div
          role="tablist"
          aria-label="Seções de gestão de alunos"
          className="flex flex-wrap gap-2 border-b border-[#dce1de] pb-2"
        >
          {(
            [
              ["alunos", `Todos os alunos (${students.length})`],
              ["convites", `Convites pendentes (${pendingInvites.length})`],
              ["solicitacoes", `Solicitações (${pendingRequests.length})`],
            ] as Array<[StudentsTab, string]>
          ).map(([tabId, label]) => (
            <button
              key={tabId}
              type="button"
              role="tab"
              aria-selected={activeTab === tabId}
              onClick={() => setActiveTab(tabId)}
              className={`min-h-10 rounded-lg px-4 text-xs sm:text-sm font-medium transition-colors ${
                activeTab === tabId
                  ? "bg-[#16181C] text-white"
                  : "bg-white text-[#4a5058] border border-[#dce1de] hover:text-[#16181C]"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      {feedback && (
        <div
          role="status"
          className="rounded-lg border border-[#bde4d0] bg-[#e7f5ee] px-4 py-3 text-sm text-[#157F4C]"
        >
          {feedback}
        </div>
      )}

      {/* Painel QR Code + Link de convite exclusivo */}
      {qrStudent && user && (
        <InviteQrPanel
          studentName={qrStudent.fullName}
          studentEmail={qrStudent.email}
          studentPhone={qrStudent.phone}
          trainerName={user.fullName}
          inviteToken={qrStudent.inviteToken}
          onResendEmail={() => handleSendInviteEmail(qrStudent)}
          onClose={() => setQrStudent(null)}
        />
      )}

      {/* Cadastro rápido: nome + WhatsApp; o resto recolhido em "Detalhes (opcional)" */}
      {showForm && (
        <form onSubmit={handleCreate} aria-label="Novo aluno">
          <Card className="foc-enter space-y-5 p-6">
            <div>
              <h2 className="font-display text-lg font-bold text-[#16181C]">
                Novo aluno
              </h2>
              <p className="text-xs text-[#4a5058]">
                Só nome e WhatsApp. O resto é opcional e dá para completar
                depois.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Nome completo" htmlFor="st-name">
                <TextInput
                  id="st-name"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Ex.: Bruno Almeida"
                />
              </Field>
              <Field label="WhatsApp / Telefone" htmlFor="st-phone">
                <PhoneInput
                  id="st-phone"
                  required
                  value={phone}
                  onChange={setPhone}
                  placeholder="Ex.: (11) 99999-0000"
                />
              </Field>
            </div>

            <details className="rounded-lg border border-[#dce1de] bg-[#f7f8f7] px-4 py-3">
              <summary className="min-h-11 cursor-pointer py-2 text-sm font-semibold text-[#16181C]">
                Detalhes (opcional)
              </summary>
              <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <Field
                  label="E-mail do convite (opcional)"
                  htmlFor="st-email"
                  helper="Sem e-mail, envie o convite pelo WhatsApp; o aluno informa o e-mail ao entrar."
                >
                  <TextInput
                    id="st-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Ex.: bruno@exemplo.com"
                    className="placeholder:text-[#8a929c]"
                  />
                </Field>
                <Field
                  label="Objetivo"
                  htmlFor="st-goal"
                  helper={
                    !touched.goal
                      ? "Padrão sugerido — altere se quiser"
                      : undefined
                  }
                >
                  <TextInput
                    id="st-goal"
                    value={goal}
                    onChange={(e) => {
                      setGoal(e.target.value);
                      setTouched((t) => ({ ...t, goal: true }));
                    }}
                    placeholder="Ex.: hipertrofia, emagrecimento, mobilidade"
                    className={`placeholder:text-[#8a929c] ${!touched.goal ? "text-[#646c75]" : ""}`}
                  />
                </Field>
                <Field
                  label="Modalidade / Plano"
                  htmlFor="st-plan"
                  helper={
                    !touched.plan
                      ? "Padrão sugerido — altere se quiser"
                      : undefined
                  }
                >
                  <TextInput
                    id="st-plan"
                    value={planName}
                    onChange={(e) => {
                      setPlanName(e.target.value);
                      setTouched((t) => ({ ...t, plan: true }));
                    }}
                    placeholder="Ex.: presencial 3x/semana ou consultoria"
                    className={`placeholder:text-[#8a929c] ${!touched.plan ? "text-[#646c75]" : ""}`}
                  />
                </Field>
                <Field
                  label="Frequência semanal"
                  htmlFor="st-freq"
                  helper={
                    !touched.freq
                      ? "Padrão sugerido — altere se quiser"
                      : undefined
                  }
                >
                  <TextInput
                    id="st-freq"
                    type="number"
                    min={1}
                    max={7}
                    value={frequencyPerWeek}
                    onChange={(e) => {
                      setFrequencyPerWeek(Number(e.target.value));
                      setTouched((t) => ({ ...t, freq: true }));
                    }}
                    className={!touched.freq ? "text-[#646c75]" : ""}
                  />
                </Field>
                <fieldset className="space-y-2">
                  <legend className="text-sm font-medium text-[#16181C]">
                    Data de nascimento
                  </legend>
                  <div className="flex flex-col gap-1.5 text-sm text-[#16181C]">
                    <label className="flex min-h-11 items-center gap-2">
                      <input
                        type="radio"
                        name="st-birth-mode"
                        checked={!birthKnown}
                        onChange={() => {
                          setBirthKnown(false);
                          setBirthDate("");
                        }}
                      />
                      Não sei — o aluno informa ao entrar
                    </label>
                    <label className="flex min-h-11 items-center gap-2">
                      <input
                        type="radio"
                        name="st-birth-mode"
                        checked={birthKnown}
                        onChange={() => setBirthKnown(true)}
                      />
                      Informar data
                    </label>
                  </div>
                  <TextInput
                    id="st-birth"
                    type="date"
                    aria-label="Data de nascimento do aluno"
                    disabled={!birthKnown}
                    value={birthDate}
                    onChange={(e) => setBirthDate(e.target.value)}
                  />
                </fieldset>
                <Field label="Sexo biológico (opcional)" htmlFor="st-sex">
                  <select
                    id="st-sex"
                    value={sex}
                    onChange={(e) => setSex(e.target.value as Sex | "")}
                    className="min-h-11 w-full rounded-lg border border-[#c3cbc6] bg-white px-3 py-2 text-sm text-[#16181C]"
                  >
                    <option value="">Não informado (o aluno preenche)</option>
                    <option value="F">Feminino</option>
                    <option value="M">Masculino</option>
                  </select>
                </Field>
                <Field label="Previsão da 1ª avaliação" htmlFor="st-due">
                  <TextInput
                    id="st-due"
                    type="date"
                    value={nextAssessmentDue}
                    onChange={(e) => setNextAssessmentDue(e.target.value)}
                  />
                </Field>
                <Field label="Observações (opcional)" htmlFor="st-notes">
                  <TextInput
                    id="st-notes"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Ex.: Restrição leve no joelho esquerdo; treina às 19h."
                    className="placeholder:text-[#8a929c]"
                  />
                </Field>
              </div>
              <label className="mt-3 flex min-h-11 items-center gap-2.5 text-sm text-[#16181C]">
                <input
                  type="checkbox"
                  checked={sendInviteOnCreate}
                  onChange={(e) => setSendInviteOnCreate(e.target.checked)}
                  className="h-4 w-4 accent-[#0E7482]"
                />
                Se tiver e-mail, enviar o convite por e-mail ao salvar
              </label>
            </details>

            {error && (
              <p role="alert" className="text-sm font-medium text-[#B92B27]">
                {error}
              </p>
            )}

            <div className="sticky bottom-16 z-10 -mx-6 -mb-6 flex justify-end gap-2 rounded-b-2xl border-t border-[#dce1de] bg-white px-6 py-3 md:bottom-0">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setShowForm(false)}
              >
                Cancelar
              </Button>
              <Button type="submit" variant="primary" disabled={saving}>
                {saving ? "Salvando..." : "Salvar aluno"}
              </Button>
            </div>
          </Card>
        </form>
      )}

      {/* Depois de salvar: próximos passos em 1 toque */}
      {justCreated && !showForm && (
        <section
          role="status"
          aria-label="Aluno cadastrado"
          className="rounded-xl border border-[#bde4d0] bg-[#e7f5ee] p-5 space-y-3"
        >
          <p className="text-sm font-semibold text-[#157F4C]">
            {justCreated.fullName} cadastrado.
          </p>
          <div className="flex flex-wrap gap-2">
            <Link to={`/app/personal/treinos?aluno=${justCreated.id}`}>
              <Button type="button" variant="dark">
                Montar treino agora
              </Button>
            </Link>
            <Link to={`/app/personal/alunos/${justCreated.id}`}>
              <Button type="button" variant="secondary">
                Abrir ficha
              </Button>
            </Link>
            {!justCreated.userId &&
              justCreated.inviteToken &&
              (justCreated.email || justCreated.phone) && (
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setQrStudent(justCreated)}
                >
                  Enviar convite
                </Button>
              )}
            <Button
              type="button"
              variant="secondary"
              onClick={() => setJustCreated(null)}
            >
              Fechar
            </Button>
          </div>
        </section>
      )}

      {/* ABA 3: SOLICITAÇÕES DO DIRETÓRIO ("Quero treinar com ele") */}
      {activeTab === "solicitacoes" && (
        <section
          aria-label="Caixa de solicitações de novos alunos"
          className="space-y-4"
        >
          {requests.length === 0 ? (
            <div className="rounded-xl border border-[#dce1de] bg-white p-8 text-center space-y-2">
              <Inbox
                className="mx-auto h-7 w-7 text-[#0E7482]"
                aria-hidden="true"
              />
              <p className="text-sm font-semibold text-[#16181C]">
                Nenhuma solicitação recebida ainda
              </p>
              <p className="mx-auto max-w-md text-xs text-[#4a5058]">
                Ative seu Perfil Público e a visibilidade na busca em{" "}
                <Link
                  to="/app/personal/perfil-publico"
                  className="font-semibold text-[#0E7482] underline"
                >
                  Perfil Público
                </Link>{" "}
                para receber pedidos de alunos pelo botão &quot;Quero treinar
                com ele&quot;.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#dce1de] rounded-xl border border-[#dce1de] bg-white">
              {requests.map((req) => (
                <article
                  key={req.id}
                  className="flex flex-col gap-4 p-5 lg:flex-row lg:items-center lg:justify-between"
                >
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-display text-base font-bold text-[#16181C]">
                        {req.requesterName}
                      </h2>
                      <StatusBadge
                        tone={
                          req.status === "pendente"
                            ? "warning"
                            : req.status === "aprovada"
                              ? "success"
                              : "neutral"
                        }
                      >
                        {req.status === "pendente"
                          ? "Aguardando aprovação"
                          : req.status === "aprovada"
                            ? "Aprovada · Convite criado"
                            : "Recusada"}
                      </StatusBadge>
                    </div>
                    <p className="text-sm text-[#16181C]">
                      Objetivo: {req.goal}
                    </p>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#4a5058]">
                      <span>{req.requesterEmail}</span>
                      <span>{req.requesterPhone}</span>
                      {req.availability && (
                        <span>Disponibilidade: {req.availability}</span>
                      )}
                      <span>Recebida em {formatDatePtBr(req.createdAt)}</span>
                    </div>
                    {req.message && (
                      <p className="rounded-lg bg-[#f7f8f7] px-3 py-2 text-xs text-[#4a5058]">
                        &ldquo;{req.message}&rdquo;
                      </p>
                    )}
                  </div>

                  {req.status === "pendente" && (
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <Button
                        type="button"
                        variant="primary"
                        disabled={processingReqId === req.id}
                        onClick={() => handleApproveRequest(req)}
                        className="min-h-10 px-3.5 text-xs"
                      >
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        {processingReqId === req.id
                          ? "Aprovando..."
                          : "Aprovar e convidar"}
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        disabled={processingReqId === req.id}
                        onClick={() => handleRejectRequest(req)}
                        className="min-h-10 px-3 text-xs"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                        Recusar
                      </Button>
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      {/* ABA 2: CONVITES PENDENTES */}
      {activeTab === "convites" && (
        <section
          aria-label="Convites pendentes de aceitação"
          className="space-y-4"
        >
          {pendingInvites.length === 0 ? (
            <div className="rounded-xl border border-[#dce1de] bg-white p-8 text-center">
              <p className="text-sm font-semibold text-[#16181C]">
                Nenhum convite pendente
              </p>
              <p className="mt-1 text-xs text-[#4a5058]">
                Todos os alunos convidados já aceitaram o acesso ou você ainda
                não enviou convites.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#dce1de] rounded-xl border border-[#dce1de] bg-white">
              {pendingInvites.map((student) => (
                <article
                  key={student.id}
                  className="flex flex-col gap-4 p-5 lg:flex-row lg:items-center lg:justify-between"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-display text-base font-bold text-[#16181C]">
                        <Link
                          to={`/app/personal/alunos/${student.id}`}
                          className="underline-offset-2 hover:text-[#0E7482] hover:underline"
                        >
                          {student.fullName}
                        </Link>
                      </h2>
                      <StatusBadge tone="warning">Convite pendente</StatusBadge>
                    </div>
                    <p className="text-xs text-[#4a5058]">
                      {student.email} · {student.phone} · {student.planName}
                    </p>
                    <p className="text-xs text-[#4a5058]">
                      Convidado em{" "}
                      {formatDatePtBr(student.invitedAt || student.createdAt)} ·
                      Objetivo: {student.goal}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <Button
                      type="button"
                      variant="dark"
                      onClick={() => setQrStudent(student)}
                      className="min-h-10 px-3 text-xs"
                    >
                      <QrCode
                        className="h-3.5 w-3.5 text-[#35C8D8]"
                        aria-hidden="true"
                      />
                      Link / QR WhatsApp
                    </Button>
                    <Button
                      type="button"
                      variant="primary"
                      disabled={sendingInviteId === student.id}
                      onClick={() => handleSendInviteEmail(student)}
                      className="min-h-10 px-3 text-xs"
                    >
                      <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                      {sendingInviteId === student.id
                        ? "Enviando..."
                        : "Reenviar e-mail"}
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      disabled={renewingId === student.id}
                      onClick={() => handleRenewInvite(student)}
                      className="min-h-10 px-3 text-xs"
                    >
                      {renewingId === student.id
                        ? "Gerando..."
                        : "Gerar novo link"}
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={() => handleRemoveStudent(student)}
                      className="min-h-10 px-3 text-xs text-[#B92B27]"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Cancelar convite
                    </Button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      {/* ABA 1: TODOS OS ALUNOS */}
      {activeTab === "alunos" && (
        <>
          {students.length > 0 && (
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
                {(["todos", "ativo", "pausado"] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={`min-h-9 rounded-md px-3 text-xs font-medium capitalize transition-colors ${
                      statusFilter === st
                        ? "bg-[#16181C] text-white"
                        : "text-[#4a5058] hover:text-[#16181C]"
                    }`}
                  >
                    {st === "todos"
                      ? `Todos (${students.length})`
                      : st === "ativo"
                        ? "Ativos"
                        : "Pausados"}
                  </button>
                ))}
              </div>
            </div>
          )}

          {students.length === 0 ? (
            !showForm && (
              <Card className="px-4 py-6">
                <EmptyState
                  icon={Users}
                  title="Nenhum aluno ainda"
                  description="Toque em Novo aluno — só nome e WhatsApp."
                  action={
                    <Button
                      type="button"
                      variant="dark"
                      onClick={() => {
                        setShowForm(true);
                        setError(null);
                      }}
                    >
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      Novo aluno
                    </Button>
                  }
                />
              </Card>
            )
          ) : filteredStudents.length === 0 ? (
            <Card className="px-4 py-6">
              <EmptyState
                compact
                icon={Search}
                title="Nenhum resultado para a busca"
                description="Ajuste a busca ou o filtro de status."
              />
            </Card>
          ) : (
            <div className="space-y-3">
              {filteredStudents.map((student) => (
                <Card
                  as="article"
                  interactive
                  key={student.id}
                  className="flex flex-col gap-4 p-5 lg:flex-row lg:items-start lg:justify-between"
                >
                  <span
                    aria-hidden="true"
                    className="hidden h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#eef1f0] text-sm font-semibold text-[#4a5058] sm:inline-flex"
                  >
                    {student.fullName
                      .trim()
                      .split(/\s+/)
                      .filter(Boolean)
                      .slice(0, 2)
                      .map((w) => w[0]?.toUpperCase() ?? "")
                      .join("")}
                  </span>
                  <div className="space-y-2 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-display text-base font-bold text-[#16181C]">
                        <Link
                          to={`/app/personal/alunos/${student.id}`}
                          className="underline-offset-2 hover:text-[#0E7482] hover:underline"
                        >
                          {student.fullName}
                        </Link>
                      </h2>
                      <StatusBadge
                        tone={
                          student.status === "ativo" ? "success" : "neutral"
                        }
                      >
                        {student.status === "ativo" ? "Ativo" : "Pausado"}
                      </StatusBadge>
                      {user && student.userId === user.id && (
                        <StatusBadge tone="brand">
                          Você (sua ficha de aluno)
                        </StatusBadge>
                      )}
                      {!student.userId ? (
                        <StatusBadge tone="warning">
                          Convite pendente
                        </StatusBadge>
                      ) : student.onboardingCompleted ? (
                        <StatusBadge tone="brand">
                          Onboarding concluído
                        </StatusBadge>
                      ) : (
                        <StatusBadge tone="warning">
                          Onboarding pendente
                        </StatusBadge>
                      )}
                      <StatusBadge
                        tone={student.lgpdHealthConsent ? "brand" : "warning"}
                      >
                        <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                        {student.lgpdHealthConsent
                          ? "LGPD ok"
                          : "LGPD pendente"}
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
                        {formatAgeSex(student.birthDate, student.sex)}
                      </span>
                      <span>
                        {student.planName} ({student.frequencyPerWeek}x/sem)
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Phone className="h-3 w-3" aria-hidden="true" />
                        {student.phone}
                      </span>
                      <span>
                        Próx. avaliação:{" "}
                        {formatDatePtBr(student.nextAssessmentDue)}
                      </span>
                    </div>

                    {/* Resumo de Onboarding para o personal prescrever o 1º treino e 1ª avaliação */}
                    {student.onboardingCompleted && student.onboardingData && (
                      <div className="rounded-lg border border-[#b7e6ec] bg-[#f2fafb] p-3 text-xs text-[#16181C] space-y-1">
                        <p className="font-semibold text-[#0E7482]">
                          Resumo do Onboarding · Pronto para prescrever
                        </p>
                        <div className="flex flex-wrap gap-x-4 gap-y-1 text-[#4a5058]">
                          <span>
                            Nível:{" "}
                            <strong>
                              {student.onboardingData.experienceLevel ??
                                "não informado"}
                            </strong>
                          </span>
                          <span>
                            Dias:{" "}
                            <strong>
                              {student.onboardingData.availableDays.join(
                                ", ",
                              ) || "A combinar"}
                            </strong>
                          </span>
                          <span>
                            Turno:{" "}
                            <strong>
                              {student.onboardingData.preferredTime ??
                                "não informado"}
                            </strong>
                          </span>
                          <span>
                            Local:{" "}
                            <strong>
                              {student.onboardingData.trainingLocation ??
                                "não informado"}
                            </strong>
                          </span>
                        </div>
                        {(student.onboardingData.injuries ||
                          student.onboardingData.medicalRestrictions ||
                          !student.onboardingData.parqCleared) && (
                          <p className="flex items-start gap-1.5 text-[#9A5B00] font-medium pt-0.5">
                            <AlertTriangle
                              className="mt-0.5 h-3.5 w-3.5 shrink-0"
                              aria-hidden="true"
                            />
                            <span>
                              Saúde/PAR-Q:{" "}
                              {[
                                student.onboardingData.injuries &&
                                  `Lesões: ${student.onboardingData.injuries}`,
                                student.onboardingData.medicalRestrictions &&
                                  `Restrições: ${student.onboardingData.medicalRestrictions}`,
                                !student.onboardingData.parqCleared &&
                                  "Requer atenção médica (PAR-Q)",
                              ]
                                .filter(Boolean)
                                .join(" · ")}
                            </span>
                          </p>
                        )}
                      </div>
                    )}

                    {student.notes && (
                      <p className="text-xs text-[#4a5058] italic">
                        Obs.: {student.notes}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {!student.userId && (
                      <>
                        <Button
                          type="button"
                          variant="dark"
                          onClick={() => setQrStudent(student)}
                          className="min-h-10 px-3 text-xs"
                        >
                          <QrCode
                            className="h-3.5 w-3.5 text-[#35C8D8]"
                            aria-hidden="true"
                          />
                          Link / QR
                        </Button>
                        <Button
                          type="button"
                          variant="primary"
                          disabled={sendingInviteId === student.id}
                          onClick={() => handleSendInviteEmail(student)}
                          className="min-h-10 px-3 text-xs"
                        >
                          <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                          {sendingInviteId === student.id
                            ? "Enviando..."
                            : "Enviar e-mail"}
                        </Button>
                      </>
                    )}
                    <Link to={`/app/personal/treinos?aluno=${student.id}`}>
                      <Button
                        type="button"
                        variant="secondary"
                        className="min-h-10 px-3 text-xs"
                      >
                        <Dumbbell className="h-3.5 w-3.5" aria-hidden="true" />
                        Treinos
                      </Button>
                    </Link>
                    <Link to={`/app/personal/avaliacoes?aluno=${student.id}`}>
                      <Button
                        type="button"
                        variant="secondary"
                        className="min-h-10 px-3 text-xs"
                      >
                        <ClipboardCheck
                          className="h-3.5 w-3.5"
                          aria-hidden="true"
                        />
                        Avaliação
                      </Button>
                    </Link>
                    <Link to={`/app/personal/evolucao?aluno=${student.id}`}>
                      <Button
                        type="button"
                        variant="secondary"
                        className="min-h-10 px-3 text-xs"
                      >
                        <TrendingUp
                          className="h-3.5 w-3.5"
                          aria-hidden="true"
                        />
                        Evolução
                      </Button>
                    </Link>
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={() => toggleStatus(student)}
                      className="min-h-10 px-3 text-xs"
                    >
                      {student.status === "ativo" ? (
                        <>
                          <UserMinus
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                          Pausar
                        </>
                      ) : (
                        <>
                          <UserCheck
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                          Reativar
                        </>
                      )}
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={() => handleRemoveStudent(student)}
                      aria-label={`Desvincular ${student.fullName}`}
                      className="min-h-10 px-2.5 text-xs text-[#B92B27]"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
