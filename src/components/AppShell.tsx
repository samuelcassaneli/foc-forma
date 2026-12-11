import { useState, type ReactNode } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  BadgeCheck,
  CalendarClock,
  ClipboardCheck,
  CreditCard,
  Dumbbell,
  Eye,
  Globe,
  KeyRound,
  LayoutDashboard,
  Library,
  LogOut,
  Menu,
  MoreHorizontal,
  MessageSquareHeart,
  Radio,
  ShieldCheck,
  TrendingUp,
  Users,
  WifiOff,
  X,
} from 'lucide-react';
import { BillingAlertsBanner } from './BillingAlertsBanner';
import { AccessModeMenuButton } from './AccessModeSwitch';
import { useAuth } from '../context/AuthContext';
import { BrandMark } from './ui';

interface NavItem {
  to: string;
  label: string;
  shortLabel: string;
  icon: typeof LayoutDashboard;
}

const TRAINER_NAV: NavItem[] = [
  { to: '/app/personal', label: 'Início', shortLabel: 'Início', icon: LayoutDashboard },
  { to: '/app/personal/alunos', label: 'Alunos', shortLabel: 'Alunos', icon: Users },
  { to: '/app/personal/consultorias', label: 'Consultorias', shortLabel: 'Consultoria', icon: CalendarClock },
  { to: '/app/personal/treinos', label: 'Treinos', shortLabel: 'Treinos', icon: Dumbbell },
  { to: '/app/personal/exercicios', label: 'Exercícios', shortLabel: 'Exercícios', icon: Library },
  { to: '/app/personal/avaliacoes', label: 'Avaliações', shortLabel: 'Avaliações', icon: ClipboardCheck },
  { to: '/app/personal/evolucao', label: 'Evolução', shortLabel: 'Evolução', icon: TrendingUp },
  { to: '/app/personal/comunidade', label: 'Comunidade', shortLabel: 'Turma', icon: MessageSquareHeart },
  { to: '/app/personal/em-casa', label: 'Treino em Casa', shortLabel: 'Em Casa', icon: Radio },
  { to: '/app/personal/pagamentos', label: 'Pagamentos', shortLabel: 'Pagar', icon: CreditCard },
  { to: '/app/personal/perfil-publico', label: 'Perfil Público', shortLabel: 'Perfil', icon: Globe },
  { to: '/app/personal/assinatura', label: 'Minha Assinatura', shortLabel: 'Assinatura', icon: BadgeCheck },
  { to: '/app/personal/senha', label: 'Alterar senha', shortLabel: 'Senha', icon: KeyRound },
];

// Simplificação (11/dez): só o essencial à vista; o resto fica em "Mais" (nada removido)
const TRAINER_PRIMARY = [
  '/app/personal',
  '/app/personal/alunos',
  '/app/personal/treinos',
  '/app/personal/consultorias',
];

const STUDENT_NAV: NavItem[] = [
  { to: '/app/aluno', label: 'Meu Treino', shortLabel: 'Treino', icon: Dumbbell },
  { to: '/app/aluno/evolucao', label: 'Evolução e Medalhas', shortLabel: 'Evolução', icon: TrendingUp },
  { to: '/app/aluno/consultorias', label: 'Minhas consultorias', shortLabel: 'Consultoria', icon: CalendarClock },
  { to: '/app/aluno/em-casa', label: 'Treino em Casa', shortLabel: 'Em Casa', icon: Radio },
  { to: '/app/aluno/comunidade', label: 'Comunidade', shortLabel: 'Turma', icon: MessageSquareHeart },
  { to: '/app/aluno/avaliacoes', label: 'Avaliações', shortLabel: 'Avaliações', icon: ClipboardCheck },
  { to: '/app/aluno/pagamentos', label: 'Pagamentos', shortLabel: 'Pagar', icon: CreditCard },
  { to: '/app/aluno/privacidade', label: 'Privacidade LGPD', shortLabel: 'LGPD', icon: ShieldCheck },
  { to: '/app/aluno/senha', label: 'Alterar senha', shortLabel: 'Senha', icon: KeyRound },
];

const STUDENT_PRIMARY = ['/app/aluno', '/app/aluno/evolucao', '/app/aluno/consultorias'];

