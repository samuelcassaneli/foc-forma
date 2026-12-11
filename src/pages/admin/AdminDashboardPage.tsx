import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  CreditCard,
  RefreshCw,
  Search,
  ShieldCheck,
  TrendingUp,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAuth } from '../../context/AuthContext';
import { CourtesyGrantsPanel } from '../../components/admin/CourtesyGrantsPanel';
import { ViewAsPanel } from '../../components/admin/ViewAsPanel';
import { OrphanAccountsPanel } from '../../components/admin/OrphanAccountsPanel';
import {
  ADMIN_BILLING_FILTERS,
  computeAdminSnapshot,
  summarizeLogDetails,
  type AdminBillingKey,
  type AdminSupportUserRow,
} from '../../domain/adminStats';
import { formatBrlFromCents } from '../../lib/billingConfig';
import { UserActionsPanel } from '../../components/admin/UserActionsPanel';
import { UserActivityTimeline } from '../../components/admin/UserActivityTimeline';
import { activityTone, formatDateTimePtBr } from '../../components/admin/adminFormat';
import { dataService } from '../../services/dataService';
import { NotificationSettingsCard } from '../../components/NotificationSettingsCard';
import type { ActivityEventType, AdminOverviewPayload } from '../../types/domain';
import { Button, formatDatePtBr, StatusBadge, TextInput } from '../../components/ui';

type AdminTab = 'financeiro' | 'usuarios' | 'logs';

function formatBrl(cents: number): string {
  return formatBrlFromCents(cents);
}

const invoiceStatusMap: Record<
  string,
  { label: string; tone: 'success' | 'warning' | 'danger' | 'neutral' }
> = {
  aprovado: { label: 'Pago', tone: 'success' },
  pendente: { label: 'Pendente', tone: 'warning' },
  falhou: { label: 'Recusado', tone: 'danger' },
  estornado: { label: 'Estornado', tone: 'neutral' },
};

