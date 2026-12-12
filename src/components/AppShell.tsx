import { Collapse, Presence } from './Motion';
import { AppUpdateNotice } from './AppUpdateNotice';
import { useEffect, useState, type ReactNode } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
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
} from "lucide-react";
import { useToast } from './ToastProvider';
import { useCompactNav } from "../hooks/useCompactNav";
import { BillingAlertsBanner } from "./BillingAlertsBanner";
import { AccessModeMenuButton } from "./AccessModeSwitch";
import { useAuth } from "../context/AuthContext";
import { Avatar, BrandMark, ICON_STROKE } from "./ui";

interface NavItem {
  to: string;
  label: string;
  shortLabel: string;
  icon: typeof LayoutDashboard;
}

const TRAINER_NAV: NavItem[] = [
  {
    to: "/app/personal",
    label: "Início",
    shortLabel: "Início",
    icon: LayoutDashboard,
  },
  {
    to: "/app/personal/alunos",
    label: "Alunos",
    shortLabel: "Alunos",
    icon: Users,
  },
  {
    to: "/app/personal/consultorias",
    label: "Consultorias",
    shortLabel: "Consultoria",
    icon: CalendarClock,
  },
  {
    to: "/app/personal/treinos",
    label: "Treinos",
    shortLabel: "Treinos",
    icon: Dumbbell,
  },
  {
    to: "/app/personal/exercicios",
    label: "Exercícios",
    shortLabel: "Exercícios",
    icon: Library,
  },
  {
    to: "/app/personal/avaliacoes",
    label: "Avaliações",
    shortLabel: "Avaliações",
    icon: ClipboardCheck,
  },
  {
    to: "/app/personal/evolucao",
    label: "Evolução",
    shortLabel: "Evolução",
    icon: TrendingUp,
  },
  {
    to: "/app/personal/comunidade",
    label: "Comunidade",
    shortLabel: "Turma",
    icon: MessageSquareHeart,
  },
  {
    to: "/app/personal/em-casa",
    label: "Treino em Casa",
    shortLabel: "Em Casa",
    icon: Radio,
  },
  {
    to: "/app/personal/pagamentos",
    label: "Pagamentos",
    shortLabel: "Pagar",
    icon: CreditCard,
  },
  {
    to: "/app/personal/perfil-publico",
    label: "Perfil Público",
    shortLabel: "Perfil",
    icon: Globe,
  },
  {
    to: "/app/personal/assinatura",
    label: "Minha Assinatura",
    shortLabel: "Assinatura",
    icon: BadgeCheck,
  },
  {
    to: "/app/personal/senha",
    label: "Alterar senha",
    shortLabel: "Senha",
    icon: KeyRound,
  },
];

// Simplificação (11/dez): só o essencial à vista; o resto fica em "Mais" (nada removido)
const TRAINER_PRIMARY = [
  "/app/personal",
  "/app/personal/alunos",
  "/app/personal/treinos",
];

const STUDENT_NAV: NavItem[] = [
  {
    to: "/app/aluno",
    label: "Meu Treino",
    shortLabel: "Treino",
    icon: Dumbbell,
  },
  {
    to: "/app/aluno/evolucao",
    label: "Evolução e Medalhas",
    shortLabel: "Evolução",
    icon: TrendingUp,
  },
  {
    to: "/app/aluno/consultorias",
    label: "Minhas consultorias",
    shortLabel: "Consultoria",
    icon: CalendarClock,
  },
  {
    to: "/app/aluno/em-casa",
    label: "Treino em Casa",
    shortLabel: "Em Casa",
    icon: Radio,
  },
  {
    to: "/app/aluno/comunidade",
    label: "Comunidade",
    shortLabel: "Turma",
    icon: MessageSquareHeart,
  },
  {
    to: "/app/aluno/avaliacoes",
    label: "Avaliações",
    shortLabel: "Avaliações",
    icon: ClipboardCheck,
  },
  {
    to: "/app/aluno/pagamentos",
    label: "Pagamentos",
    shortLabel: "Pagar",
    icon: CreditCard,
  },
  {
    to: "/app/aluno/privacidade",
    label: "Privacidade LGPD",
    shortLabel: "LGPD",
    icon: ShieldCheck,
  },
  {
    to: "/app/aluno/senha",
    label: "Alterar senha",
    shortLabel: "Senha",
    icon: KeyRound,
  },
];

