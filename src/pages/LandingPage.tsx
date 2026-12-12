import { Link, Navigate } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  Compass,
  CreditCard,
  Dumbbell,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  TrendingUp,
  Users,
} from 'lucide-react';
import { BILLING_CONFIG, formatBrlFromCents } from '../lib/billingConfig';
import { appPath } from '../lib/appBase';
import { BrandMark, Card } from '../components/ui';
import { linkButtonClass } from '../components/public/linkStyles';

const BENEFITS = [
  {
    icon: Users,
    title: 'Alunos ilimitados',
    desc: 'Cresça sua carteira presencial e online sem pagar taxa extra por aluno cadastrado.',
  },
  {
    icon: Dumbbell,
    title: 'Treinos com animações HD e modelos',
    desc: 'Catálogo com 44 exercícios em português, upload dos seus próprios vídeos e prescrição em lote.',
  },
  {
    icon: ClipboardCheck,
    title: 'Avaliação física completa em PDF',
    desc: 'Protocolos Pollock 3 e 7 dobras, IMC, RCQ, anamnese e relatório comparativo pronto para enviar.',
  },
  {
    icon: TrendingUp,
    title: 'Check-in em tempo real e cargas',
    desc: 'Veja o treino que o aluno concluiu hoje na academia, o volume total e ajuste a carga em 1 clique.',
  },
  {
    icon: CreditCard,
    title: 'Gestão de mensalidades com Pix',
    desc: 'Controle quem pagou, quem está em dia ou atrasado e deixe o aluno copiar seu Pix direto no app.',
  },
  {
    icon: RefreshCw,
    title: 'Migração simples de outro app',
    desc: 'Modelos reutilizáveis e convite por link ou QR Code no WhatsApp para trazer sua turma em minutos.',
  },
] as const;

const PLAN_ITEMS = [
  'Alunos ilimitados (presencial, online e híbrido)',
  'App PWA instalável no celular do aluno com uso offline',
  'Convites exclusivos com link e QR Code para WhatsApp',
  'Onboarding completo do aluno com PAR-Q e consentimento LGPD',
  'Avaliação física Pollock 3/7 dobras + relatório PDF profissional',
  'Check-in em tempo real, histórico de cargas, medalhas e card compartilhável',
  'Comunidade privada da turma, desafios e treinos em casa / lives',
  'Perfil público para captação de novos alunos no diretório oficial',
  'Gestão financeira de mensalidades e Pix integrada',
];

/** PWA instalado antes da divisão / e /app (start_url antigo '/') abre direto no app. */
function isStandaloneApp(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return Boolean(window.matchMedia?.('(display-mode: standalone)').matches || nav.standalone);
}