// Menu "Mais" em seções curtas (nada removido; itens sem grupo caem em "Outros")
const MORE_GROUPS: Array<{ title: string; paths: string[] }> = [
  {
    title: 'Meu negócio',
    paths: ['/app/personal/pagamentos', '/app/personal/perfil-publico', '/app/personal/assinatura'],
  },
  {
    title: 'Conteúdo',
    paths: [
      '/app/personal/exercicios',
      '/app/personal/avaliacoes',
      '/app/personal/evolucao',
      '/app/personal/comunidade',
      '/app/personal/em-casa',
    ],
  },
  {
    title: 'Meu treino',
    paths: ['/app/aluno/avaliacoes', '/app/aluno/em-casa', '/app/aluno/comunidade'],
  },
  {
    title: 'Conta',
    paths: [
      '/app/personal/senha',
      '/app/aluno/pagamentos',
      '/app/aluno/privacidade',
      '/app/aluno/senha',
      '/app/admin/senha',
    ],
  },
];

function groupMoreItems(items: NavItem[]): Array<{ title: string; items: NavItem[] }> {
  const groups = MORE_GROUPS.map((g) => ({
    title: g.title,
    items: g.paths
      .map((path) => items.find((item) => item.to === path))
      .filter((item): item is NavItem => Boolean(item)),
  })).filter((g) => g.items.length > 0);
  const grouped = new Set(groups.flatMap((g) => g.items.map((item) => item.to)));
  const rest = items.filter((item) => !grouped.has(item.to));
  return rest.length > 0 ? [...groups, { title: 'Outros', items: rest }] : groups;
}

const ADMIN_NAV: NavItem[] = [
  { to: '/app/admin', label: 'Painel Admin', shortLabel: 'Admin', icon: ShieldCheck },
  { to: '/app/admin/senha', label: 'Alterar senha', shortLabel: 'Senha', icon: KeyRound },
];