export function AdminDashboardPage() {
  const { user } = useAuth();
  const [payload, setPayload] = useState<AdminOverviewPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<AdminTab>('financeiro');

  // Filtros de Usuários
  const [userSearch, setUserSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<
    'todos' | 'personal' | 'aluno' | 'convite_pendente' | 'admin'
  >('todos');
  const [selectedUser, setSelectedUser] = useState<AdminSupportUserRow | null>(null);

  // Filtros de Logs
  const [logTypeFilter, setLogTypeFilter] = useState<'todos' | ActivityEventType>('todos');
  const [logSearch, setLogSearch] = useState('');

  const [billingFilter, setBillingFilter] = useState<'todos' | AdminBillingKey>('todos');
  const detailRef = useRef<HTMLElement | null>(null);

  const loadOverview = async (isRefresh = false): Promise<void> => {
    if (!user || user.role !== 'admin') return;
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const data = await dataService.getAdminOverview(user);
      setPayload(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar painel administrativo.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    void loadOverview();
  }, [user]);

  const snapshot = useMemo(() => {
    if (!payload) return null;
    return computeAdminSnapshot({
      profiles: payload.profiles,
      students: payload.students,
      payments: payload.payments,
      subscriptions: payload.subscriptions,
      invoices: payload.invoices,
    });
  }, [payload]);

  const subscriptionCounters = useMemo(() => {
    const subs = payload?.subscriptions ?? [];
    const n = (st: string) => subs.filter((x) => x.status === st).length;
    return [
      { label: 'Ativas', count: n('ativo') },
      { label: 'Teste grátis', count: n('trial') },
      { label: 'Em carência', count: n('em_carencia') },
      { label: 'Inadimplentes', count: n('inadimplente') },
      { label: 'Canceladas', count: n('cancelado') },
    ];
  }, [payload]);

  const recentInvoices = useMemo(
    () =>
      [...(payload?.invoices ?? [])]
        .sort((a, b) =>
          (b.paidAt || b.createdAt).localeCompare(a.paidAt || a.createdAt)
        )
        .slice(0, 50),
    [payload]
  );

  // Mantém a seleção sincronizada após recarregar o overview.
  useEffect(() => {
    if (!snapshot) return;
    setSelectedUser((cur) => {
      if (!cur) return cur;
      return snapshot.supportUsers.find((r) => r.id === cur.id) ?? null;
    });
  }, [snapshot]);

  useEffect(() => {
    if (selectedUser && activeTab === 'usuarios') {
      detailRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
    }
  }, [selectedUser?.id, activeTab]);

  const openUserTrace = (log: { userId?: string; userEmail?: string }) => {
    if (!snapshot) return;
    const email = (log.userEmail || '').toLowerCase();
    const row = snapshot.supportUsers.find(
      (r) =>
        (log.userId && r.profileId === log.userId) || (email && r.email.toLowerCase() === email)
    );
    if (!row) return;
    setSelectedUser(row);
    setActiveTab('usuarios');
  };

  const selectedSubscription = useMemo(
    () =>
      selectedUser?.profileId
        ? payload?.subscriptions.find((x) => x.trainerId === selectedUser.profileId)
        : undefined,
    [selectedUser, payload]
  );

  const trainerLabel = (id: string): string => {
    const p = payload?.profiles.find((x) => x.id === id);
    return p?.fullName || p?.email || id;
  };

  const filteredUsers = useMemo(() => {
    if (!snapshot) return [];
    const q = userSearch.trim().toLowerCase();
    return snapshot.supportUsers.filter((row) => {
      if (billingFilter !== 'todos' && row.billing.key !== billingFilter) return false;
      if (roleFilter === 'convite_pendente' && !row.isPendingInvite) return false;
      if (
        roleFilter !== 'todos' &&
        roleFilter !== 'convite_pendente' &&
        (row.role !== roleFilter || row.isPendingInvite)
      ) {
        return false;
      }
      if (!q) return true;
      return (
        row.fullName.toLowerCase().includes(q) ||
        row.email.toLowerCase().includes(q) ||
        (row.linkedTrainerName || '').toLowerCase().includes(q) ||
        row.role.toLowerCase().includes(q)
      );
    });
  }, [snapshot, userSearch, roleFilter, billingFilter]);

  const filteredLogs = useMemo(() => {
    if (!payload) return [];
    const q = logSearch.trim().toLowerCase();
    return payload.logs.filter((log) => {
      if (logTypeFilter !== 'todos' && log.eventType !== logTypeFilter) return false;
      if (!q) return true;
      return (
        (log.userName || '').toLowerCase().includes(q) ||
        (log.userEmail || '').toLowerCase().includes(q) ||
        log.action.toLowerCase().includes(q) ||
        JSON.stringify(log.details || {})
          .toLowerCase()
          .includes(q)
      );
    });
  }, [payload, logTypeFilter, logSearch]);

  const selectedUserPayments = useMemo(() => {
    if (!selectedUser || !payload) return [];
    return payload.payments.filter(
      (p) =>
        (selectedUser.studentId && p.studentId === selectedUser.studentId) ||
        (selectedUser.profileId && p.trainerId === selectedUser.profileId)
    );
  }, [selectedUser, payload]);

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-8 w-64 animate-pulse rounded bg-[#dce1de]" />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div key={n} className="h-24 animate-pulse rounded-xl bg-[#eef1f0]" />
          ))}
        </div>
      </div>
    );
  }

  if (error || !snapshot || !payload) {
    return (
      <div className="rounded-xl border border-[#f4c6c5] bg-[#fdecec] p-6 text-sm text-[#B92B27] space-y-3">
        <p className="font-semibold">Não foi possível carregar o painel do administrador</p>
        <p>{error || 'Verifique se a migração 006_admin_panel_and_logs.sql foi aplicada.'}</p>
        <Button type="button" variant="dark" onClick={() => void loadOverview(true)}>
          Tentar novamente
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-7">
      {/* Cabeçalho */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="font-display text-2xl font-bold text-[#16181C] sm:text-3xl">
              Painel do Dono · FOC Forma
            </h1>
            <StatusBadge tone="brand">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              Acesso Admin (RLS)
            </StatusBadge>
          </div>
          <p className="mt-1 text-sm text-[#4a5058]">
            Indicadores globais da plataforma, acompanhamento financeiro, gestão de usuários e logs
            para suporte.
          </p>
        </div>

        <Button
          type="button"
          variant="secondary"
          disabled={refreshing}
          onClick={() => void loadOverview(true)}
        >
          <RefreshCw
            className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          {refreshing ? 'Atualizando...' : 'Atualizar dados'}
        </Button>
      </div>


      {/* Notificações push neste dispositivo (dono também recebe; ex.: teste de push) */}
      <NotificationSettingsCard />
      {/* Aviso de migrações opcionais ainda pendentes */}
      {payload.missingTables.length > 0 && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-xl border border-[#f2d6a6] bg-[#fef4e4] px-4 py-3 text-xs text-[#9A5B00]"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            Algumas tabelas ainda não foram criadas no Supabase:{' '}
            <strong>{payload.missingTables.join(', ')}</strong>. Execute as migrações pendentes no
            SQL Editor para habilitar 100% dos indicadores e logs.
          </span>
        </div>
      )}

      {/* 6 KPIs Principais */}
      <section
        aria-label="Indicadores globais da plataforma"
        className="grid grid-cols-2 gap-3 lg:grid-cols-6"
      >
        <div className="rounded-xl border border-[#dce1de] bg-white p-4">
          <p className="text-xs font-medium text-[#4a5058]">Total personais</p>
          <p className="mt-1.5 font-display text-2xl font-bold text-[#16181C] tabular-nums">
            {snapshot.totalPersonals}
          </p>
          <p className="mt-0.5 text-[11px] text-[#4a5058] tabular-nums">
            {snapshot.activePersonals} ativo(s)
          </p>
        </div>

        <div className="rounded-xl border border-[#dce1de] bg-white p-4">
          <p className="text-xs font-medium text-[#4a5058]">Total alunos</p>
          <p className="mt-1.5 font-display text-2xl font-bold text-[#16181C] tabular-nums">
            {snapshot.totalStudents}
          </p>
          <p className="mt-0.5 text-[11px] text-[#4a5058] tabular-nums">
            {snapshot.activeStudents} ativos · {snapshot.pendingInvites} convites
          </p>
        </div>

        <div className="rounded-xl border border-[#dce1de] bg-white p-4">
          <p className="text-xs font-medium text-[#4a5058]">Média alunos/personal</p>
          <p className="mt-1.5 font-display text-2xl font-bold text-[#0E7482] tabular-nums">
            {snapshot.avgStudentsPerPersonal.toFixed(1)}
          </p>
          <p className="mt-0.5 text-[11px] text-[#4a5058]">Base ativa vinculada</p>
        </div>

        <div className="rounded-xl border border-[#dce1de] bg-white p-4">
          <p className="text-xs font-medium text-[#4a5058]">MRR / Receita mês</p>
          <p className="mt-1.5 font-display text-xl font-bold text-[#157F4C] tabular-nums">
            {formatBrl(
              snapshot.saasMrrCents > 0 ? snapshot.saasMrrCents : snapshot.monthReceivedCents
            )}
          </p>
          <p className="mt-0.5 text-[11px] text-[#4a5058]">
            {snapshot.saasMrrCents > 0 ? 'Assinaturas B2B' : 'Volume de alunos'}
          </p>
        </div>

        <div className="rounded-xl border border-[#dce1de] bg-white p-4">
          <p className="text-xs font-medium text-[#4a5058]">Inadimplência</p>
          <p className="mt-1.5 font-display text-2xl font-bold text-[#B92B27] tabular-nums">
            {snapshot.delinquencyRatePercent}%
          </p>
          <p className="mt-0.5 text-[11px] text-[#4a5058] tabular-nums">
            {snapshot.overduePaymentsCount} em atraso
          </p>
        </div>

        <div className="rounded-xl border border-[#dce1de] bg-white p-4">
          <p className="text-xs font-medium text-[#4a5058]">Novos no mês</p>
          <p className="mt-1.5 font-display text-2xl font-bold text-[#16181C] tabular-nums">
            {snapshot.newUsersThisMonth}
          </p>
          <p className="mt-0.5 text-[11px] text-[#4a5058] tabular-nums">
            {snapshot.newPersonalsThisMonth} pers. · {snapshot.newStudentsThisMonth} alunos
          </p>
        </div>
      </section>

      <ViewAsPanel rows={snapshot.supportUsers} />

      {/* Navegação das 3 seções do Admin */}
      <div
        role="tablist"
        aria-label="Seções do painel administrativo"
        className="flex flex-wrap gap-2 border-b border-[#dce1de] pb-2"
      >
        {(
          [
            ['financeiro', 'Financeiro e Crescimento', BarChart3],
            ['usuarios', `Usuários e Suporte (${snapshot.supportUsers.length})`, Users],
            ['logs', `Logs de Atividade (${payload.logs.length})`, Activity],
          ] as const
        ).map(([tabId, label, Icon]) => (
          <button
            key={tabId}
            type="button"
            role="tab"
            aria-selected={activeTab === tabId}
            onClick={() => setActiveTab(tabId)}
            className={`inline-flex min-h-10 items-center gap-2 rounded-lg px-4 text-xs sm:text-sm font-medium transition-colors ${
              activeTab === tabId
                ? 'bg-[#16181C] text-white'
                : 'border border-[#dce1de] bg-white text-[#4a5058] hover:text-[#16181C]'
            }`}
          >
            <Icon className="h-4 w-4" aria-hidden="true" />
            {label}
          </button>
        ))}
      </div>

      {/* ABA 1: FINANCEIRO DO DONO + CRESCIMENTO */}
      {activeTab === 'financeiro' && (
        <div className="space-y-6">
          {/* Sub-cards financeiros */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-[#dce1de] bg-white p-5 space-y-1">
              <p className="text-xs font-medium text-[#4a5058]">Receita total acumulada</p>
              <p className="font-display text-2xl font-bold text-[#16181C] tabular-nums">
                {formatBrl(snapshot.totalReceivedCents + snapshot.saasReceivedCents)}
              </p>
              <p className="text-[11px] text-[#4a5058]">
                Mensalidades pagas pelos alunos + assinaturas aprovadas dos personais
              </p>
            </div>

            <div className="rounded-xl border border-[#b7e6ec] bg-[#f2fafb] p-5 space-y-1">
              <p className="text-xs font-semibold text-[#0E7482]">
                MRR Assinaturas B2B (Personais)
              </p>
              <p className="font-display text-2xl font-bold text-[#16181C] tabular-nums">
                {formatBrl(snapshot.saasMrrCents)}
              </p>
              <p className="text-[11px] text-[#4a5058] tabular-nums">
                {snapshot.payingPersonals} pagante(s) · {snapshot.activePersonals} personal(is)
                ativo(s)
              </p>
            </div>

            <div className="rounded-xl border border-[#dce1de] bg-white p-5 space-y-1">
              <p className="text-xs font-medium text-[#4a5058]">Volume dos personais no mês</p>
              <p className="font-display text-2xl font-bold text-[#157F4C] tabular-nums">
                {formatBrl(snapshot.monthReceivedCents)}
              </p>
              <p className="text-[11px] text-[#4a5058]">
                Mensalidades quitadas em `student_payments`
              </p>
            </div>

            <div className="rounded-xl border border-[#dce1de] bg-white p-5 space-y-1">
              <p className="text-xs font-medium text-[#4a5058]">Inadimplência em aberto</p>
              <p className="font-display text-2xl font-bold text-[#B92B27] tabular-nums">
                {formatBrl(snapshot.overduePaymentsCents)}
              </p>
              <p className="text-[11px] text-[#4a5058] tabular-nums">
                {snapshot.overduePaymentsCount} cobrança(s) vencida(s) · {snapshot.saasOverdueCount}{' '}
                assinatura(s) B2B
              </p>
            </div>
          </div>

          {/* Assinaturas dos personais (Mercado Pago) */}
          <section className="rounded-xl border border-[#2c313b] bg-[#16181C] p-5 text-[#f7f8f7] space-y-4">
            <div className="flex items-center gap-2">
              <CreditCard className="h-4 w-4 text-[#35C8D8]" aria-hidden="true" />
              <h2 className="font-display text-base font-bold">Receita B2B de Assinaturas de Personais</h2>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              {subscriptionCounters.map((c) => (
                <div key={c.label} className="rounded-lg border border-[#2c313b] bg-[#20242b] px-4 py-2.5">
                  <p className="text-[11px] text-[#9ea6b2]">{c.label}</p>
                  <p className="font-display text-lg font-bold text-[#35C8D8] tabular-nums">{c.count}</p>
                </div>
              ))}
            </div>
          </section>

          {/* Cobranças das assinaturas */}
          <section className="rounded-xl border border-[#dce1de] bg-white p-5 space-y-3">
            <h2 className="font-display text-base font-bold text-[#16181C]">
              Cobranças das assinaturas (Mercado Pago)
            </h2>
            {recentInvoices.length === 0 ? (
              <p className="text-sm text-[#5d6672]">Nenhuma cobrança registrada ainda.</p>
            ) : (
              <ul className="divide-y divide-[#eef0ee]">
                {recentInvoices.map((inv) => {
                  const st = invoiceStatusMap[inv.status] ?? invoiceStatusMap.pendente;
                  return (
                    <li key={inv.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2.5">
                      <div className="min-w-0 flex-1 basis-48">
                        <p className="truncate text-sm font-semibold text-[#16181C]">
                          {trainerLabel(inv.trainerId)}
                        </p>
                        <p className="text-xs text-[#5d6672] break-words">
                          {formatDatePtBr(inv.paidAt || inv.createdAt)}
                          {inv.cardLast4 ? ` · cartão final ${inv.cardLast4}` : ''}
                          {inv.failureReason ? ` · ${inv.failureReason}` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="font-display text-sm font-bold tabular-nums text-[#16181C]">
                          {formatBrl(inv.amountCents)}
                        </span>
                        <StatusBadge tone={st.tone}>{st.label}</StatusBadge>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* Gráficos lado a lado: Receita por mês + Novos usuários por mês */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <section className="rounded-xl border border-[#dce1de] bg-white p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-display text-base font-bold text-[#16181C]">
                    Receita por mês (últimos 6 meses)
                  </h2>
                  <p className="text-xs text-[#4a5058]">
                    Mensalidades recebidas (R$) + Assinaturas B2B (quando ativas)
                  </p>
                </div>
                <TrendingUp className="h-4 w-4 text-[#0E7482]" aria-hidden="true" />
              </div>

              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={snapshot.monthlyRevenue}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#eef1f0" />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#4a5058' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#4a5058' }} />
                    <Tooltip
                      formatter={(value) =>
                        Number(value ?? 0).toLocaleString('pt-BR', {
                          style: 'currency',
                          currency: 'BRL',
                        })
                      }
                    />
                    <Bar
                      dataKey="studentPaymentsReais"
                      name="Volume de alunos (R$)"
                      fill="#0E7482"
                      radius={[4, 4, 0, 0]}
                    />
                    <Bar
                      dataKey="saasSubscriptionsReais"
                      name="Assinaturas B2B (R$)"
                      fill="#35C8D8"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>

            <section className="rounded-xl border border-[#dce1de] bg-white p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-display text-base font-bold text-[#16181C]">
                    Novos usuários por mês (últimos 6 meses)
                  </h2>
                  <p className="text-xs text-[#4a5058]">
                    Crescimento mensal de personais e alunos na plataforma
                  </p>
                </div>
                <UserCheck className="h-4 w-4 text-[#0E7482]" aria-hidden="true" />
              </div>

              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={snapshot.monthlyUsers}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#eef1f0" />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#4a5058' }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#4a5058' }} />
                    <Tooltip />
                    <Bar
                      dataKey="personals"
                      name="Personais"
                      fill="#16181C"
                      radius={[4, 4, 0, 0]}
                    />
                    <Bar
                      dataKey="students"
                      name="Alunos"
                      fill="#35C8D8"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>
          </div>
        </div>
      )}

      {/* ABA 2: USUÁRIOS E SUPORTE */}
      {activeTab === 'usuarios' && (
        <div className="space-y-5">
          {user && <CourtesyGrantsPanel actor={user} />}
          {user && <OrphanAccountsPanel actor={user} />}

          {/* Resumo rápido de usuários */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-[#dce1de] bg-white p-3.5">
              <p className="text-xs text-[#4a5058]">Total de registros</p>
              <p className="mt-1 font-display text-xl font-bold text-[#16181C] tabular-nums">
                {snapshot.totalUsers}
              </p>
            </div>
            <div className="rounded-xl border border-[#dce1de] bg-white p-3.5">
              <p className="text-xs text-[#4a5058]">Personais</p>
              <p className="mt-1 font-display text-xl font-bold text-[#16181C] tabular-nums">
                {snapshot.totalPersonals}
              </p>
            </div>
            <div className="rounded-xl border border-[#dce1de] bg-white p-3.5">
              <p className="text-xs text-[#4a5058]">Alunos ativos</p>
              <p className="mt-1 font-display text-xl font-bold text-[#157F4C] tabular-nums">
                {snapshot.activeStudents}
              </p>
            </div>
            <div className="rounded-xl border border-[#dce1de] bg-white p-3.5">
              <p className="text-xs text-[#4a5058]">Convites pendentes</p>
              <p className="mt-1 font-display text-xl font-bold text-[#9A5B00] tabular-nums">
                {snapshot.pendingInvites}
              </p>
            </div>
          </div>

          {/* Filtros de busca */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[220px] max-w-md">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#646c75]"
                aria-hidden="true"
              />
              <TextInput
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Pesquisar por nome, e-mail ou personal vinculado..."
                aria-label="Pesquisar usuários"
                className="pl-10"
              />
            </div>

            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  ['todos', 'Todos'],
                  ['personal', 'Personais'],
                  ['aluno', 'Alunos ativos'],
                  ['convite_pendente', 'Convites pendentes'],
                  ['admin', 'Admins'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setRoleFilter(id)}
                  className={`min-h-11 rounded-lg px-3 text-xs font-medium transition-colors ${
                    roleFilter === id
                      ? 'bg-[#16181C] text-white'
                      : 'border border-[#dce1de] bg-white text-[#4a5058] hover:text-[#16181C]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="billing-filter" className="text-xs font-medium text-[#4a5058]">
              Situação de pagamento
            </label>
            <select
              id="billing-filter"
              value={billingFilter}
              onChange={(e) => setBillingFilter(e.target.value as 'todos' | AdminBillingKey)}
              className="min-h-11 rounded-lg border border-[#c3cbc6] bg-white px-3 text-sm text-[#16181C] focus:border-[#0E7482] focus:outline-none"
            >
              <option value="todos">Todas</option>
              {ADMIN_BILLING_FILTERS.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.label}
                </option>
              ))}
            </select>
          </div>

          {/* Painel de detalhe para suporte (quando um usuário é selecionado) */}
          {selectedUser && (
            <section
              ref={detailRef}
              aria-label="Detalhes do usuário para suporte"
              className="rounded-xl border border-[#b7e6ec] bg-[#f2fafb] p-5 space-y-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-display text-lg font-bold text-[#16181C]">
                      {selectedUser.fullName}
                    </h2>
                    <StatusBadge tone="brand">{selectedUser.role.toUpperCase()}</StatusBadge>
                    <StatusBadge
                      tone={
                        selectedUser.statusLabel === 'Ativo'
                          ? 'success'
                          : selectedUser.statusLabel === 'Convite pendente'
                            ? 'warning'
                            : 'neutral'
                      }
                    >
                      {selectedUser.statusLabel}
                    </StatusBadge>
                  </div>
                  <p className="mt-0.5 text-xs text-[#4a5058]">
                    {selectedUser.email}
                    {selectedUser.phone ? ` · ${selectedUser.phone}` : ''}
                    {selectedUser.cref ? ` · CREF ${selectedUser.cref}` : ''}
                    {selectedUser.city ? ` · ${selectedUser.city}` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedUser(null)}
                  aria-label="Fechar detalhes do usuário"
                  className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-[#4a5058] hover:bg-white"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 text-xs">
                <div className="rounded-lg border border-[#dce1de] bg-white p-3 space-y-1">
                  <p className="font-semibold text-[#16181C]">Identificação e vínculo</p>
                  <p className="text-[#4a5058] break-all">
                    ID: {selectedUser.profileId || selectedUser.studentId}
                  </p>
                  <p className="text-[#4a5058]">
                    Cadastro: {formatDatePtBr(selectedUser.createdAt)}
                  </p>
                  {selectedUser.linkedTrainerName && (
                    <p className="text-[#4a5058]">
                      Personal: <strong>{selectedUser.linkedTrainerName}</strong>
                    </p>
                  )}
                  {selectedUser.role === 'personal' && (
                    <p className="text-[#4a5058]">
                      Alunos vinculados: <strong>{selectedUser.studentsCount ?? 0}</strong>
                    </p>
                  )}
                </div>

                <div className="rounded-lg border border-[#dce1de] bg-white p-3 space-y-1">
                  <p className="font-semibold text-[#16181C]">Conformidade e onboarding</p>
                  <p className="text-[#4a5058]">
                    Onboarding:{' '}
                    <strong>{selectedUser.onboardingCompleted ? 'Concluído' : 'Pendente'}</strong>
                  </p>
                  {selectedUser.role === 'aluno' && (
                    <p className="text-[#4a5058]">
                      LGPD Saúde:{' '}
                      <strong>
                        {selectedUser.lgpdHealthConsent ? 'Autorizado' : 'Pendente'}
                      </strong>
                    </p>
                  )}
                  <p className="text-[#4a5058]">
                    Cobranças relacionadas: <strong>{selectedUserPayments.length}</strong>
                  </p>
                </div>

                <div className="rounded-lg border border-[#dce1de] bg-white p-3 space-y-1">
                  <p className="font-semibold text-[#16181C]">Pagamento</p>
                  <p>
                    <StatusBadge tone={selectedUser.billing.tone}>
                      {selectedUser.billing.label}
                    </StatusBadge>
                  </p>
                  {selectedUser.billing.monthlyAmountCents !== undefined && (
                    <p className="text-[#4a5058]">
                      Valor mensal:{' '}
                      <strong>{formatBrlFromCents(selectedUser.billing.monthlyAmountCents)}</strong>
                    </p>
                  )}
                  {selectedUser.billing.nextDateLabel && (
                    <p className="text-[#4a5058]">{selectedUser.billing.nextDateLabel}</p>
                  )}
                  {selectedSubscription?.cardLast4 && (
                    <p className="text-[#4a5058]">Cartão final {selectedSubscription.cardLast4}</p>
                  )}
                </div>
              </div>

              {user && (
                <UserActionsPanel
                  key={`${selectedUser.id}-${selectedUser.role}-${selectedUser.statusLabel}-${selectedSubscription?.status ?? 'none'}`}
                  actor={user}
                  row={selectedUser}
                  subscription={selectedSubscription}
                  onChanged={async (opts) => {
                    if (opts?.removed) setSelectedUser(null);
                    await loadOverview(true);
                  }}
                />
              )}

              {user && (
                <UserActivityTimeline
                  actor={user}
                  profileId={selectedUser.profileId}
                  email={selectedUser.email}
                />
              )}
            </section>
          )}

          {/* Lista pesquisável de usuários */}
          {filteredUsers.length === 0 ? (
            <div className="rounded-xl border border-[#dce1de] bg-white p-8 text-center text-sm text-[#4a5058]">
              Nenhum usuário encontrado com os filtros aplicados.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-[#dce1de] bg-white">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#dce1de] bg-[#f7f8f7] text-[#4a5058]">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Nome / E-mail</th>
                    <th className="px-4 py-3 font-semibold">Papel</th>
                    <th className="px-4 py-3 font-semibold">Vínculo</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                    <th className="px-4 py-3 font-semibold">Pagamento</th>
                    <th className="px-4 py-3 font-semibold">Data</th>
                    <th className="px-4 py-3 font-semibold text-right">Suporte</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#eef1f0]">
                  {filteredUsers.map((row) => (
                    <tr key={row.id} className="hover:bg-[#f7f8f7]">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-[#16181C]">{row.fullName}</p>
                        <p className="text-[#4a5058]">{row.email}</p>
                      </td>
                      <td className="px-4 py-3 capitalize font-medium text-[#16181C]">
                        {row.role}
                      </td>
                      <td className="px-4 py-3 text-[#4a5058]">
                        {row.role === 'personal'
                          ? `${row.studentsCount ?? 0} aluno(s)`
                          : row.linkedTrainerName || '—'}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge
                          tone={
                            row.statusLabel === 'Ativo'
                              ? 'success'
                              : row.statusLabel === 'Convite pendente'
                                ? 'warning'
                                : row.statusLabel === 'Admin'
                                  ? 'brand'
                                  : 'neutral'
                          }
                        >
                          {row.statusLabel}
                        </StatusBadge>
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge tone={row.billing.tone}>{row.billing.label}</StatusBadge>
                        {row.billing.monthlyAmountCents !== undefined && (
                          <p className="mt-1 text-[#4a5058] tabular-nums">
                            {formatBrlFromCents(row.billing.monthlyAmountCents)}/mês
                          </p>
                        )}
                        {row.billing.nextDateLabel && (
                          <p className="text-[#646c75]">{row.billing.nextDateLabel}</p>
                        )}
                      </td>
                      <td className="px-4 py-3 text-[#4a5058] tabular-nums">
                        {row.createdAt ? formatDatePtBr(row.createdAt) : '—'}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Button
                          type="button"
                          variant="secondary"
                          onClick={() => setSelectedUser(row)}
                          className="px-2.5 text-xs"
                        >
                          Detalhes
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ABA 3: LOGS DE ATIVIDADE PARA SUPORTE */}
      {activeTab === 'logs' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[220px] max-w-md">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#646c75]"
                aria-hidden="true"
              />
              <TextInput
                value={logSearch}
                onChange={(e) => setLogSearch(e.target.value)}
                placeholder="Filtrar logs por usuário, e-mail ou ação..."
                aria-label="Filtrar logs de atividade"
                className="pl-10"
              />
            </div>

            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  'todos',
                  'cadastro',
                  'login',
                  'convite',
                  'pagamento',
                  'onboarding',
                  'solicitacao',
                  'erro',
                  'sistema',
                ] as const
              ).map((type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => setLogTypeFilter(type)}
                  className={`min-h-11 rounded-lg px-3 text-xs font-medium capitalize transition-colors ${
                    logTypeFilter === type
                      ? 'bg-[#16181C] text-white'
                      : 'border border-[#dce1de] bg-white text-[#4a5058] hover:text-[#16181C]'
                  }`}
                >
                  {type}
                </button>
              ))}
            </div>
          </div>

          {filteredLogs.length === 0 ? (
            <div className="rounded-xl border border-[#dce1de] bg-white p-8 text-center text-sm text-[#4a5058]">
              Nenhum log registrado para os filtros selecionados.
            </div>
          ) : (
            <div className="divide-y divide-[#eef1f0] rounded-xl border border-[#dce1de] bg-white">
              <div className="hidden grid-cols-[minmax(0,1.3fr)_minmax(0,1.6fr)_7rem_8rem] gap-3 bg-[#f7f8f7] px-4 py-2.5 text-xs font-semibold text-[#4a5058] md:grid">
                <span>Usuário</span>
                <span>Ação</span>
                <span>Tipo</span>
                <span>Data/hora</span>
              </div>
              {filteredLogs.map((log) => {
                const email = (log.userEmail || '').toLowerCase();
                const known = snapshot.supportUsers.some(
                  (r) =>
                    (log.userId && r.profileId === log.userId) ||
                    (email && r.email.toLowerCase() === email)
                );
                const summary = summarizeLogDetails(log.details);
                const body = (
                  <>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[#16181C]">
                        {log.userName || (log.userEmail ? log.userEmail : 'Sistema')}
                      </p>
                      <p className="truncate text-xs text-[#4a5058]">
                        {log.userName && log.userEmail ? log.userEmail : ''}
                        {log.userRole ? `${log.userEmail && log.userName ? ' · ' : ''}${log.userRole}` : ''}
                      </p>
                    </div>
                    <div className="min-w-0">
                      <p className="break-words text-sm text-[#16181C]">{log.action}</p>
                      {summary && <p className="break-words text-[11px] text-[#4a5058]">{summary}</p>}
                    </div>
                    <div>
                      <StatusBadge tone={activityTone(log.eventType)}>{log.eventType}</StatusBadge>
                    </div>
                    <span className="text-xs text-[#646c75] tabular-nums">
                      {formatDateTimePtBr(log.createdAt)}
                    </span>
                  </>
                );
                const rowCls =
                  'grid w-full grid-cols-1 gap-1.5 px-4 py-3 text-left md:grid-cols-[minmax(0,1.3fr)_minmax(0,1.6fr)_7rem_8rem] md:items-start md:gap-3';
                return known ? (
                  <button
                    key={log.id}
                    type="button"
                    onClick={() => openUserTrace(log)}
                    aria-label={`Abrir rastreio de ${log.userName || log.userEmail}`}
                    className={`${rowCls} min-h-11 hover:bg-[#f2fafb]`}
                  >
                    {body}
                  </button>
                ) : (
                  <div key={log.id} className={rowCls}>
                    {body}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