export function LandingPage() {
  const priceLabel = formatBrlFromCents(BILLING_CONFIG.monthlyPriceCents);

  if (isStandaloneApp()) {
    return <Navigate to={appPath('/')} replace />;
  }

  return (
    <div className="min-h-dvh bg-canvas text-ink">
      {/* Header fixo limpo */}
      <header className="sticky top-0 z-30 border-b border-border bg-surface/95 text-ink backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3.5 sm:px-8">
          <BrandMark />

          <nav aria-label="Navegação da página" className="hidden items-center gap-6 text-sm text-ink-secondary md:flex">
            <a href="#beneficios" className="hover:text-ink transition-colors">
              Benefícios
            </a>
            <a href="#como-funciona" className="hover:text-ink transition-colors">
              Como funciona
            </a>
            <a href="#plano" className="hover:text-ink transition-colors">
              Plano
            </a>
            <Link to={appPath('/personais')} className="hover:text-ink transition-colors">
              Encontre seu personal
            </Link>
          </nav>

          <div className="flex items-center gap-2">
            <Link
              to={appPath('/entrar')}
              className={linkButtonClass('secondary', 'md', 'text-sm')}
            >
              Entrar
            </Link>
            <Link
              to="/assinar"
              className={linkButtonClass('primary', 'md', 'text-sm')}
            >
              Assinar
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="border-b border-line bg-canvas">
        <div className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-10 px-4 py-16 sm:px-8 lg:grid-cols-12 lg:py-24">
          <div className="space-y-6 lg:col-span-7">
            <h1 className="font-display text-3xl font-bold leading-tight text-ink sm:text-5xl">
              Prescreva treinos, avalie com PDF e gerencie alunos ilimitados em um só app.
            </h1>
            <p className="max-w-xl text-base leading-relaxed text-ink-secondary">
              O FOC Forma é a plataforma completa para personal trainers: seus alunos acessam o
              treino com animações no celular mesmo offline na academia, enquanto você acompanha
              cargas, check-ins, evolução e mensalidades em tempo real.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Link
                to="/assinar"
                className={linkButtonClass('primary', 'lg')}
              >
                Assinar plano Personal · {priceLabel}/mês
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                to={appPath('/entrar')}
                className={linkButtonClass('secondary', 'lg')}
              >
                Já sou assinante ou aluno · Entrar
              </Link>
            </div>

            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-2 text-xs text-ink-muted">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-brand-ink" aria-hidden="true" />
                Alunos ilimitados inclusos
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Smartphone className="h-4 w-4 text-brand-ink" aria-hidden="true" />
                PWA offline-first (Android, iOS e Desktop)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-brand-ink" aria-hidden="true" />
                Conformidade LGPD e dados protegidos
              </span>
            </div>
          </div>

          {/* Cartão resumo visual técnico */}
          <div className="lg:col-span-5">
            <Card className="space-y-5 rounded-sheet p-6">
              <div className="flex items-center justify-between border-b border-line pb-4">
                <div>
                  <p className="text-xs font-medium text-ink-muted">Fluxo do Personal</p>
                  <p className="font-display text-lg font-bold text-ink">
                    Operação completa no bolso
                  </p>
                </div>
                <span className="rounded-full border border-brand-line bg-brand-soft px-2.5 py-1 text-xs font-semibold text-brand-ink tabular-nums">
                  100% PWA
                </span>
              </div>

              <ul className="space-y-3 text-sm text-ink-secondary">
                <li className="flex items-start gap-3">
                  <QrCode className="mt-0.5 h-4 w-4 shrink-0 text-brand-ink" aria-hidden="true" />
                  <span>Convite exclusivo com link e QR Code para cada aluno no WhatsApp.</span>
                </li>
                <li className="flex items-start gap-3">
                  <Dumbbell className="mt-0.5 h-4 w-4 shrink-0 text-brand-ink" aria-hidden="true" />
                  <span>Modelos reutilizáveis para prescrever treinos para vários alunos em minutos.</span>
                </li>
                <li className="flex items-start gap-3">
                  <ClipboardCheck className="mt-0.5 h-4 w-4 shrink-0 text-brand-ink" aria-hidden="true" />
                  <span>Avaliação Pollock 3/7 dobras com cálculo automático e relatório PDF.</span>
                </li>
                <li className="flex items-start gap-3">
                  <TrendingUp className="mt-0.5 h-4 w-4 shrink-0 text-brand-ink" aria-hidden="true" />
                  <span>Histórico de carga por exercício e feed de check-ins em tempo real.</span>
                </li>
              </ul>

              <div className="rounded-card border border-border bg-surface-subtle p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs text-ink-muted">Procurando um personal trainer?</p>
                  <p className="text-sm font-semibold text-ink">
                    Busque por cidade, online ou especialidade
                  </p>
                </div>
                <Link
                  to={appPath('/personais')}
                  className={linkButtonClass('secondary', 'md', 'shrink-0 text-sm')}
                >
                  <Compass className="h-3.5 w-3.5" aria-hidden="true" />
                  Diretório
                </Link>
              </div>
            </Card>
          </div>
        </div>
      </section>

      {/* Benefícios */}
      <section id="beneficios" className="mx-auto max-w-6xl px-4 py-16 sm:px-8">
        <div className="max-w-2xl">
          <h2 className="font-display text-2xl font-bold text-ink sm:text-3xl">
            Tudo que um personal precisa para escalar o atendimento com qualidade
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
            Feito para o dia a dia real na academia e na consultoria online, sem travas por número
            de alunos e sem depender de aprovação em lojas de aplicativos.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {BENEFITS.map((item) => {
            const Icon = item.icon;
            return (
              <Card as="article" key={item.title} className="space-y-3 p-6">
                <div className="inline-flex h-10 w-10 items-center justify-center rounded-control bg-brand-soft text-brand-ink">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </div>
                <h3 className="font-display text-base font-bold text-ink">{item.title}</h3>
                <p className="text-sm leading-relaxed text-ink-secondary">{item.desc}</p>
              </Card>
            );
          })}
        </div>
      </section>

      {/* Como funciona */}
      <section id="como-funciona" className="border-y border-border bg-surface">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-8">
          <h2 className="font-display text-2xl font-bold text-ink sm:text-3xl">
            Comece a atender no FOC Forma em 3 passos
          </h2>

          <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-3">
            {[
              {
                num: '01',
                title: 'Assine e configure seu perfil',
                desc: 'Ative seu plano Personal, preencha CREF, especialidades, chave Pix e escolha se quer aparecer no diretório Encontre seu personal.',
              },
              {
                num: '02',
                title: 'Convide seus alunos pelo WhatsApp',
                desc: 'Cada aluno recebe um link e QR Code exclusivo, completa o onboarding (rotina, lesões PAR-Q e LGPD) e instala o app no celular.',
              },
              {
                num: '03',
                title: 'Prescreva, acompanhe e evolua',
                desc: 'Monte fichas em minutos, acompanhe os check-ins em tempo real, ajuste cargas pelo histórico e entregue avaliações físicas em PDF.',
              },
            ].map((step) => (
              <Card key={step.num} className="space-y-2.5 bg-canvas p-6 shadow-none">
                <span className="font-display text-2xl font-bold text-brand-ink tabular-nums">
                  {step.num}
                </span>
                <h3 className="font-display text-base font-bold text-ink">{step.title}</h3>
                <p className="text-sm leading-relaxed text-ink-secondary">{step.desc}</p>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* Seção de Preço / Plano Único */}
      <section id="plano" className="mx-auto max-w-4xl px-4 py-16 sm:px-8">
        <Card className="rounded-sheet p-6 shadow-raised sm:p-10">
          <div className="flex flex-wrap items-end justify-between gap-6 border-b border-line pb-6">
            <div>
              <h2 className="font-display text-2xl font-bold text-ink sm:text-3xl">
                {BILLING_CONFIG.planName}
              </h2>
              <p className="mt-1 text-sm text-ink-secondary">
                Preço transparente por personal trainer, com todos os recursos e alunos ilimitados.
              </p>
            </div>
            <div className="text-left sm:text-right">
              <p className="font-display text-4xl font-bold text-ink tabular-nums">
                {priceLabel}
                <span className="text-base font-normal text-ink-secondary">/mês</span>
              </p>
              <p className="mt-0.5 text-xs font-semibold text-brand-ink">
                {BILLING_CONFIG.trialDays} dias grátis · Sem taxa por aluno · Cancele quando quiser
              </p>
              {BILLING_CONFIG.savingsVsCompetitorCents > 0 && (
                <p className="mt-1 text-xs text-ink-secondary">
                  <span className="line-through">
                    {formatBrlFromCents(
                      BILLING_CONFIG.monthlyPriceCents + BILLING_CONFIG.savingsVsCompetitorCents
                    )}
                  </span>{' '}
                  no app mais usado do mercado ·{' '}
                  <strong className="text-ink">
                    {formatBrlFromCents(BILLING_CONFIG.savingsVsCompetitorCents)} a menos por mês
                  </strong>
                </p>
              )}
            </div>
          </div>

          <ul className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {PLAN_ITEMS.map((feature) => (
              <li key={feature} className="flex items-start gap-2.5 text-sm text-ink">
                <CheckCircle2
                  className="mt-0.5 h-4 w-4 shrink-0 text-brand-ink"
                  aria-hidden="true"
                />
                <span>{feature}</span>
              </li>
            ))}
          </ul>

          <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-line pt-6">
            <p className="text-xs text-ink-secondary">
              Pagamento seguro pelo Mercado Pago. Acesso liberado automaticamente após a confirmação.
            </p>
            <Link to="/assinar" className={linkButtonClass('primary', 'lg', 'px-7')}>
              Testar {BILLING_CONFIG.trialDays} dias grátis
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </Card>
      </section>

      {/* Rodapé */}
      <footer className="border-t border-border bg-surface">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-8 text-xs text-ink-secondary sm:px-8">
          <div className="flex items-center gap-3">
            <BrandMark compact />
            <span>FOC Forma · Plataforma FOC Smart</span>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <Link to={appPath('/entrar')} className="hover:text-ink">
              Acessar aplicativo
            </Link>
            <Link to={appPath('/personais')} className="hover:text-ink">
              Encontre seu personal
            </Link>
            <Link to="/assinar" className="font-semibold text-brand-ink hover:underline">
              Assinar plano Personal
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
