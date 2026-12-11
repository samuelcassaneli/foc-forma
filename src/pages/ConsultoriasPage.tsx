import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  CalendarClock,
  CheckCircle2,
  Clock,
  Dumbbell,
  ExternalLink,
  MapPin,
  Plus,
  Video,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../components/ToastProvider';
import { ConsultoriaRequestForm } from '../components/ConsultoriaRequestForm';
import { dataService, isOwnStudentRecord } from '../services/dataService';
import {
  canMarkDone,
  consultoriaStatusLabel,
  formatConsultoriaWhen,
  groupConsultorias,
  isoToLocalInput,
  joinState,
  localInputToIso,
  safeMeetingUrl,
} from '../domain/consultoria';
import type {
  Consultoria,
  ConsultoriaModo,
  LinkedTrainerSummary,
  Student,
} from '../types/domain';
import { Button, Field, StatusBadge, TextInput } from '../components/ui';

type Tab = 'pendentes' | 'proximas' | 'historico';

const SELECT_CLASS =
  'min-h-11 w-full rounded-lg border border-[#c3cbc6] bg-white px-3 py-2 text-sm text-[#16181C]';
const TEXTAREA_CLASS =
  'w-full rounded-lg border border-[#c3cbc6] bg-white px-3.5 py-2.5 text-sm text-[#16181C] focus:border-[#0E7482] focus:outline-none';

function statusTone(c: Consultoria): 'neutral' | 'brand' | 'success' | 'warning' | 'danger' {
  if (c.status === 'confirmada') return 'brand';
  if (c.status === 'realizada') return 'success';
  if (c.status === 'solicitada') return 'warning';
  return 'neutral';
}

