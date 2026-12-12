import { BankPixSettings } from '../components/BankPixSettings';
import { Collapse } from '../components/Motion';
import { PaymentPixPanel } from '../components/PaymentPixPanel';
import { receivedThisMonth, normalizePixKey } from '../domain/pix';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { LinkButton } from '../components/shared/LinkButton';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  ExternalLink,
  Plus,
  Send,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../components/ToastProvider';
import { EmptyStudentState } from '../components/EmptyStudentState';
import { dataService, isOwnStudentRecord } from '../services/dataService';
import type {
  PaymentMethod,
  PaymentStatus,
  Student,
  StudentPayment,
} from '../types/domain';
import { PageSkeleton, Card, Button, Field, formatDatePtBr, StatusBadge, TextInput, SelectInput, Chip, EmptyState } from '../components/ui';
import { currentMonthIsoLocal, todayIsoLocal } from '../lib/dates';

function formatBrl(cents: number): string {
  return (cents / 100).toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  });
}

const STATUS_META: Record<
  PaymentStatus,
  { label: string; tone: 'success' | 'warning' | 'danger' | 'brand' }
> = {
  pago: { label: 'Em dia (Pago)', tone: 'success' },
  pendente: { label: 'A vencer', tone: 'warning' },
  atrasado: { label: 'Inadimplente', tone: 'danger' },
  aguardando_confirmacao: { label: 'Aguardando confirmação', tone: 'brand' },
};