export function AppShell({ children }: { children: ReactNode }) {
  const { user, isOnline, signOut, viewAs, stopViewAs } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);

  if (!user) return null;

  const isAdmin = user.role === 'admin';
  const isTrainer = user.role === 'personal';
  // Aluno de si mesmo (conta dupla): sem cobrança para si, então sem Pagamentos
  const studentNav = user.selfCoached
    ? STUDENT_NAV.filter((item) => item.to !== '/app/aluno/pagamentos')
    : STUDENT_NAV;
  const navItems = isAdmin ? ADMIN_NAV : isTrainer ? TRAINER_NAV : studentNav;
  const primaryOrder = isAdmin ? ['/app/admin'] : isTrainer ? TRAINER_PRIMARY : STUDENT_PRIMARY;
  const primaryItems = primaryOrder
    .map((to) => navItems.find((item) => item.to === to))
    .filter((item): item is NavItem => Boolean(item));
  const moreItems = navItems.filter((item) => !primaryOrder.includes(item.to));
  const moreActive = moreItems.some(
    (item) => location.pathname === item.to || location.pathname.startsWith(`${item.to}/`)
  );
  const moreGroups = groupMoreItems(moreItems);
  const showMoreInSidebar = moreOpen || moreActive;

  const handleLogout = async () => {
    await signOut();
    navigate('/app/entrar', { replace: true });
  };

  return (
    <div className="min-h-dvh bg-[#f7f8f7] text-[#16181C] md:flex">
      {/* Sidebar Desktop */}
      <aside className="hidden md:flex md:w-64 md:shrink-0 md:flex-col bg-[#16181C] text-[#f7f8f7] border-r border-[#272b33]">
        <div className="flex h-16 items-center px-5 border-b border-[#272b33]">
          <BrandMark />
        </div>

        <div className="px-4 pt-4 pb-2">
          <div className="rounded-lg bg-[#20242b] px-3 py-2.5 border border-[#2c313b]">
            <p className="text-xs text-[#9ea6b2]">
              {isAdmin
                ? 'Área do Dono · Admin'
                : isTrainer
                  ? 'Área do Personal Trainer'
                  : user.accountRole
                    ? 'Área do Aluno · sua conta de personal'
                    : 'Área do Aluno'}
            </p>
            <p className="truncate text-sm font-semibold text-[#f7f8f7] mt-0.5">
              {user.fullName}
            </p>
            {user.cref && (
              <p className="text-xs text-[#35C8D8] mt-0.5 tabular-nums">CREF {user.cref}</p>
            )}
          </div>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-3" aria-label="Navegação principal">
          {primaryItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/app/personal' || item.to === '/app/aluno' || item.to === '/app/admin'}
                className={({ isActive }) =>
                  `flex min-h-11 items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-[#232831] text-[#35C8D8]'
                      : 'text-[#c9cfd8] hover:bg-[#1f232a] hover:text-[#f7f8f7]'
                  }`
                }
              >
                <Icon className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
          {moreItems.length > 0 && !moreActive && (
            <button
              type="button"
              aria-expanded={moreOpen}
              onClick={() => setMoreOpen((v) => !v)}
              className="flex w-full min-h-11 items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-[#c9cfd8] hover:bg-[#1f232a] hover:text-[#f7f8f7]"
            >
              <MoreHorizontal className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <span>{moreOpen ? 'Menos' : 'Mais'}</span>
            </button>
          )}
          {showMoreInSidebar &&
            moreGroups.map((group) => (
              <div key={group.title} className="pt-3">
                <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wide text-[#7d8693]">
                  {group.title}
                </p>
                {group.items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      className={({ isActive }) =>
                        `flex min-h-11 items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                          isActive
                            ? 'bg-[#232831] text-[#35C8D8]'
                            : 'text-[#c9cfd8] hover:bg-[#1f232a] hover:text-[#f7f8f7]'
                        }`
                      }
                    >
                      <Icon className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                      <span>{item.label}</span>
                    </NavLink>
                  );
                })}
              </div>
            ))}
        </nav>

        <div className="border-t border-[#272b33] p-3 space-y-1">
          <AccessModeMenuButton />
          <button
            type="button"
            onClick={handleLogout}
            className="flex w-full min-h-11 items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-[#c9cfd8] hover:bg-[#232831] hover:text-white"
          >
            <LogOut className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            <span>Sair da conta</span>
          </button>
        </div>
      </aside>

      {/* Conteúdo Principal */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Topbar Mobile */}
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-[#dce1de] bg-white/95 px-4 backdrop-blur-sm md:hidden">
          <div className="flex items-center gap-2">
            <BrandMark compact />
            <span className="font-display text-base font-bold text-[#16181C]">FOC Forma</span>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label={mobileMenuOpen ? 'Fechar menu' : 'Abrir menu completo'}
              aria-expanded={mobileMenuOpen}
              className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-[#4a5058] hover:bg-[#eef1f0]"
            >
              {mobileMenuOpen ? (
                <X className="h-5 w-5" strokeWidth={1.75} />
              ) : (
                <Menu className="h-5 w-5" strokeWidth={1.75} />
              )}
            </button>
            <button
              type="button"
              onClick={handleLogout}
              aria-label="Sair da conta"
              className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-[#4a5058] hover:bg-[#eef1f0]"
            >
              <LogOut className="h-4 w-4" strokeWidth={1.75} />
            </button>
          </div>
        </header>

        {/* Menu completo mobile (acesso a todas as seções) */}
        {mobileMenuOpen && (
          <nav
            aria-label="Menu completo"
            className="border-b border-[#dce1de] bg-white px-4 py-3 shadow-sm md:hidden"
          >
            <div className="mb-2">
              <AccessModeMenuButton tone="light" onDone={() => setMobileMenuOpen(false)} />
            </div>
            <div className="space-y-3">
              {moreGroups.map((group) => (
                <section key={group.title} aria-label={group.title}>
                  <h2 className="px-1 pb-1 text-[11px] font-semibold uppercase tracking-wide text-[#646c75]">
                    {group.title}
                  </h2>
                  <div className="grid grid-cols-2 gap-1.5">
                    {group.items.map((item) => {
                      const Icon = item.icon;
                      return (
                        <NavLink
                          key={item.to}
                          to={item.to}
                          onClick={() => setMobileMenuOpen(false)}
                          className={({ isActive }) =>
                            `flex min-h-11 items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium transition-colors ${
                              isActive
                                ? 'bg-[#e6f7f9] text-[#0E7482]'
                                : 'text-[#16181C] hover:bg-[#f2f4f3]'
                            }`
                          }
                        >
                          <Icon className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                          <span className="truncate">{item.label}</span>
                        </NavLink>
                      );
                    })}
                  </div>
                </section>
              ))}
            </div>
          </nav>
        )}

        {/* Faixa de status offline (útil na academia com sinal ruim) */}
        {!isOnline && (
          <div className="border-b border-[#f2d6a6] bg-[#fef4e4] px-4 py-2 text-xs text-[#9A5B00] md:px-8">
            <div className="mx-auto flex max-w-6xl items-center gap-1.5 font-medium">
              <WifiOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Sem conexão — exibindo conteúdo em cache offline</span>
            </div>
          </div>
        )}

        {viewAs && (
          <div
            role="status"
            className="sticky top-14 z-20 flex flex-wrap items-center justify-between gap-3 border-b-2 border-[#9A5B00] bg-[#fef4e4] px-4 py-3 md:top-0 md:px-8"
          >
            <p className="flex items-start gap-2 text-sm text-[#5c3700]">
              <Eye className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                <strong>
                  Você está vendo como {viewAs.role === 'aluno' ? 'Aluno' : 'Personal'} — modo de
                  teste
                </strong>{' '}
                ({viewAs.fullName}). Somente leitura: nada é criado, editado ou excluído.
              </span>
            </p>
            <button
              type="button"
              onClick={() => {
                stopViewAs();
                navigate('/app/admin', { replace: true });
              }}
              className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-[#16181C] px-4 text-sm font-semibold text-white hover:bg-[#262a31]"
            >
              Sair e voltar ao admin
            </button>
          </div>
        )}

        <main className="flex-1 px-4 py-6 pb-24 md:px-8 md:py-8 md:pb-10">
          {/* key por rota: transição leve de entrada a cada tela (respeita reduced-motion) */}
          <div key={location.pathname} className="foc-enter mx-auto max-w-6xl">
            {isTrainer && <BillingAlertsBanner />}
            {children}
          </div>
        </main>
      </div>

      {/* Bottom Navigation Mobile (<= 5 itens, alvos >= 44px) */}
      <nav
        aria-label="Navegação inferior"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-[#e1e5e3] bg-white/95 px-2 pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_16px_-10px_rgba(22,24,28,0.15)] backdrop-blur md:hidden"
      >
        <div className="mx-auto flex max-w-lg items-center justify-around">
          {primaryItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/app/personal' || item.to === '/app/aluno' || item.to === '/app/admin'}
                className={({ isActive }) =>
                  `group flex min-h-14 min-w-14 flex-1 flex-col items-center justify-center gap-0.5 py-1.5 text-[11px] font-medium transition-colors ${
                    isActive ? 'text-[#0E7482]' : 'text-[#4a5058]'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    {/* Pílula ciano suave atrás do ícone ativo (acento pontual) */}
                    <span
                      className={`inline-flex h-7 w-12 items-center justify-center rounded-full transition-colors duration-150 ${
                        isActive ? 'bg-[#e6f7f9]' : 'group-active:bg-[#eef1f0]'
                      }`}
                    >
                      <Icon className="h-5 w-5" strokeWidth={isActive ? 2.1 : 1.75} aria-hidden="true" />
                    </span>
                    <span className={`truncate ${isActive ? 'font-semibold' : ''}`}>{item.shortLabel}</span>
                  </>
                )}
              </NavLink>
            );
          })}
          {moreItems.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen((prev) => !prev);
                window.scrollTo({ top: 0 });
              }}
              aria-expanded={mobileMenuOpen}
              className={`flex min-h-14 min-w-14 flex-1 flex-col items-center justify-center gap-0.5 py-1.5 text-[11px] font-medium ${
                mobileMenuOpen || moreActive ? 'text-[#0E7482]' : 'text-[#4a5058]'
              }`}
            >
              <span
                className={`inline-flex h-7 w-12 items-center justify-center rounded-full transition-colors duration-150 ${
                  mobileMenuOpen || moreActive ? 'bg-[#e6f7f9]' : ''
                }`}
              >
                <MoreHorizontal className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
              </span>
              <span>Mais</span>
            </button>
          )}
        </div>
      </nav>
    </div>
  );
}
