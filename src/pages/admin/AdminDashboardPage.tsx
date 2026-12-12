import { Collapse } from '../../components/Motion';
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
import {
  activityTone,
  countLabel,
  formatDateTimePtBr,
  formatDecimalPtBr,
} from '../../components/admin/adminFormat';
import { dataService } from '../../services/dataService';
import { NotificationSettingsCard } from '../../components/NotificationSettingsCard';
import type { ActivityEventType, AdminOverviewPayload } from '../../types/domain';
import {
  Button,
  Card,
  Chip,
  EmptyState,
  IconButton,
  ErrorState,
  formatDatePtBr,
  SelectInput,
  Skeleton,
  StatTile,
  StatusBadge,
  Tabs,
  TextInput,
} from '../../components/ui';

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
      <div className="space-y-4" aria-busy="true">
        <Skeleton className="h-8 w-64 rounded-control" />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <Skeleton key={n} className="h-24 rounded-card" />
          ))}
        </div>
      </div>
    );
  }

  if (error || !snapshot || !payload) {
    return (
      <ErrorState
        title="Não foi possível carregar o painel do administrador"
        description={error || 'Não foi possível ler os dados da plataforma. Tente novamente em instantes.'}
        onRetry={() => void loadOverview(true)}
      />
    );
  }

  return (
    <div className="space-y-7">
      {/* Cabeçalho */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-display text-2xl font-bold text-ink sm:text-3xl">
              Painel do Dono · FOC Forma
            </h1>
            <StatusBadge tone="brand">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              Acesso restrito ao dono
            </StatusBadge>
          </div>
          <p className="mt-1 text-sm text-ink-secondary">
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
          className="flex items-start gap-2.5 rounded-card border border-warning-line bg-warning-soft px-4 py-3 text-xs text-warning"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            Alguns recursos do painel ainda não estão ativados no servidor, então parte dos
            indicadores e do histórico pode aparecer vazia. Peça a atualização do banco para
            liberar tudo.
          </span>
        </div>
      )}

      {/* 6 KPIs Principais */}
      <section
        aria-label="Indicadores globais da plataforma"
        className="grid grid-cols-2 gap-3 lg:grid-cols-6"
      >
        <StatTile
          label="Total personais"
          value={snapshot.totalPersonals}
          hint={countLabel(snapshot.activePersonals, 'ativo', 'ativos')}
          icon={Users}
        />
        <StatTile
          label="Total alunos"
          value={snapshot.totalStudents}
          hint={`${countLabel(snapshot.activeStudents, 'ativo', 'ativos')} · ${countLabel(snapshot.pendingInvites, 'convite', 'convites')}`}
          icon={Users}
        />
        <StatTile
          label="Média alunos/personal"
          value={formatDecimalPtBr(snapshot.avgStudentsPerPersonal)}
          hint="Base ativa vinculada"
          tone="brand"
        />
        <StatTile
          label="MRR / Receita mês"
          value={formatBrl(
            snapshot.saasMrrCents > 0 ? snapshot.saasMrrCents : snapshot.monthReceivedCents
          )}
          hint={snapshot.saasMrrCents > 0 ? 'Assinaturas B2B' : 'Volume de alunos'}
          tone="success"
        />
        <StatTile
          label="Inadimplência"
          value={`${snapshot.delinquencyRatePercent}%`}
          hint={`${snapshot.overduePaymentsCount} em atraso`}
          tone="warning"
        />
        <StatTile
          label="Novos no mês"
          value={snapshot.newUsersThisMonth}
          hint={`${snapshot.newPersonalsThisMonth} pers. · ${snapshot.newStudentsThisMonth} alunos`}
        />
      </section>

      <ViewAsPanel rows={snapshot.supportUsers} />

      {/* Navegação das 3 seções do Admin */}
      <Tabs
        label="Seções do painel administrativo"
        value={activeTab}
        onChange={setActiveTab}
        tabs={[
          {
            key: 'financeiro' as const,
            label: (
              <span className="inline-flex items-center gap-2">
                <BarChart3 className="h-4 w-4" aria-hidden="true" />
                Financeiro e Crescimento
              </span>
            ),
          },
          {
            key: 'usuarios' as const,
            label: (
              <span className="inline-flex items-center gap-2">
                <Users className="h-4 w-4" aria-hidden="true" />
                {`Usuários e Suporte (${snapshot.supportUsers.length})`}
              </span>
            ),
          },
          {
            key: 'logs' as const,
            label: (
              <span className="inline-flex items-center gap-2">
                <Activity className="h-4 w-4" aria-hidden="true" />
                {`Logs de Atividade (${payload.logs.length})`}
              </span>
            ),
          },
        ]}
      />

      {/* ABA 1: FINANCEIRO DO DONO + CRESCIMENTO */}
      {activeTab === 'financeiro' && (
        <div className="foc-enter space-y-6">
          {/* Sub-cards financeiros */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card className="space-y-1 p-5">
              <p className="text-xs font-medium text-ink-secondary">Receita total acumulada</p>
              <p className="font-display text-2xl font-bold text-ink tabular-nums">
                {formatBrl(snapshot.totalReceivedCents + snapshot.saasReceivedCents)}
              </p>
              <p className="text-[11px] text-ink-secondary">
                Mensalidades pagas pelos alunos + assinaturas aprovadas dos personais
              </p>
            </Card>

            <Card className="space-y-1 border-brand-line bg-brand-soft p-5">
              <p className="text-xs font-semibold text-brand-ink">
                MRR Assinaturas B2B (Personais)
              </p>
              <p className="font-display text-2xl font-bold text-ink tabular-nums">
                {formatBrl(snapshot.saasMrrCents)}
              </p>
              <p className="text-[11px] text-ink-secondary tabular-nums">
                {countLabel(snapshot.payingPersonals, 'pagante', 'pagantes')} ·{' '}
                {countLabel(snapshot.activePersonals, 'personal ativo', 'personais ativos')}
              </p>
            </Card>

            <Card className="space-y-1 p-5">
              <p className="text-xs font-medium text-ink-secondary">Volume dos personais no mês</p>
              <p className="font-display text-2xl font-bold text-success tabular-nums">
                {formatBrl(snapshot.monthReceivedCents)}
              </p>
              <p className="text-[11px] text-ink-secondary">
                Mensalidades dos alunos quitadas neste mês
              </p>
            </Card>

            <Card className="space-y-1 p-5">
              <p className="text-xs font-medium text-ink-secondary">Inadimplência em aberto</p>
              <p className={`font-display text-2xl font-bold tabular-nums ${snapshot.overduePaymentsCents > 0 ? 'text-danger' : 'text-ink'}`}>
                {formatBrl(snapshot.overduePaymentsCents)}
              </p>
              <p className="text-[11px] text-ink-secondary tabular-nums">
                {countLabel(snapshot.overduePaymentsCount, 'cobrança vencida', 'cobranças vencidas')} ·{' '}
                {countLabel(
                  snapshot.saasOverdueCount,
                  'assinatura de personal em atraso',
                  'assinaturas de personais em atraso'
                )}
              </p>
            </Card>
          </div>

          {/* Assinaturas dos personais (Mercado Pago) */}
          <Card as="section" className="space-y-4 p-5">
            <div className="flex items-center gap-2">
              <CreditCard className="h-4 w-4 text-brand-ink" aria-hidden="true" />
              <h2 className="font-display text-base font-bold">Receita B2B de Assinaturas de Personais</h2>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              {subscriptionCounters.map((c) => (
                <div key={c.label} className="rounded-control border border-border bg-surface px-4 py-2.5">
                  <p className="text-[11px] text-ink-muted">{c.label}</p>
                  <p className="font-display text-lg font-bold text-brand-ink tabular-nums">{c.count}</p>
                </div>
              ))}
            </div>
          </Card>

          {/* Cobranças das assinaturas */}
          <Card as="section" className="space-y-3 p-5">
            <h2 className="font-display text-base font-bold text-ink">
              Cobranças das assinaturas (Mercado Pago)
            </h2>
            {recentInvoices.length === 0 ? (
              <p className="text-sm text-ink-muted">Nenhuma cobrança registrada ainda.</p>
            ) : (
              <ul className="divide-y divide-line">
                {recentInvoices.map((inv) => {
                  const st = invoiceStatusMap[inv.status] ?? invoiceStatusMap.pendente;
                  return (
                    <li key={inv.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2.5">
                      <div className="min-w-0 flex-1 basis-48">
                        <p className="truncate text-sm font-semibold text-ink">
                          {trainerLabel(inv.trainerId)}
                        </p>
                        <p className="text-xs text-ink-muted break-words">
                          {formatDatePtBr(inv.paidAt || inv.createdAt)}
                          {inv.cardLast4 ? ` · cartão final ${inv.cardLast4}` : ''}
                          {inv.failureReason ? ` · ${inv.failureReason}` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="font-display text-sm font-bold tabular-nums text-ink">
                          {formatBrl(inv.amountCents)}
                        </span>
                        <StatusBadge tone={st.tone}>{st.label}</StatusBadge>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>

          {/* Gráficos lado a lado: Receita por mês + Novos usuários por mês */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card as="section" className="space-y-4 p-5">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-display text-base font-bold text-ink">
                    Receita por mês (últimos 6 meses)
                  </h2>
                  <p className="text-xs text-ink-secondary">
                    Mensalidades recebidas (R$) + Assinaturas B2B (quando ativas)
                  </p>
                </div>
                <TrendingUp className="h-4 w-4 text-brand-ink" aria-hidden="true" />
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
                      isAnimationActive={false}
                      dataKey="studentPaymentsReais"
                      name="Volume de alunos (R$)"
                      fill="#0E7482"
                      radius={[4, 4, 0, 0]}
                    />
                    <Bar
                      isAnimationActive={false}
                      dataKey="saasSubscriptionsReais"
                      name="Assinaturas B2B (R$)"
                      fill="#35C8D8"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card as="section" className="space-y-4 p-5">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-display text-base font-bold text-ink">
                    Novos usuários por mês (últimos 6 meses)
                  </h2>
                  <p className="text-xs text-ink-secondary">
                    Crescimento mensal de personais e alunos na plataforma
                  </p>
                </div>
                <UserCheck className="h-4 w-4 text-brand-ink" aria-hidden="true" />
              </div>

              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={snapshot.monthlyUsers}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#eef1f0" />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#4a5058' }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#4a5058' }} />
                    <Tooltip />
                    <Bar
                      isAnimationActive={false}
                      dataKey="personals"
                      name="Personais"
                      fill="#16181C"
                      radius={[4, 4, 0, 0]}
                    />
                    <Bar
                      isAnimationActive={false}
                      dataKey="students"
                      name="Alunos"
                      fill="#35C8D8"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </div>
        </div>
      )}

      {/* ABA 2: USUÁRIOS E SUPORTE */}
      {activeTab === 'usuarios' && (
        <div className="foc-enter space-y-5">
          {user && <CourtesyGrantsPanel actor={user} />}
          {user && <OrphanAccountsPanel actor={user} />}

          {/* Resumo rápido de usuários */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Card className="p-3.5">
              <p className="text-xs text-ink-secondary">Total de registros</p>
              <p className="mt-1 font-display text-xl font-bold text-ink tabular-nums">
                {snapshot.totalUsers}
              </p>
            </Card>
            <Card className="p-3.5">
              <p className="text-xs text-ink-secondary">Personais</p>
              <p className="mt-1 font-display text-xl font-bold text-ink tabular-nums">
                {snapshot.totalPersonals}
              </p>
            </Card>
            <Card className="p-3.5">
              <p className="text-xs text-ink-secondary">Alunos ativos</p>
              <p className="mt-1 font-display text-xl font-bold text-success tabular-nums">
                {snapshot.activeStudents}
              </p>
            </Card>
            <Card className="p-3.5">
              <p className="text-xs text-ink-secondary">Convites pendentes</p>
              <p className="mt-1 font-display text-xl font-bold text-warning tabular-nums">
                {snapshot.pendingInvites}
              </p>
            </Card>
          </div>

          {/* Filtros de busca */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[220px] max-w-md">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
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
                <Chip key={id} active={roleFilter === id} onClick={() => setRoleFilter(id)}>
                  {label}
                </Chip>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="billing-filter" className="text-xs font-medium text-ink-secondary">
              Situação de pagamento
            </label>
            <SelectInput
              id="billing-filter"
              value={billingFilter}
              onChange={(e) => setBillingFilter(e.target.value as 'todos' | AdminBillingKey)}
              className="!w-auto"
            >
              <option value="todos">Todas</option>
              {ADMIN_BILLING_FILTERS.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.label}
                </option>
              ))}
            </SelectInput>
          </div>

          {/* Painel de detalhe para suporte (quando um usuário é selecionado) */}
          <Collapse open={Boolean(selectedUser)}>{selectedUser && (<Card
              as="section"
              ref={detailRef}
              aria-label="Detalhes do usuário para suporte"
              className="space-y-4 border-brand-line bg-brand-soft p-5"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-display text-lg font-bold text-ink">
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
                  <p className="mt-0.5 text-xs text-ink-secondary">
                    {selectedUser.email}
                    {selectedUser.phone ? ` · ${selectedUser.phone}` : ''}
                    {selectedUser.cref ? ` · CREF ${selectedUser.cref}` : ''}
                    {selectedUser.city ? ` · ${selectedUser.city}` : ''}
                  </p>
                </div>
                <IconButton
                  label="Fechar detalhes do usuário"
                  icon={X}
                  onClick={() => setSelectedUser(null)}
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 text-xs">
                <Card className="space-y-1 p-3">
                  <p className="font-semibold text-ink">Identificação e vínculo</p>
                  <p className="text-ink-secondary break-all">
                    ID: {selectedUser.profileId || selectedUser.studentId}
                  </p>
                  <p className="text-ink-secondary">
                    Cadastro: {formatDatePtBr(selectedUser.createdAt)}
                  </p>
                  {selectedUser.linkedTrainerName && (
                    <p className="text-ink-secondary">
                      Personal: <strong>{selectedUser.linkedTrainerName}</strong>
                    </p>
                  )}
                  {selectedUser.role === 'personal' && (
                    <p className="text-ink-secondary">
                      Alunos vinculados: <strong>{selectedUser.studentsCount ?? 0}</strong>
                    </p>
                  )}
                </Card>

                <Card className="space-y-1 p-3">
                  <p className="font-semibold text-ink">Conformidade e onboarding</p>
                  <p className="text-ink-secondary">
                    Onboarding:{' '}
                    <strong>{selectedUser.onboardingCompleted ? 'Concluído' : 'Pendente'}</strong>
                  </p>
                  {selectedUser.role === 'aluno' && (
                    <p className="text-ink-secondary">
                      LGPD Saúde:{' '}
                      <strong>
                        {selectedUser.lgpdHealthConsent ? 'Autorizado' : 'Pendente'}
                      </strong>
                    </p>
                  )}
                  <p className="text-ink-secondary">
                    Cobranças relacionadas: <strong>{selectedUserPayments.length}</strong>
                  </p>
                </Card>

                <Card className="space-y-1 p-3">
                  <p className="font-semibold text-ink">Pagamento</p>
                  <p>
                    <StatusBadge tone={selectedUser.billing.tone}>
                      {selectedUser.billing.label}
                    </StatusBadge>
                  </p>
                  {selectedUser.billing.monthlyAmountCents !== undefined && (
                    <p className="text-ink-secondary">
                      Valor mensal:{' '}
                      <strong>{formatBrlFromCents(selectedUser.billing.monthlyAmountCents)}</strong>
                    </p>
                  )}
                  {selectedUser.billing.nextDateLabel && (
                    <p className="text-ink-secondary">{selectedUser.billing.nextDateLabel}</p>
                  )}
                  {selectedSubscription?.cardLast4 && (
                    <p className="text-ink-secondary">Cartão final {selectedSubscription.cardLast4}</p>
                  )}
                </Card>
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
            </Card>)}</Collapse>

          {/* Lista pesquisável de usuários */}
          {filteredUsers.length === 0 ? (
            <Card className="p-6">
              <EmptyState icon={Search} title="Nenhum usuário encontrado com os filtros aplicados." />
            </Card>
          ) : (
            <Card className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-line bg-surface-subtle text-ink-muted">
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
                <tbody className="divide-y divide-line">
                  {filteredUsers.map((row) => (
                    <tr key={row.id} className="hover:bg-surface-subtle">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-ink">{row.fullName}</p>
                        <p className="text-ink-secondary">{row.email}</p>
                      </td>
                      <td className="px-4 py-3 capitalize font-medium text-ink">
                        {row.role}
                      </td>
                      <td className="px-4 py-3 text-ink-secondary">
                        {row.role === 'personal'
                          ? countLabel(row.studentsCount ?? 0, 'aluno', 'alunos')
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
                          <p className="mt-1 text-ink-secondary tabular-nums">
                            {formatBrlFromCents(row.billing.monthlyAmountCents)}/mês
                          </p>
                        )}
                        {row.billing.nextDateLabel && (
                          <p className="text-ink-muted">{row.billing.nextDateLabel}</p>
                        )}
                      </td>
                      <td className="px-4 py-3 text-ink-secondary tabular-nums">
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
            </Card>
          )}
        </div>
      )}

      {/* ABA 3: LOGS DE ATIVIDADE PARA SUPORTE */}
      {activeTab === 'logs' && (
        <div className="foc-enter space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[220px] max-w-md">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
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
                <Chip
                  key={type}
                  active={logTypeFilter === type}
                  onClick={() => setLogTypeFilter(type)}
                  className="capitalize"
                >
                  {type}
                </Chip>
              ))}
            </div>
          </div>

          {filteredLogs.length === 0 ? (
            <Card className="p-6">
              <EmptyState icon={Activity} title="Nenhum log registrado para os filtros selecionados." />
            </Card>
          ) : (
            <Card className="divide-y divide-line overflow-hidden">
              <div className="hidden grid-cols-[minmax(0,1.3fr)_minmax(0,1.6fr)_7rem_8rem] gap-3 bg-surface-subtle px-4 py-2.5 text-xs font-semibold text-ink-muted md:grid">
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
                      <p className="truncate text-sm font-semibold text-ink">
                        {log.userName || (log.userEmail ? log.userEmail : 'Sistema')}
                      </p>
                      <p className="truncate text-xs text-ink-secondary">
                        {log.userName && log.userEmail ? log.userEmail : ''}
                        {log.userRole ? `${log.userEmail && log.userName ? ' · ' : ''}${log.userRole}` : ''}
                      </p>
                    </div>
                    <div className="min-w-0">
                      <p className="break-words text-sm text-ink">{log.action}</p>
                      {summary && <p className="break-words text-[11px] text-ink-secondary">{summary}</p>}
                    </div>
                    <div>
                      <StatusBadge tone={activityTone(log.eventType)}>{log.eventType}</StatusBadge>
                    </div>
                    <span className="text-xs text-ink-muted tabular-nums">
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
                    className={`${rowCls} min-h-11 hover:bg-surface-subtle`}
                  >
                    {body}
                  </button>
                ) : (
                  <div key={log.id} className={rowCls}>
                    {body}
                  </div>
                );
              })}
            </Card>
          )}
        </div>
      )}
    </div>
  );
}