const STUDENT_PRIMARY = [
  "/app/aluno",
  "/app/aluno/evolucao",
  "/app/aluno/consultorias",
];

// Menu "Mais" em seções curtas (nada removido; itens sem grupo caem em "Outros")
const MORE_GROUPS: Array<{ title: string; paths: string[] }> = [
  { title: "Agenda", paths: ["/app/personal/consultorias"] },
  {
    title: "Meu negócio",
    paths: [
      "/app/personal/pagamentos",
      "/app/personal/perfil-publico",
      "/app/personal/assinatura",
    ],
  },
  {
    title: "Conteúdo",
    paths: [
      "/app/personal/exercicios",
      "/app/personal/avaliacoes",
      "/app/personal/evolucao",
      "/app/personal/comunidade",
      "/app/personal/em-casa",
    ],
  },
  {
    title: "Meu treino",
    paths: [
      "/app/aluno/avaliacoes",
      "/app/aluno/em-casa",
      "/app/aluno/comunidade",
    ],
  },
  {
    title: "Conta",
    paths: [
      "/app/personal/senha",
      "/app/aluno/pagamentos",
      "/app/aluno/privacidade",
      "/app/aluno/senha",
      "/app/admin/senha",
    ],
  },
];

function groupMoreItems(
  items: NavItem[],
): Array<{ title: string; items: NavItem[] }> {
  const groups = MORE_GROUPS.map((g) => ({
    title: g.title,
    items: g.paths
      .map((path) => items.find((item) => item.to === path))
      .filter((item): item is NavItem => Boolean(item)),
  })).filter((g) => g.items.length > 0);
  const grouped = new Set(
    groups.flatMap((g) => g.items.map((item) => item.to)),
  );
  const rest = items.filter((item) => !grouped.has(item.to));
  return rest.length > 0
    ? [...groups, { title: "Outros", items: rest }]
    : groups;
}

/** Único item ativo por rota: o caminho mais específico (maior prefixo) entre todos os itens. */
export function resolveActiveNav(
  pathname: string,
  items: NavItem[],
): string | null {
  const clean = pathname.replace(/\/+$/, "") || "/";
  let best: string | null = null;
  for (const item of items) {
    if (clean === item.to || clean.startsWith(`${item.to}/`)) {
      if (!best || item.to.length > best.length) best = item.to;
    }
  }
  return best;
}

// Entrada de tela: só deslocamento leve, nunca parte de opacidade 0 (evita o "apagão" ao trocar de tela)

const SIDE_ITEM =
  "flex min-h-11 items-center gap-3 rounded-control px-3 py-2.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]";
const SIDE_ACTIVE = "bg-brand-soft text-brand-ink";
const SIDE_IDLE = "text-ink-secondary hover:bg-surface-subtle hover:text-ink";

const ADMIN_NAV: NavItem[] = [
  {
    to: "/app/admin",
    label: "Painel Admin",
    shortLabel: "Admin",
    icon: ShieldCheck,
  },
  {
    to: "/app/admin/senha",
    label: "Alterar senha",
    shortLabel: "Senha",
    icon: KeyRound,
  },
];