export function PaymentsPage() {
  const { user, refreshSession } = useAuth();
  const toast = useToast();
  const isTrainer = user?.role === 'personal';

  const [students, setStudents] = useState<Student[]>([]);
  const [payments, setPayments] = useState<StudentPayment[]>([]);
  const [hasOwnRecord, setHasOwnRecord] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [migrationWarning, setMigrationWarning] = useState<string | null>(null);
  const [filterStatus, setFilterStatus] = useState<'todos' | PaymentStatus>('todos');
  const [showForm, setShowForm] = useState(false);

  // Formulário de nova cobrança (Personal)
  const [studentId, setStudentId] = useState('');
  const [referenceMonth, setReferenceMonth] = useState(currentMonthIsoLocal());
  const [description, setDescription] = useState('Mensalidade acompanhamento personal');
  const [amountReais, setAmountReais] = useState('350');
  const [dueDate, setDueDate] = useState(() => {
    const today = todayIsoLocal();
    const day = Number(today.slice(8, 10));
    return `${today.slice(0, 8)}${String(Math.min(28, day + 5)).padStart(2, '0')}`;
  });
  const [pixKey, setPixKey] = useState(user?.pixKey || '');
  const [settingsKey, setSettingsKey] = useState(user?.pixKey || '');
  const [receiverName, setReceiverName] = useState(user?.pixReceiverName || user?.fullName || '');
  const [savingPix, setSavingPix] = useState(false);
  useEffect(() => {
    setSettingsKey(user?.pixKey || '');
    setPixKey(user?.pixKey || '');
    setReceiverName(user?.pixReceiverName || user?.fullName || '');
  }, [user?.id, user?.pixKey, user?.pixReceiverName, user?.fullName]);
  const savePix = async (event: FormEvent) => {
    event.preventDefault();
    if (!user) return;
    setSavingPix(true);
    try {
      await dataService.updatePixSettings(user, { pixKey: settingsKey, pixReceiverName: receiverName });
      setSettingsKey(normalizePixKey(settingsKey));
      setPixKey(normalizePixKey(settingsKey));
      await refreshSession();
      toast.success('Pix salvo', 'A chave está disponível para novas cobranças.');
    } catch (error) {
      toast.error('Não foi possível salvar o Pix', error instanceof Error ? error.message : 'Tente novamente.');
    } finally { setSavingPix(false); }
  };
  const [checkoutUrl, setCheckoutUrl] = useState('');
  const [saving, setSaving] = useState(false);

  // Estado para o aluno informar pagamento
  const [notifyingId, setNotifyingId] = useState<string | null>(null);
  const [receiptNotes, setReceiptNotes] = useState<Record<string, string>>({});

  const loadData = async () => {
    if (!user) return;
    setLoading(true);
    setMigrationWarning(null);
    setLoadFailed(false);
    // Alunos e cobranças carregam separados: falha em uma não esvazia a outra
    // (antes, erro em listPayments zerava os alunos e mostrava "Nenhum aluno cadastrado").
    const [stRes, payRes] = await Promise.allSettled([
      dataService.listStudents(user),
      dataService.listPayments(user),
    ]);
    if (stRes.status === 'fulfilled') {
      // Sem cobrança para si mesmo: a própria ficha de aluno (conta dupla) fica fora da lista
      setHasOwnRecord(stRes.value.some(s => isOwnStudentRecord(user, s)));
      const billable = stRes.value.filter((s) => !isOwnStudentRecord(user, s));
      setStudents(billable);
      if (!studentId && billable[0]) setStudentId(billable[0].id);
    }
    if (payRes.status === 'fulfilled') setPayments(payRes.value);
    const failed = [stRes, payRes].find((r) => r.status === 'rejected') as
      | PromiseRejectedResult
      | undefined;
    if (failed) {
      const msg = failed.reason instanceof Error ? failed.reason.message : 'Erro ao carregar pagamentos.';
      if (msg.includes('003_priority_high_features.sql')) {
        setMigrationWarning(msg);
      } else {
        setLoadFailed(true);
        toast.error('Erro ao carregar financeiro', msg);
      }
    }
    setLoading(false);
  };

  useEffect(() => {
    loadData();
  }, [user]);

  const studentNameById = useMemo(
    () => new Map(students.map((s) => [s.id, s.fullName])),
    [students]
  );

  const summary = useMemo(() => {
    let paidCents = 0;
    let openCents = 0;
    let overdueCents = 0;
    let overdueCount = 0;

    for (const p of payments) {
      if (p.status === 'pago') paidCents += p.amountCents;
      else if (p.status === 'atrasado') {
        overdueCents += p.amountCents;
        overdueCount += 1;
      } else {
        openCents += p.amountCents;
      }
    }
    return { paidCents, openCents, overdueCents, overdueCount };
  }, [payments]);

  const filteredPayments = payments.filter(
    (p) => filterStatus === 'todos' || p.status === filterStatus
  );

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || !studentId) {
      toast.warning('Selecione um aluno', 'Cadastre um aluno antes de lançar uma cobrança.');
      return;
    }
    const parsedAmount = Number(amountReais.replace(',', '.'));
    if (Number.isNaN(parsedAmount) || parsedAmount <= 0) {
      toast.warning('Valor inválido', 'Informe um valor maior que zero.');
      return;
    }
    setSaving(true);
    try {
      await dataService.createPayment(user, {
        studentId,
        referenceMonth,
        description,
        amountCents: Math.round(parsedAmount * 100),
        dueDate,
        pixKey,
        checkoutUrl,
      });
      toast.success(
        'Cobrança registrada',
        'O aluno já pode visualizar e pagar diretamente na aba Pagamentos dele.'
      );
      setShowForm(false);
      await loadData();
    } catch (err) {
      toast.error(
        'Erro ao criar cobrança',
        err instanceof Error ? err.message : 'Tente novamente.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleTrainerMarkPaid = async (payment: StudentPayment, method: PaymentMethod = 'pix') => {
    if (!user) return;
    try {
      await dataService.updatePaymentStatus(user, payment.id, {
        status: 'pago',
        paymentMethod: method,
      });
      toast.success('Pagamento confirmado', 'Mensalidade marcada como em dia.');
      await loadData();
    } catch (err) {
      toast.error(
        'Erro ao atualizar status',
        err instanceof Error ? err.message : 'Tente novamente.'
      );
    }
  };

  const handleCopyPix = async (key: string) => {
    try {
      await navigator.clipboard.writeText(key);
      toast.success('Chave Pix copiada', 'Cole no aplicativo do seu banco para concluir o pagamento.');
    } catch {
      toast.info('Chave Pix', key);
    }
  };

  const handleStudentNotify = async (payment: StudentPayment) => {
    if (!user) return;
    setNotifyingId(payment.id);
    try {
      await dataService.studentNotifyPayment(user, payment.id, {
        paymentMethod: 'pix',
        receiptNote: receiptNotes[payment.id] || 'Pago via Pix no app',
      });
      toast.success(
        'Pagamento informado!',
        'Seu personal trainer recebeu o aviso para confirmar a baixa.'
      );
      await loadData();
    } catch (err) {
      toast.error(
        'Não foi possível informar pagamento',
        err instanceof Error ? err.message : 'Tente novamente.'
      );
    } finally {
      setNotifyingId(null);
    }
  };

  // Conta dupla: aluno de si mesmo não tem mensalidade (rota direta cai aqui)
  if (!isTrainer && user?.selfCoached) {
    return (
      <div className="space-y-4">
        <h1 className="font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">
          Meus Pagamentos
        </h1>
        <Card className="p-5 text-sm text-ink-secondary">
          Sem cobrança: você é o seu próprio personal. Mensalidades aparecem aqui só quando outro
          personal acompanha você.
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">
            {isTrainer ? 'Gestão de Pagamentos' : 'Meus Pagamentos'}
          </h1>
          <p className="mt-1 text-sm text-ink-secondary">
            {isTrainer
              ? 'Controle quem pagou, quem está em dia e quem está inadimplente, com Pix e link para o aluno pagar no app.'
              : 'Acompanhe suas mensalidades, copie a chave Pix ou pague pelo link do seu personal.'}
          </p>
        </div>

        {isTrainer && (
          <Button
            type="button"
            variant={showForm ? 'secondary' : 'dark'}
            onClick={() => {
              if (students.length === 0) {
                toast.warning(
                  'Cadastre um aluno primeiro',
                  'É necessário ter pelo menos um aluno cadastrado para gerar cobranças.'
                );
                return;
              }
              setShowForm((prev) => !prev);
            }}
          >
            {showForm ? (
              <>
                <X className="h-4 w-4" aria-hidden="true" />
                Fechar
              </>
            ) : (
              <>
                <Plus className="h-4 w-4" aria-hidden="true" />
                Nova cobrança
              </>
            )}
          </Button>
        )}
      </div>

      {migrationWarning && (
        <div
          role="alert"
          className="rounded-card border border-warning-line bg-warning-soft p-4 text-sm text-warning"
        >
          <p className="font-semibold">Financeiro indisponível</p>
          <p className="mt-1 text-xs">Não foi possível carregar as cobranças. Tente novamente mais tarde.</p>
        </div>
      )}

      {loading && <PageSkeleton label="Carregando pagamentos..." />}
      {loadFailed && <Button onClick={loadData} variant="secondary">Tentar carregar pagamentos novamente</Button>}
      {/* Indicadores Financeiros (Personal) */}
      {isTrainer && !loading && !loadFailed && !migrationWarning && (
        <section
          aria-label="Resumo financeiro"
          className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4 tabular-nums"
        >
          <Card className="p-4">
            <div className="flex items-center justify-between text-xs font-medium text-ink-secondary">
              <span>Recebido (em dia)</span>
              <CheckCircle2 className="h-4 w-4 text-success" aria-hidden="true" />
            </div>
            <p className="mt-2 font-display text-2xl font-bold text-success">
              {formatBrl(summary.paidCents)}
            </p>
          </Card>
          <Card className="p-4">
            <p className="text-xs font-medium text-ink-secondary">Recebido no mês</p>
            <p className="mt-2 font-display text-2xl font-bold text-success">{formatBrl(receivedThisMonth(payments))}</p>
            <p className="mt-1 text-xs text-ink-secondary">Pela data de confirmação</p>
          </Card>
          <Card className="p-4">
            <div className="flex items-center justify-between text-xs font-medium text-ink-secondary">
              <span>A vencer / Aguardando</span>
              <Clock className="h-4 w-4 text-warning" aria-hidden="true" />
            </div>
            <p className="mt-2 font-display text-2xl font-bold text-ink">
              {formatBrl(summary.openCents)}
            </p>
          </Card>
          <Card className="p-4">
            <div className="flex items-center justify-between text-xs font-medium text-ink-secondary">
              <span>Inadimplentes ({summary.overdueCount})</span>
              <AlertCircle
                className={`h-4 w-4 ${summary.overdueCents > 0 ? 'text-danger' : 'text-ink-muted'}`}
                aria-hidden="true"
              />
            </div>
            <p
              data-testid="overdue-total"
              className={`mt-2 font-display text-2xl font-bold ${
                summary.overdueCents > 0 ? 'text-danger' : 'text-ink'
              }`}
            >
              {formatBrl(summary.overdueCents)}
            </p>
          </Card>
        </section>
      )}

      {isTrainer && (
        <Card as="form" onSubmit={savePix} className="space-y-4 p-5">
          <div><h2 className="font-display text-lg font-bold text-ink">Configuração do Pix</h2>
            <p className="mt-1 text-sm text-ink-secondary">Cadastre a chave e o nome como aparecem na conta que recebe os pagamentos. Ao usar o QR do banco, essa chave fica disponível como alternativa para o aluno.</p></div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Chave Pix" htmlFor="settings-pix-key"><TextInput id="settings-pix-key" required maxLength={77} value={settingsKey} onChange={e => setSettingsKey(e.target.value)} placeholder="CPF, CNPJ, e-mail, telefone com +55 ou chave aleatória" /></Field>
            <Field label="Nome do recebedor" htmlFor="settings-pix-name"><TextInput id="settings-pix-name" required maxLength={100} value={receiverName} onChange={e => setReceiverName(e.target.value)} /></Field>
          </div>
          <Button type="submit" variant="primary" disabled={savingPix}>{savingPix ? 'Salvando Pix...' : 'Salvar Pix'}</Button>
        </Card>
      )}

      {isTrainer && user && <BankPixSettings key={user.id} trainerId={user.id} onSaved={() => { void loadData(); }} />}

      {isTrainer && !loading && students.length === 0 && !migrationWarning && !loadFailed ? (
        <EmptyStudentState
          title={hasOwnRecord ? "Nenhum aluno para cobrar" : "Nenhum aluno cadastrado para controle financeiro"}
          description={hasOwnRecord ? "Sua própria ficha não recebe cobranças e fica fora do financeiro. Cadastre outros alunos para lançar mensalidades." : "Cadastre seu primeiro aluno para lançar mensalidades e acompanhar os pagamentos."}
          actionLabel="Cadastrar primeiro aluno"
        />
      ) : null}

      {/* Formulário Nova Cobrança (Personal) */}
      <Collapse open={Boolean(isTrainer && showForm && students.length > 0)}><Card as="form" onSubmit={handleCreate} className="p-6 space-y-4 border-border-strong!">
          <h2 className="font-display text-lg font-bold text-ink">
            Lançar mensalidade / cobrança
          </h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Field label="Aluno" htmlFor="pay-student">
              <SelectInput
                id="pay-student"
                value={studentId}
                onChange={(e) => setStudentId(e.target.value)}
              >
                {students.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.fullName}
                  </option>
                ))}
              </SelectInput>
            </Field>
            <Field label="Mês de referência" htmlFor="pay-month">
              <TextInput
                id="pay-month"
                type="month"
                required
                value={referenceMonth}
                onChange={(e) => setReferenceMonth(e.target.value)}
              />
            </Field>
            <Field label="Vencimento" htmlFor="pay-due">
              <TextInput
                id="pay-due"
                type="date"
                required
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
              />
            </Field>
            <Field label="Descrição" htmlFor="pay-desc">
              <TextInput
                id="pay-desc"
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </Field>
            <Field label="Valor (R$)" htmlFor="pay-val">
              <TextInput
                id="pay-val"
                required
                value={amountReais}
                onChange={(e) => setAmountReais(e.target.value)}
                placeholder="350,00"
              />
            </Field>
            <Field
              label="Chave Pix (para o aluno pagar no app)"
              htmlFor="pay-pix"
            >
              <TextInput
                id="pay-pix"
                value={pixKey}
                onChange={(e) => setPixKey(e.target.value)}
                placeholder="E-mail, CPF, CNPJ ou chave aleatória"
              />
            </Field>
          </div>
          <Field
            label="Link de pagamento externo (opcional — Mercado Pago, Asaas, Stripe)"
            htmlFor="pay-url"
          >
            <TextInput
              id="pay-url"
              type="url"
              value={checkoutUrl}
              onChange={(e) => setCheckoutUrl(e.target.value)}
              placeholder="https://..."
            />
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setShowForm(false)}>
              Cancelar
            </Button>
            <Button type="submit" variant="primary" disabled={saving}>
              {saving ? 'Salvando...' : 'Gerar cobrança'}
            </Button>
          </div>
        </Card></Collapse>

      {/* Filtros de status */}
      {!migrationWarning && payments.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ['todos', `Todos (${payments.length})`],
              ['atrasado', 'Inadimplentes'],
              ['aguardando_confirmacao', 'Aguardando confirmação'],
              ['pendente', 'A vencer'],
              ['pago', 'Em dia'],
            ] as Array<['todos' | PaymentStatus, string]>
          ).map(([st, label]) => (
            <Chip key={st} active={filterStatus === st} onClick={() => setFilterStatus(st)}>
              {label}
            </Chip>
          ))}
        </div>
      )}

      {/* Lista de cobranças */}
      {!loading && !migrationWarning && (isTrainer ? students.length > 0 : true) && (
        filteredPayments.length === 0 ? (
          <Card className="px-5">
<EmptyState icon={CreditCard} title={<>{isTrainer && filterStatus === 'todos' ? 'Nenhuma cobrança ainda' : 'Nenhuma cobrança encontrada'}</>} description={<>
              {isTrainer
                ? filterStatus === 'todos'
                  ? 'Nenhuma cobrança ainda — lance a primeira mensalidade.'
                  : 'Nenhuma cobrança com este status.'
                : 'Nenhuma mensalidade pendente ou registrada no momento.'}
            </>} />
</Card>
        ) : (
          <Card className="foc-stagger divide-y divide-border">
            {filteredPayments.map((payment) => {
              const meta = STATUS_META[payment.status];
              return (
                <article
                  key={payment.id}
                  className="flex flex-col gap-4 p-5 lg:flex-row lg:items-center lg:justify-between"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-display text-base font-bold text-ink">
                        {isTrainer
                          ? `${studentNameById.get(payment.studentId) ?? 'Aluno'} · ${payment.description}`
                          : payment.description}
                      </h2>
                      <StatusBadge tone={meta.tone}>{meta.label}</StatusBadge>
                    </div>
                    <p className="text-sm font-semibold text-ink tabular-nums">
                      {formatBrl(payment.amountCents)}{' '}
                      <span className="text-xs font-normal text-ink-secondary">
                        · Vencimento: {formatDatePtBr(payment.dueDate)} · Ref. {payment.referenceMonth}
                      </span>
                    </p>
                    {payment.paidAt && (
                      <p className="text-xs text-success">
                        Confirmado em {formatDatePtBr(payment.paidAt)}
                        {payment.paymentMethod ? ` (${payment.paymentMethod.toUpperCase()})` : ''}
                      </p>
                    )}
                    {payment.receiptNote && (
                      <p className="text-xs text-ink-secondary italic">
                        Comprovante / nota: {payment.receiptNote}
                      </p>
                    )}
                  </div>

                  {/* Ações do Personal */}
                  {isTrainer && payment.status !== 'pago' && (
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <Button
                        type="button"
                        variant="primary"
                        onClick={() => handleTrainerMarkPaid(payment, 'pix')}
                        className="min-h-10 px-3 text-xs"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Confirmar pagamento
                      </Button>
                    </div>
                  )}

                  {/* Ações de pagamento dentro do app para o Aluno */}
                  {!isTrainer && payment.status !== 'pago' && (
                    <div className="flex min-w-0 flex-col gap-3 lg:w-80">
                      <PaymentPixPanel payment={payment} />
                      <div className="flex flex-wrap items-center gap-2">
                        {payment.pixKey && (
                          <Button
                            type="button"
                            variant="dark"
                            onClick={() => handleCopyPix(payment.pixKey!)}
                            className="min-h-10 px-3 text-xs"
                          >
                            <Copy className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
                            {payment.bankQrMode === 'bank' ? 'Copiar chave alternativa' : 'Copiar chave Pix'}
                          </Button>
                        )}
                        {payment.checkoutUrl && (
                          <LinkButton variant="primary" href={payment.checkoutUrl} target="_blank" rel="noreferrer">
                            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                            Pagar pelo link
                          </LinkButton>
                        )}
                      </div>

                      {payment.status !== 'aguardando_confirmacao' && (
                        <div className="flex flex-wrap items-center gap-2">
                          <input
                            type="text"
                            value={receiptNotes[payment.id] ?? ''}
                            onChange={(e) =>
                              setReceiptNotes((prev) => ({
                                ...prev,
                                [payment.id]: e.target.value,
                              }))
                            }
                            placeholder="Ex.: Pix enviado às 14h (opcional)"
                            aria-label="Observação do pagamento"
                            className="min-h-9 rounded-control border border-border-strong bg-surface px-2.5 py-1 text-xs text-ink"
                          />
                          <Button
                            type="button"
                            variant="secondary"
                            disabled={notifyingId === payment.id}
                            onClick={() => handleStudentNotify(payment)}
                            className="min-h-9 px-3 text-xs"
                          >
                            <Send className="h-3.5 w-3.5" aria-hidden="true" />
                            {notifyingId === payment.id ? 'Enviando...' : 'Já paguei'}
                          </Button>
                        </div>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </Card>
        )
      )}
    </div>
  );
}