export function ConsultoriasPage() {
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const isTrainer = user?.role === 'personal';

  const [list, setList] = useState<Consultoria[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('pendentes');
  const [now, setNow] = useState(() => new Date());
  const [busyId, setBusyId] = useState<string | null>(null);

  // Aluno: personal vinculado e formulário de pedido (inclui "pedir no horário sugerido")
  const [trainer, setTrainer] = useState<LinkedTrainerSummary | null>(null);
  const [requestFor, setRequestFor] = useState<{
    personalId: string;
    personalNome: string;
    dataHora?: string;
    modo?: ConsultoriaModo;
    objetivo?: string;
  } | null>(null);

  // Personal: agendar direto para um aluno
  const [students, setStudents] = useState<Student[]>([]);
  const [showSchedule, setShowSchedule] = useState(false);

  const load = async () => {
    if (!user) return;
    setLoadError(null);
    try {
      setList(await dataService.listConsultorias(user));
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Erro ao carregar consultorias.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    if (!user) return;
    if (user.role === 'aluno') {
      // Aluno de si mesmo (conta dupla): sem consultoria consigo
      if (user.selfCoached) setTrainer(null);
      else dataService.getMyTrainerSummary(user).then(setTrainer).catch(() => setTrainer(null));
    } else if (user.role === 'personal') {
      dataService
        .listStudents(user)
        .then((list) => setStudents(list.filter((s) => !isOwnStudentRecord(user, s))))
        .catch(() => setStudents([]));
    }
  }, [user?.id]);

  // Relógio para liberar o botão Entrar sem recarregar
  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(t);
  }, []);

  const groups = groupConsultorias(list, now);
  // Sem pedidos pendentes, abre direto em Próximas
  useEffect(() => {
    if (!loading && tab === 'pendentes' && groups.pendentes.length === 0 && groups.proximas.length > 0) {
      setTab('proximas');
    }
  }, [loading]);

  const run = async (id: string, action: () => Promise<void>, success: string) => {
    setBusyId(id);
    try {
      await action();
      toast.success(success);
      await load();
    } catch (err) {
      toast.error('Não foi possível concluir', err instanceof Error ? err.message : 'Tente novamente.');
    } finally {
      setBusyId(null);
    }
  };

  const handleCreateWorkout = async (c: Consultoria) => {
    if (!user) return;
    setBusyId(c.id);
    try {
      const { student, created } = await dataService.ensureStudentForConsultoria(user, c);
      if (created) {
        toast.success(
          'Aluno cadastrado',
          `${student.fullName} recebeu o convite. Monte o treino agora; ele vê quando aceitar.`
        );
      }
      navigate(`/app/personal/treinos?aluno=${encodeURIComponent(student.id)}`);
    } catch (err) {
      toast.error('Não foi possível abrir o treino', err instanceof Error ? err.message : 'Tente novamente.');
    } finally {
      setBusyId(null);
    }
  };

  if (!user) return null;
  const shown = groups[tab];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#16181C] sm:text-3xl">
            {isTrainer ? 'Consultorias' : 'Minhas consultorias'}
          </h1>
          <p className="mt-1 text-sm text-[#4a5058]">
            {isTrainer
              ? 'Pedidos de alunos, próximas conversas e histórico. Confirme colando o link da sala (Meet, Zoom) ou o local.'
              : 'Converse com o personal por videochamada ou presencialmente. O link aparece aqui depois da confirmação.'}
          </p>
        </div>
        {isTrainer ? (
          <Button
            type="button"
            variant={showSchedule ? 'secondary' : 'dark'}
            onClick={() => setShowSchedule((v) => !v)}
          >
            {showSchedule ? <X className="h-4 w-4" aria-hidden="true" /> : <Plus className="h-4 w-4" aria-hidden="true" />}
            {showSchedule ? 'Fechar' : 'Agendar para um aluno'}
          </Button>
        ) : (
          trainer &&
          !requestFor && (
            <Button
              type="button"
              variant="dark"
              onClick={() => setRequestFor({ personalId: trainer.id, personalNome: trainer.fullName })}
            >
              <CalendarClock className="h-4 w-4" aria-hidden="true" />
              Agendar consultoria com meu personal
            </Button>
          )
        )}
      </div>

      {isTrainer && showSchedule && (
        <TrainerScheduleForm
          students={students}
          onDone={async () => {
            setShowSchedule(false);
            setTab('proximas');
            await load();
          }}
        />
      )}

      {!isTrainer && requestFor && (
        <ConsultoriaRequestForm
          personalId={requestFor.personalId}
          personalNome={requestFor.personalNome}
          initialDataHora={requestFor.dataHora}
          initialModo={requestFor.modo}
          initialObjetivo={requestFor.objetivo}
          onCancel={() => setRequestFor(null)}
          onDone={async () => {
            setRequestFor(null);
            setTab('pendentes');
            await load();
          }}
        />
      )}

      {!isTrainer && user?.selfCoached && (
        <p className="rounded-xl border border-[#dce1de] bg-white p-4 text-sm text-[#4a5058]">
          Você é o seu próprio personal, então não há consultoria consigo mesmo. Para uma consultoria
          com outro profissional, escolha um em{' '}
          <Link to="/app/personais" className="font-semibold text-[#0E7482] hover:underline">
            Encontre seu personal
          </Link>
          .
        </p>
      )}

      {!isTrainer && !trainer && !user?.selfCoached && (
        <p className="rounded-xl border border-[#dce1de] bg-white p-4 text-sm text-[#4a5058]">
          Ainda sem personal? Escolha um em{' '}
          <Link to="/app/personais" className="font-semibold text-[#0E7482] hover:underline">
            Encontre seu personal
          </Link>{' '}
          e toque em "Agendar consultoria" no perfil dele.
        </p>
      )}

      {loadError && (
        <div role="alert" className="rounded-xl border border-[#f2d6a6] bg-[#fef4e4] p-4 text-sm text-[#9A5B00]">
          {loadError}
        </div>
      )}

      <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Consultorias">
        {(
          [
            ['pendentes', isTrainer ? `Pendentes (${groups.pendentes.length})` : `Aguardando (${groups.pendentes.length})`],
            ['proximas', `Próximas (${groups.proximas.length})`],
            ['historico', `Histórico (${groups.historico.length})`],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            onClick={() => setTab(key)}
            className={`min-h-9 rounded-lg border px-3 text-xs font-medium transition-colors ${
              tab === key
                ? 'border-[#16181C] bg-[#16181C] text-white'
                : 'border-[#dce1de] bg-white text-[#4a5058] hover:border-[#0E7482]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {!loading && shown.length === 0 && (
        <div className="rounded-xl border border-[#dce1de] bg-white p-8 text-center">
          <CalendarClock className="mx-auto h-6 w-6 text-[#646c75]" aria-hidden="true" />
          <p className="mt-2 text-sm font-semibold text-[#16181C]">Nada por aqui</p>
          <p className="mt-1 text-xs text-[#4a5058]">
            {tab === 'pendentes'
              ? isTrainer
                ? 'Quando um aluno pedir consultoria, o pedido aparece aqui.'
                : 'Seus pedidos aguardando confirmação aparecem aqui.'
              : tab === 'proximas'
                ? 'Nenhuma consultoria confirmada.'
                : 'Consultorias realizadas, recusadas e canceladas aparecem aqui.'}
          </p>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {shown.map((c) => (
          <ConsultoriaCard
            key={c.id}
            c={c}
            now={now}
            isTrainer={isTrainer}
            busy={busyId === c.id}
            onConfirm={(sala) =>
              run(c.id, () => dataService.confirmarConsultoria(user, c.id, sala), 'Consultoria confirmada')
            }
            onRefuse={(msg, sugestao) =>
              run(c.id, () => dataService.recusarConsultoria(user, c.id, msg, sugestao), 'Resposta enviada ao aluno')
            }
            onCancel={(motivo) =>
              run(c.id, () => dataService.cancelarConsultoria(user, c.id, motivo), 'Consultoria cancelada')
            }
            onDone={(notes) =>
              run(c.id, () => dataService.concluirConsultoria(user, c.id, notes), 'Consultoria registrada')
            }
            onCreateWorkout={() => handleCreateWorkout(c)}
            onRequestSuggested={() =>
              setRequestFor({
                personalId: c.personalId,
                personalNome: c.personalNome,
                dataHora: c.horarioSugerido,
                modo: c.modo,
                objetivo: c.objetivo,
              })
            }
          />
        ))}
      </div>
    </div>
  );
}

type CardMode = 'idle' | 'confirmar' | 'recusar' | 'cancelar' | 'concluir';

function ConsultoriaCard({
  c,
  now,
  isTrainer,
  busy,
  onConfirm,
  onRefuse,
  onCancel,
  onDone,
  onCreateWorkout,
  onRequestSuggested,
}: {
  c: Consultoria;
  now: Date;
  isTrainer: boolean;
  busy: boolean;
  onConfirm: (sala: { link?: string; local?: string }) => void;
  onRefuse: (mensagem: string, sugestao: string | null) => void;
  onCancel: (motivo?: string) => void;
  onDone: (anotacoes?: string) => void;
  onCreateWorkout: () => void;
  onRequestSuggested: () => void;
}) {
  const [mode, setMode] = useState<CardMode>('idle');
  const [link, setLink] = useState('');
  const [local, setLocal] = useState('');
  const [mensagem, setMensagem] = useState('');
  const [sugestao, setSugestao] = useState('');
  const [motivo, setMotivo] = useState('');
  const [anotacoes, setAnotacoes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const join = joinState(c, now);
  const meetingUrl = safeMeetingUrl(c.linkReuniao);
  const other = isTrainer ? c.alunoNome : c.personalNome;
  const future = new Date(c.dataHora).getTime() > now.getTime();
  const canCancel = (c.status === 'solicitada' && future) || (c.status === 'confirmada' && join !== 'encerrado');

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (mode === 'confirmar') {
      if (c.modo === 'online' && !/^https:\/\/\S+$/i.test(link.trim())) {
        setFormError('Cole o link da sala começando com https:// (Meet, Zoom...).');
        return;
      }
      if (c.modo === 'presencial' && local.trim().length < 3) {
        setFormError('Informe o local da consultoria.');
        return;
      }
      onConfirm(c.modo === 'online' ? { link } : { local });
    } else if (mode === 'recusar') {
      if (mensagem.trim().length < 3) {
        setFormError('Escreva uma mensagem para o aluno (ex.: sugestão de outro horário).');
        return;
      }
      onRefuse(mensagem, localInputToIso(sugestao));
    } else if (mode === 'cancelar') {
      onCancel(motivo);
    } else if (mode === 'concluir') {
      onDone(anotacoes);
    }
    setMode('idle');
  };

  return (
    <article
      aria-label={`Consultoria com ${other}`}
      className="rounded-xl border border-[#dce1de] bg-white p-5 space-y-3"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs text-[#4a5058]">{isTrainer ? 'Aluno' : 'Personal'}</p>
          <h2 className="truncate font-display text-base font-bold text-[#16181C]">{other}</h2>
        </div>
        <StatusBadge tone={statusTone(c)}>{consultoriaStatusLabel(c, now)}</StatusBadge>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#4a5058]">
        <span className="inline-flex items-center gap-1 font-medium text-[#16181C]">
          <CalendarClock className="h-3.5 w-3.5 text-[#0E7482]" aria-hidden="true" />
          {formatConsultoriaWhen(c.dataHora)}
        </span>
        <span className="inline-flex items-center gap-1 tabular-nums">
          <Clock className="h-3.5 w-3.5" aria-hidden="true" />
          {c.duracaoMin} min
        </span>
        <span className="inline-flex items-center gap-1">
          {c.modo === 'online' ? (
            <Video className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          {c.modo === 'online' ? 'Online' : 'Presencial'}
        </span>
      </div>

      <p className="text-sm text-[#16181C]">
        <span className="text-xs font-medium text-[#4a5058]">Objetivo: </span>
        {c.objetivo}
      </p>

      {c.status === 'confirmada' && c.modo === 'presencial' && c.local && (
        <p className="text-sm text-[#16181C]">
          <span className="text-xs font-medium text-[#4a5058]">Local: </span>
          {c.local}
        </p>
      )}

      {c.status === 'recusada' && (
        <div className="rounded-lg bg-[#fef4e4] p-3 text-sm text-[#9A5B00] space-y-1">
          {c.respostaPersonal && <p>{c.respostaPersonal}</p>}
          {c.horarioSugerido && (
            <p className="font-medium">Horário sugerido: {formatConsultoriaWhen(c.horarioSugerido)}</p>
          )}
        </div>
      )}

      {c.status === 'cancelada' && c.motivoCancelamento && (
        <p className="text-xs text-[#4a5058]">Motivo: {c.motivoCancelamento}</p>
      )}

      {c.status === 'realizada' && c.anotacoesPersonal && (
        <div className="rounded-lg bg-[#eef1f0] p-3 text-sm text-[#16181C]">
          <p className="text-xs font-medium text-[#4a5058]">Anotações do personal</p>
          <p className="mt-1 whitespace-pre-line">{c.anotacoesPersonal}</p>
        </div>
      )}

      {/* Entrar na consultoria (online confirmada): libera 15 min antes */}
      {c.status === 'confirmada' && c.modo === 'online' && meetingUrl && join !== 'encerrado' && (
        join === 'liberado' ? (
          <a
            href={meetingUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-[#0E7482] px-4 text-sm font-medium text-white hover:bg-[#0b616d]"
          >
            <ExternalLink className="h-4 w-4" aria-hidden="true" />
            Entrar na consultoria
          </a>
        ) : (
          <div className="space-y-1">
            <Button type="button" variant="secondary" disabled>
              <ExternalLink className="h-4 w-4" aria-hidden="true" />
              Entrar na consultoria
            </Button>
            <p className="text-xs text-[#4a5058]">O botão libera 15 minutos antes do horário.</p>
          </div>
        )
      )}

      {mode !== 'idle' && (
        <form onSubmit={submit} className="space-y-3 rounded-lg border border-[#dce1de] p-3">
          {mode === 'confirmar' &&
            (c.modo === 'online' ? (
              <Field
                label="Link da sala (Meet, Zoom...)"
                htmlFor={`link-${c.id}`}
                helper="Crie a sala na sua conta e cole o link. O aluno só vê depois de confirmar."
              >
                <TextInput
                  id={`link-${c.id}`}
                  inputMode="url"
                  autoComplete="off"
                  value={link}
                  onChange={(e) => setLink(e.target.value)}
                  placeholder="https://meet.google.com/..."
                />
              </Field>
            ) : (
              <Field label="Local da consultoria" htmlFor={`local-${c.id}`}>
                <TextInput
                  id={`local-${c.id}`}
                  required
                  value={local}
                  onChange={(e) => setLocal(e.target.value)}
                  placeholder="Ex.: Academia Centro, Rua X, 100"
                />
              </Field>
            ))}
          {mode === 'recusar' && (
            <>
              <Field label="Mensagem para o aluno" htmlFor={`msg-${c.id}`}>
                <textarea
                  id={`msg-${c.id}`}
                  rows={2}
                  maxLength={500}
                  value={mensagem}
                  onChange={(e) => setMensagem(e.target.value)}
                  placeholder="Ex.: Nesse horário não consigo. Pode ser quinta às 18h?"
                  className={TEXTAREA_CLASS}
                />
              </Field>
              <Field label="Sugerir outro horário (opcional)" htmlFor={`sug-${c.id}`}>
                <TextInput
                  id={`sug-${c.id}`}
                  type="datetime-local"
                  value={sugestao}
                  onChange={(e) => setSugestao(e.target.value)}
                />
              </Field>
            </>
          )}
          {mode === 'cancelar' && (
            <Field label="Motivo (opcional)" htmlFor={`mot-${c.id}`}>
              <TextInput
                id={`mot-${c.id}`}
                maxLength={500}
                value={motivo}
                onChange={(e) => setMotivo(e.target.value)}
              />
            </Field>
          )}
          {mode === 'concluir' && (
            <Field
              label="Anotações rápidas"
              htmlFor={`notas-${c.id}`}
              helper="O aluno também vê estas anotações."
            >
              <textarea
                id={`notas-${c.id}`}
                rows={3}
                maxLength={4000}
                value={anotacoes}
                onChange={(e) => setAnotacoes(e.target.value)}
                placeholder="Ex.: foco em pernas, 3x por semana, dor no joelho esquerdo"
                className={TEXTAREA_CLASS}
              />
            </Field>
          )}
          {formError && (
            <p role="alert" className="text-sm font-medium text-[#B92B27]">
              {formError}
            </p>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setMode('idle')}>
              Voltar
            </Button>
            <Button type="submit" variant={mode === 'cancelar' ? 'danger' : 'primary'} disabled={busy}>
              {mode === 'confirmar'
                ? 'Confirmar consultoria'
                : mode === 'recusar'
                  ? 'Enviar resposta'
                  : mode === 'cancelar'
                    ? 'Cancelar consultoria'
                    : 'Salvar como realizada'}
            </Button>
          </div>
        </form>
      )}

      {mode === 'idle' && (
        <div className="flex flex-wrap gap-2 pt-1">
          {isTrainer && c.status === 'solicitada' && future && (
            <>
              <Button type="button" variant="primary" disabled={busy} onClick={() => setMode('confirmar')}>
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                Confirmar
              </Button>
              <Button type="button" variant="secondary" disabled={busy} onClick={() => setMode('recusar')}>
                Recusar ou sugerir horário
              </Button>
            </>
          )}
          {isTrainer && canMarkDone(c, now) && (
            <Button type="button" variant="dark" disabled={busy} onClick={() => setMode('concluir')}>
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              Marcar como realizada
            </Button>
          )}
          {isTrainer && c.status === 'realizada' && (
            <Button type="button" variant="primary" disabled={busy} onClick={onCreateWorkout}>
              <Dumbbell className="h-4 w-4" aria-hidden="true" />
              Criar treino para este aluno
            </Button>
          )}
          {!isTrainer && c.status === 'recusada' && c.horarioSugerido &&
            new Date(c.horarioSugerido).getTime() > now.getTime() + 30 * 60_000 && (
              <Button type="button" variant="primary" onClick={onRequestSuggested}>
                Pedir no horário sugerido
              </Button>
            )}
          {canCancel && (
            <Button type="button" variant="ghost" disabled={busy} onClick={() => setMode('cancelar')}>
              Cancelar
            </Button>
          )}
        </div>
      )}
    </article>
  );
}

/** Personal agenda direto para um aluno dele (só alunos com conta). Já nasce confirmada. */
function TrainerScheduleForm({
  students,
  onDone,
}: {
  students: Student[];
  onDone: () => void | Promise<void>;
}) {
  const { user } = useAuth();
  const toast = useToast();
  const withAccount = students.filter((s) => Boolean(s.userId));
  const [studentId, setStudentId] = useState('');
  const [dataHora, setDataHora] = useState('');
  const [modo, setModo] = useState<ConsultoriaModo>('online');
  const [link, setLink] = useState('');
  const [local, setLocal] = useState('');
  const [objetivo, setObjetivo] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!studentId && withAccount[0]) setStudentId(withAccount[0].id);
  }, [withAccount.length]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setError(null);
    const iso = localInputToIso(dataHora);
    if (!studentId) return setError('Escolha o aluno.');
    if (!iso || new Date(iso).getTime() < Date.now()) return setError('Escolha um horário futuro.');
    if (modo === 'online' && !/^https:\/\/\S+$/i.test(link.trim())) {
      return setError('Cole o link da sala começando com https:// (Meet, Zoom...).');
    }
    if (modo === 'presencial' && local.trim().length < 3) return setError('Informe o local.');
    if (objetivo.trim().length < 3) return setError('Descreva o objetivo da consultoria.');
    setSaving(true);
    try {
      await dataService.agendarConsultoriaParaAluno(user, {
        studentId,
        dataHora: iso,
        modo,
        objetivo,
        link: modo === 'online' ? link : undefined,
        local: modo === 'presencial' ? local : undefined,
      });
      toast.success('Consultoria agendada', 'O aluno foi avisado.');
      await onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível agendar.');
    } finally {
      setSaving(false);
    }
  };

  if (withAccount.length === 0) {
    return (
      <p className="rounded-xl border border-[#dce1de] bg-white p-4 text-sm text-[#4a5058]">
        Nenhum aluno com conta ainda. Quando o aluno aceitar o convite, você pode agendar por aqui.
      </p>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      aria-label="Agendar consultoria para um aluno"
      className="rounded-xl border border-[#c3cbc6] bg-white p-5 space-y-4"
    >
      <h2 className="font-display text-lg font-bold text-[#16181C]">Agendar para um aluno</h2>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Field label="Aluno" htmlFor="ag-aluno">
          <select
            id="ag-aluno"
            value={studentId}
            onChange={(e) => setStudentId(e.target.value)}
            className={SELECT_CLASS}
          >
            {withAccount.map((s) => (
              <option key={s.id} value={s.id}>
                {s.fullName}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Data e horário" htmlFor="ag-data">
          <TextInput
            id="ag-data"
            type="datetime-local"
            required
            min={isoToLocalInput(new Date().toISOString())}
            value={dataHora}
            onChange={(e) => setDataHora(e.target.value)}
          />
        </Field>
        <Field label="Modo" htmlFor="ag-modo">
          <select
            id="ag-modo"
            value={modo}
            onChange={(e) => setModo(e.target.value as ConsultoriaModo)}
            className={SELECT_CLASS}
          >
            <option value="online">Online (videochamada)</option>
            <option value="presencial">Presencial</option>
          </select>
        </Field>
      </div>
      {modo === 'online' ? (
        <Field label="Link da sala (Meet, Zoom...)" htmlFor="ag-link">
          <TextInput
            id="ag-link"
            inputMode="url"
            autoComplete="off"
            value={link}
            onChange={(e) => setLink(e.target.value)}
            placeholder="https://meet.google.com/..."
          />
        </Field>
      ) : (
        <Field label="Local" htmlFor="ag-local">
          <TextInput id="ag-local" value={local} onChange={(e) => setLocal(e.target.value)} />
        </Field>
      )}
      <Field label="Objetivo" htmlFor="ag-objetivo">
        <TextInput
          id="ag-objetivo"
          maxLength={500}
          value={objetivo}
          onChange={(e) => setObjetivo(e.target.value)}
          placeholder="Ex.: revisão do treino, nova avaliação"
        />
      </Field>
      {error && (
        <p role="alert" className="text-sm font-medium text-[#B92B27]">
          {error}
        </p>
      )}
      <div className="flex justify-end">
        <Button type="submit" variant="primary" disabled={saving}>
          {saving ? 'Agendando...' : 'Agendar consultoria'}
        </Button>
      </div>
    </form>
  );
}