export function AppShell({ children }: { children: ReactNode }) {
  const { user, isOnline, signOut, viewAs, stopViewAs } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const toast = useToast();
  useEffect(() => { toast.clear(); }, [location.pathname]);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);

  const compactNav = useCompactNav(location.pathname, mobileMenuOpen);
  const [navTap, setNavTap] = useState(0);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMobileMenuOpen(false);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [mobileMenuOpen]);

  if (!user) return null;

  const isAdmin = user.role === "admin";
  const isTrainer = user.role === "personal";
  // Aluno de si mesmo (conta dupla): sem cobrança para si, então sem Pagamentos
  const studentNav = user.selfCoached
    ? STUDENT_NAV.filter((item) => item.to !== "/app/aluno/pagamentos")
    : STUDENT_NAV;
  const navItems = isAdmin ? ADMIN_NAV : isTrainer ? TRAINER_NAV : studentNav;
  const primaryOrder = isAdmin
    ? ["/app/admin"]
    : isTrainer
      ? TRAINER_PRIMARY
      : STUDENT_PRIMARY;
  const primaryItems = primaryOrder
    .map((to) => navItems.find((item) => item.to === to))
    .filter((item): item is NavItem => Boolean(item));
  const moreItems = navItems.filter((item) => !primaryOrder.includes(item.to));
  const activeTo = resolveActiveNav(location.pathname, navItems);
  const moreActive = moreItems.some((item) => item.to === activeTo);
  const moreGroups = groupMoreItems(moreItems);
  const desktopPrimary = isTrainer ? navItems.filter(item => !['/app/personal/comunidade', '/app/personal/em-casa', '/app/personal/perfil-publico', '/app/personal/assinatura', '/app/personal/senha'].includes(item.to)) : primaryItems;
  const desktopMore = groupMoreItems(navItems.filter(item => !desktopPrimary.includes(item)));
  const desktopMoreActive = desktopMore.some(g => g.items.some(i => i.to === activeTo));
  const showMoreInSidebar = moreOpen || desktopMoreActive;

  const handleLogout = async () => {
    await signOut();
    navigate("/app/entrar", { replace: true });
  };

  const returnToAdmin = () => {
    stopViewAs();
    setMobileMenuOpen(false);
    navigate("/app/admin", { replace: true });
  };
  const testNotice = viewAs && (
    <p className="flex items-start gap-2 text-sm text-ink">
      <Eye className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <span>
        <strong>Você está vendo como {viewAs.role === "aluno" ? "Aluno" : "Personal"} — modo de teste</strong>{" "}
        ({viewAs.fullName}). Somente leitura: nada é criado, editado ou excluído.
      </span>
    </p>
  );

  return (
    <div className="min-h-dvh bg-canvas text-ink md:flex">
      {/* Sidebar Desktop */}
      <aside className="hidden border-r border-line bg-surface md:sticky md:top-0 md:flex md:h-dvh md:w-64 md:shrink-0 md:flex-col md:self-start">
        <div className="flex h-16 shrink-0 items-center border-b border-line px-5">
          <BrandMark />
        </div>

        <div className="shrink-0 px-4 pb-2 pt-4">
          <div className="flex items-start gap-3 rounded-card border border-line bg-surface-subtle px-3 py-2.5">
            <Avatar name={user.fullName} src={user.avatarUrl} />
            <div className="min-w-0 flex-1">
              <p className="text-balance break-words text-sm font-semibold leading-snug text-ink">
                {user.fullName}
              </p>
              <p className="text-xs text-ink-muted">
                {isAdmin
                  ? "Área do Dono · Admin"
                  : isTrainer
                    ? "Área do Personal Trainer"
                    : user.accountRole
                      ? "Área do Aluno · sua conta de personal"
                      : "Área do Aluno"}
              </p>
              {user.cref && (
                <p className="text-xs tabular-nums text-brand-ink">
                  CREF {user.cref}
                </p>
              )}
            </div>
          </div>
        </div>

        <nav
          className="flex-1 space-y-1 overflow-y-auto px-3 py-3"
          aria-label="Navegação principal"
        >
          {desktopPrimary.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.to}
                to={item.to}
                aria-current={activeTo === item.to ? "page" : undefined}
                className={`${SIDE_ITEM} ${activeTo === item.to ? SIDE_ACTIVE : SIDE_IDLE}`}
              >
                <Icon
                  className="h-5 w-5 shrink-0"
                  strokeWidth={ICON_STROKE}
                  aria-hidden="true"
                />
                <span>{item.label}</span>
              </Link>
            );
          })}
          {desktopMore.length > 0 && !desktopMoreActive && (
            <button
              type="button"
              aria-expanded={moreOpen}
              onClick={() => setMoreOpen((v) => !v)}
              className={`${SIDE_ITEM} w-full ${SIDE_IDLE}`}
            >
              <MoreHorizontal
                className="h-5 w-5 shrink-0"
                strokeWidth={ICON_STROKE}
                aria-hidden="true"
              />
              <span>{moreOpen ? "Menos" : "Mais"}</span>
            </button>
          )}
          <Collapse open={showMoreInSidebar}>
            {desktopMore.map((group) => (
              <div key={group.title} className="pt-3">
                <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
                  {group.title}
                </p>
                {group.items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.to}
                      to={item.to}
                      aria-current={activeTo === item.to ? "page" : undefined}
                      className={`${SIDE_ITEM} ${activeTo === item.to ? SIDE_ACTIVE : SIDE_IDLE}`}
                    >
                      <Icon
                        className="h-5 w-5 shrink-0"
                        strokeWidth={ICON_STROKE}
                        aria-hidden="true"
                      />
                      <span>{item.label}</span>
                    </Link>
                  );
                })}
              </div>
            ))}
          </Collapse>
        </nav>

        <div className="shrink-0 space-y-1 border-t border-line p-3">
          <AccessModeMenuButton tone="light" />
          {!viewAs && <button
            type="button"
            onClick={handleLogout}
            className={`${SIDE_ITEM} w-full ${SIDE_IDLE}`}
          >
            <LogOut
              className="h-5 w-5"
              strokeWidth={ICON_STROKE}
              aria-hidden="true"
            />
            <span>Sair da conta</span>
          </button>}
        </div>
      </aside>

      {/* Conteúdo Principal */}
      <div className="flex min-w-0 flex-1 flex-col">
        <AppUpdateNotice />
        {/* Topbar Mobile */}
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-line bg-surface/95 px-4 backdrop-blur-sm md:hidden">
          <div className="flex items-center gap-2">
            <BrandMark compact />
            <span className="font-display text-base font-bold text-ink">
              FOC Forma
            </span>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label={
                mobileMenuOpen ? "Fechar menu" : "Abrir menu completo"
              }
              aria-expanded={mobileMenuOpen}
              className="inline-flex h-11 w-11 items-center justify-center rounded-control text-ink-secondary hover:bg-surface-subtle"
            >
              {mobileMenuOpen ? (
                <X className="h-5 w-5" strokeWidth={ICON_STROKE} />
              ) : (
                <Menu className="h-5 w-5" strokeWidth={ICON_STROKE} />
              )}
            </button>
            <Avatar name={user.fullName} src={user.avatarUrl} size="sm" />
          </div>
        </header>

        {/* Menu completo mobile (acesso a todas as seções) */}
        <Presence open={mobileMenuOpen} kind="panel">
          <nav
            aria-label="Menu completo"
            className="fixed inset-x-0 top-14 bottom-[calc(3.75rem+env(safe-area-inset-bottom))] z-20 flex flex-col overflow-hidden border-b border-line bg-surface shadow-card md:hidden"
          >
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-3 [scrollbar-gutter:stable]" tabIndex={0} aria-label="Seções do menu">
              {viewAs && <div role="status" className="mb-4 rounded-control border border-warning-line bg-warning-soft p-3">{testNotice}</div>}
              <p className="mb-3 text-xs text-ink-muted">Role para ver todas as opções</p>
              <div className="space-y-4">
                {moreGroups.map((group) => (
                  <section key={group.title} aria-label={group.title}>
                    <h2 className="px-1 pb-1 text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
                      {group.title}
                    </h2>
                    <div className="grid grid-cols-1 gap-1.5 min-[360px]:grid-cols-2">
                      {group.items.map((item) => {
                        const Icon = item.icon;
                        const active = activeTo === item.to;
                        return (
                          <Link
                            key={item.to}
                            to={item.to}
                            aria-current={active ? "page" : undefined}
                            onClick={() => setMobileMenuOpen(false)}
                            className={`flex min-h-11 items-center gap-2 rounded-control px-3 py-2 text-xs font-medium transition-colors ${
                              active
                                ? "bg-brand-soft text-brand-ink"
                                : "text-ink hover:bg-surface-subtle"
                            }`}
                          >
                            <Icon
                              className="h-4 w-4 shrink-0"
                              strokeWidth={ICON_STROKE}
                              aria-hidden="true"
                            />
                            <span className="min-w-0 break-words">{item.label}</span>
                          </Link>
                        );
                      })}
                    </div>
                  </section>
                ))}
              </div>
            </div>
            <div className="shrink-0 space-y-1 border-t border-line bg-surface px-4 py-2">
              <AccessModeMenuButton
                tone="light"
                onDone={() => setMobileMenuOpen(false)}
              />
              <button
                type="button"
                onClick={viewAs ? returnToAdmin : handleLogout}
                className="flex min-h-11 w-full items-center gap-3 rounded-control px-3 text-sm font-medium text-ink-secondary hover:bg-surface-subtle hover:text-ink"
              >
                <LogOut
                  className="h-5 w-5"
                  strokeWidth={ICON_STROKE}
                  aria-hidden="true"
                />
                <span>{viewAs ? "Voltar ao admin" : "Sair da conta"}</span>
              </button>
            </div>
          </nav>
        </Presence>

        {/* Faixa de status offline (útil na academia com sinal ruim) */}
        {!isOnline && (
          <div className="border-b border-warning-line bg-warning-soft px-4 py-2 text-xs text-warning md:px-8">
            <div className="mx-auto flex max-w-6xl items-center gap-1.5 font-medium">
              <WifiOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Sem conexão — exibindo conteúdo em cache offline</span>
            </div>
          </div>
        )}

        {viewAs && (
          <div
            role="status"
            className={`${mobileMenuOpen ? "hidden md:flex" : "flex"} flex-wrap items-center justify-between gap-3 border-b border-warning-line bg-warning-soft px-4 py-3 md:px-8`}
          >
            {testNotice}
            <button
              type="button"
              onClick={returnToAdmin}
              className="inline-flex min-h-11 items-center gap-2 rounded-control bg-ink px-4 text-sm font-semibold text-canvas hover:bg-ink-hover"
            >
              Voltar ao admin
            </button>
          </div>
        )}

        <main className="flex-1 px-4 py-6 pb-24 md:px-8 md:py-8 md:pb-10">
          {/* key por rota: transição leve de entrada a cada tela (respeita reduced-motion) */}
          <div
            key={location.pathname}
            className="foc-enter mx-auto max-w-6xl"
          >
            {isTrainer && <BillingAlertsBanner />}
            {children}
          </div>
        </main>
      </div>

      {/* Bottom Navigation Mobile (<= 5 itens, alvos >= 44px) */}
      <nav
        aria-label="Navegação inferior"
        data-compact={compactNav}
        className="foc-bottom-nav fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 px-2 pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_16px_-10px_rgba(22,24,28,0.15)] backdrop-blur md:hidden"
      >
        <div className="mx-auto flex max-w-lg items-center justify-around">
          {primaryItems.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.to}
                to={item.to}
                aria-current={activeTo === item.to ? "page" : undefined}
                aria-label={item.shortLabel}
                onClick={() => { setNavTap((n) => n + 1); setMobileMenuOpen(false); }}
                className={`foc-nav-target group flex min-w-14 flex-1 flex-col items-center justify-center gap-0.5 py-1.5 text-[11px] font-medium transition-colors ${
                  activeTo === item.to ? "text-brand-ink" : "text-ink-secondary"
                }`}
              >
                {(() => {
                  const isActive = activeTo === item.to;
                  return (
                    <>
                      {/* Pílula ciano suave atrás do ícone ativo (acento pontual) */}
                      <span
                        className={`inline-flex h-7 w-12 items-center justify-center rounded-full transition-colors duration-[var(--motion-enter)] ${
                          isActive
                            ? "bg-brand-soft"
                            : "group-active:bg-surface-subtle"
                        }`}
                      >
                        <Icon
                          key={`${activeTo}-${navTap}`}
                          className="foc-nav-icon h-5 w-5"
                          strokeWidth={isActive ? 2.1 : 1.75}
                          aria-hidden="true"
                        />
                      </span>
                      <span
                        className={`foc-nav-label truncate ${isActive ? "font-semibold" : ""}`}
                      >
                        {item.shortLabel}
                      </span>
                    </>
                  );
                })()}
              </Link>
            );
          })}
          {moreItems.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setNavTap((n) => n + 1);
                setMobileMenuOpen((prev) => !prev);
                window.scrollTo({ top: 0 });
              }}
              aria-label="Mais"
              aria-expanded={mobileMenuOpen}
              className={`foc-nav-target flex min-w-14 flex-1 flex-col items-center justify-center gap-0.5 py-1.5 text-[11px] font-medium ${
                mobileMenuOpen || moreActive
                  ? "text-brand-ink"
                  : "text-ink-secondary"
              }`}
            >
              <span
                className={`inline-flex h-7 w-12 items-center justify-center rounded-full transition-colors duration-[var(--motion-enter)] ${
                  mobileMenuOpen || moreActive ? "bg-brand-soft" : ""
                }`}
              >
                <MoreHorizontal
                  key={`${activeTo}-${navTap}`}
                  className="foc-nav-icon h-5 w-5"
                  strokeWidth={ICON_STROKE}
                  aria-hidden="true"
                />
              </span>
              <span className="foc-nav-label">Mais</span>
            </button>
          )}
        </div>
      </nav>
    </div>
  );
}
