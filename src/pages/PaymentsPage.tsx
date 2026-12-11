import { useEffect, useMemo, useState, type FormEvent } from 'react';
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
import { Button, Field, formatDatePtBr, StatusBadge, TextInput } from '../components/ui';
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
  const { user } = useAuth();
  const toast = useToast();
  const isTrainer = user?.role === 'personal';

  const [students, setStudents] = useState<Student[]>([]);
  const [payments, setPayments] = useState<StudentPayment[]>([]);
  const [loading, setLoading] = useState(true);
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
  const [pixKey, setPixKey] = useState('');
  const [checkoutUrl, setCheckoutUrl] = useState('');
  const [saving, setSaving] = useState(false);

  // Estado para o aluno informar pagamento
  const [notifyingId, setNotifyingId] = useState<string | null>(null);
  const [receiptNotes, setReceiptNotes] = useState<Record<string, string>>({});

  const loadData = async () => {
    if (!user) return;
    setLoading(true);
    setMigrationWarning(null);
    try {
      const [stList, payList] = await Promise.all([
        dataService.listStudents(user),
        dataService.listPayments(user),
      ]);
      // Sem cobrança para si mesmo: a própria ficha de aluno (conta dupla) fica fora da lista
      const billable = stList.filter((s) => !isOwnStudentRecord(user, s));
      setStudents(billable);
      setPayments(payList);
      if (!studentId && billable[0]) {
        setStudentId(billable[0].id);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao carregar pagamentos.';
      if (msg.includes('003_priority_high_features.sql')) {
        setMigrationWarning(msg);
      } else {
        toast.error('Erro ao carregar financeiro', msg);
      }
    } finally {
      setLoading(false);
    }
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
  if (user?.selfCoached) {
    return (
      <div className="space-y-4">
        <h1 className="font-display text-2xl font-bold text-[#16181C] sm:text-3xl">
          Meus Pagamentos
        </h1>
        <p className="rounded-xl border border-[#dce1de] bg-white p-5 text-sm text-[#4a5058]">
          Sem cobrança: você é o seu próprio personal. Mensalidades aparecem aqui só quando outro
          personal acompanha você.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#16181C] sm:text-3xl">
            {isTrainer ? 'Gestão de Pagamentos' : 'Meus Pagamentos'}
          </h1>
          <p className="mt-1 text-sm text-[#4a5058]">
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
          className="rounded-xl border border-[#f2d6a6] bg-[#fef4e4] p-4 text-sm text-[#9A5B00]"
        >
          <p className="font-semibold">Ação pendente no banco Supabase</p>
          <p className="mt-1 text-xs">{migrationWarning}</p>
        </div>
      )}

      {/* Indicadores Financeiros (Personal) */}
      {isTrainer && !migrationWarning && (
        <section
          aria-label="Resumo financeiro"
          className="grid grid-cols-1 gap-3 sm:grid-cols-3 tabular-nums"
        >
          <div className="rounded-xl border border-[#dce1de] bg-white p-4">
            <div className="flex items-center justify-between text-xs font-medium text-[#4a5058]">
              <span>Recebido (em dia)</span>
              <CheckCircle2 className="h-4 w-4 text-[#157F4C]" aria-hidden="true" />
            </div>
            <p className="mt-2 font-display text-2xl font-bold text-[#157F4C]">
              {formatBrl(summary.paidCents)}
            </p>
          </div>
          <div className="rounded-xl border border-[#dce1de] bg-white p-4">
            <div className="flex items-center justify-between text-xs font-medium text-[#4a5058]">
              <span>A vencer / Aguardando</span>
              <Clock className="h-4 w-4 text-[#9A5B00]" aria-hidden="true" />
            </div>
            <p className="mt-2 font-display text-2xl font-bold text-[#16181C]">
              {formatBrl(summary.openCents)}
            </p>
          </div>
          <div className="rounded-xl border border-[#dce1de] bg-white p-4">
            <div className="flex items-center justify-between text-xs font-medium text-[#4a5058]">
              <span>Inadimplentes ({summary.overdueCount})</span>
              <AlertCircle className="h-4 w-4 text-[#B92B27]" aria-hidden="true" />
            </div>
            <p className="mt-2 font-display text-2xl font-bold text-[#B92B27]">
              {formatBrl(summary.overdueCents)}
            </p>
          </div>
        </section>
      )}

      {isTrainer && !loading && students.length === 0 && !migrationWarning ? (
        <EmptyStudentState
          title="Nenhum aluno cadastrado para controle financeiro"
          description="Cadastre seu primeiro aluno para lançar mensalidades, acompanhar adimplência e liberar pagamento via Pix no app do aluno."
          actionLabel="Cadastrar primeiro aluno"
        />
      ) : null}

      {/* Formulário Nova Cobrança (Personal) */}
      {isTrainer && showForm && students.length > 0 && (
        <form
          onSubmit={handleCreate}
          className="rounded-xl border border-[#c3cbc6] bg-white p-6 space-y-4"
        >
          <h2 className="font-display text-lg font-bold text-[#16181C]">
            Lançar mensalidade / cobrança
          </h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Field label="Aluno" htmlFor="pay-student">
              <select
                id="pay-student"
                value={studentId}
                onChange={(e) => setStudentId(e.target.value)}
                className="min-h-11 w-full rounded-lg border border-[#c3cbc6] bg-white px-3 py-2 text-sm text-[#16181C]"
              >
                {students.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.fullName}
                  </option>
                ))}
              </select>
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
        </form>
      )}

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
            <button
              key={st}
              type="button"
              onClick={() => setFilterStatus(st)}
              className={`min-h-9 rounded-lg border px-3 text-xs font-medium transition-colors ${
                filterStatus === st
                  ? 'border-[#16181C] bg-[#16181C] text-white'
                  : 'border-[#dce1de] bg-white text-[#4a5058] hover:border-[#0E7482]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      {/* Lista de cobranças */}
      {!loading && !migrationWarning && (isTrainer ? students.length > 0 : true) && (
        filteredPayments.length === 0 ? (
          <div className="rounded-xl border border-[#dce1de] bg-white p-8 text-center">
            <CreditCard className="mx-auto h-6 w-6 text-[#646c75]" aria-hidden="true" />
            <p className="mt-2 text-sm font-semibold text-[#16181C]">
              Nenhuma cobrança encontrada
            </p>
            <p className="mt-1 text-xs text-[#4a5058]">
              {isTrainer
                ? 'Clique em "Nova cobrança" para lançar a mensalidade de um aluno.'
                : 'Nenhuma mensalidade pendente ou registrada no momento.'}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#dce1de] rounded-xl border border-[#dce1de] bg-white">
            {filteredPayments.map((payment) => {
              const meta = STATUS_META[payment.status];
              return (
                <article
                  key={payment.id}
                  className="flex flex-col gap-4 p-5 lg:flex-row lg:items-center lg:justify-between"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-display text-base font-bold text-[#16181C]">
                        {isTrainer
                          ? `${studentNameById.get(payment.studentId) ?? 'Aluno'} · ${payment.description}`
                          : payment.description}
                      </h2>
                      <StatusBadge tone={meta.tone}>{meta.label}</StatusBadge>
                    </div>
                    <p className="text-sm font-semibold text-[#16181C] tabular-nums">
                      {formatBrl(payment.amountCents)}{' '}
                      <span className="text-xs font-normal text-[#4a5058]">
                        · Vencimento: {formatDatePtBr(payment.dueDate)} · Ref. {payment.referenceMonth}
                      </span>
                    </p>
                    {payment.paidAt && (
                      <p className="text-xs text-[#157F4C]">
                        Confirmado em {formatDatePtBr(payment.paidAt)}
                        {payment.paymentMethod ? ` (${payment.paymentMethod.toUpperCase()})` : ''}
                      </p>
                    )}
                    {payment.receiptNote && (
                      <p className="text-xs text-[#4a5058] italic">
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
                    <div className="flex flex-col gap-2 sm:items-end shrink-0">
                      <div className="flex flex-wrap items-center gap-2">
                        {payment.pixKey && (
                          <Button
                            type="button"
                            variant="dark"
                            onClick={() => handleCopyPix(payment.pixKey!)}
                            className="min-h-10 px-3 text-xs"
                          >
                            <Copy className="h-3.5 w-3.5 text-[#35C8D8]" aria-hidden="true" />
                            Copiar chave Pix
                          </Button>
                        )}
                        {payment.checkoutUrl && (
                          <a
                            href={payment.checkoutUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-[#0E7482] px-3.5 text-xs font-medium text-white hover:bg-[#0b616d]"
                          >
                            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                            Pagar pelo link
                          </a>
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
                            className="min-h-9 rounded-md border border-[#c3cbc6] bg-white px-2.5 py-1 text-xs text-[#16181C]"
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
          </div>
        )
      )}
    </div>
  );
}
