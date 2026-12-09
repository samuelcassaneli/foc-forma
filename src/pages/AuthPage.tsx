import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Lock, ShieldCheck, User, UserCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { DEMO_USERS } from '../data/demoSeed';
import { BrandMark, Button, Field, StatusBadge, TextInput } from '../components/ui';

export function AuthPage() {
  const { signIn, signUpPersonal, isSupabaseReady } = useAuth();
  const navigate = useNavigate();

  const [mode, setMode] = useState<'login' | 'cadastro'>('login');
  const [email, setEmail] = useState(isSupabaseReady ? '' : 'personal@focforma.demo');
  const [password, setPassword] = useState(isSupabaseReady ? '' : 'demo123');
  const [fullName, setFullName] = useState('');
  const [cref, setCref] = useState('');
  const [phone, setPhone] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMessage(null);
    setSubmitting(true);
    try {
      if (mode === 'login') {
        const profile = await signIn(email, password);
        navigate(profile.role === 'personal' ? '/personal' : '/aluno', { replace: true });
      } else {
        const result = await signUpPersonal({ fullName, email, password, cref, phone });
        if (result.emailConfirmationRequired) {
          setInfoMessage(
            'Conta criada no Supabase! Verifique seu e-mail para confirmar o cadastro e depois faça login.'
          );
          setMode('login');
        } else if (result.user) {
          navigate(result.user.role === 'personal' ? '/personal' : '/aluno', { replace: true });
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha na autenticação.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickDemo = async (demoEmail: string, demoPassword: string) => {
    setError(null);
    setSubmitting(true);
    try {
      const profile = await signIn(demoEmail, demoPassword);
      navigate(profile.role === 'personal' ? '/personal' : '/aluno', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao entrar na conta demo.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-dvh bg-[#f7f8f7] lg:grid lg:grid-cols-12">
      {/* Painel Institucional Escuro FOC Smart */}
      <section className="bg-[#16181C] px-6 py-10 text-[#f7f8f7] lg:col-span-5 lg:flex lg:flex-col lg:justify-between lg:px-12 lg:py-12">
        <div>
          <BrandMark />
          <h1 className="mt-10 font-display text-3xl font-bold leading-tight text-[#f7f8f7] lg:text-4xl">
            Prescrição de treino e avaliação física em um só fluxo.
          </h1>
          <p className="mt-4 max-w-md text-sm leading-relaxed text-[#b8c0cc]">
            O personal organiza alunos, monta fichas com animações de execução e gera relatórios de
            avaliação física em PDF. O aluno acessa apenas os próprios treinos, dá check-in na
            academia mesmo offline e acompanha sua evolução.
          </p>

          <ul className="mt-8 space-y-3.5 text-sm text-[#d6dce5]">
            <li className="flex items-start gap-3">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#35C8D8]" aria-hidden="true" />
              <span>Controle de acesso separado por perfil (Personal e Aluno) com isolamento RLS.</span>
            </li>
            <li className="flex items-start gap-3">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#35C8D8]" aria-hidden="true" />
              <span>Execução guiada com animação, passo a passo, erros comuns e timer de descanso.</span>
            </li>
            <li className="flex items-start gap-3">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#35C8D8]" aria-hidden="true" />
              <span>
                Avaliação física completa (anamnese, Pollock 3/7 dobras, medidas) com relatório PDF
                comparativo.
              </span>
            </li>
            <li className="flex items-start gap-3">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#35C8D8]" aria-hidden="true" />
              <span>
                Conformidade LGPD para dados sensíveis de saúde e fotos de evolução mediante
                autorização explícita.
              </span>
            </li>
          </ul>
        </div>

        <div className="mt-10 border-t border-[#282d36] pt-5 text-xs text-[#9ea6b2]">
          <p>
            {isSupabaseReady
              ? 'Backend Supabase ativo (Auth + Postgres + RLS + Storage).'
              : 'Ambiente de demonstração local ativo — chaves do Supabase serão conectadas via .env.local.'}
          </p>
        </div>
      </section>

      {/* Painel de Autenticação */}
      <section className="flex items-center justify-center px-4 py-10 sm:px-8 lg:col-span-7 lg:px-14">
        <div className="w-full max-w-md space-y-6">
          <div>
            <h2 className="font-display text-2xl font-bold text-[#16181C]">
              {mode === 'login' ? 'Entrar no FOC Forma' : 'Criar conta de Personal Trainer'}
            </h2>
            <p className="mt-1 text-sm text-[#4a5058]">
              {mode === 'login'
                ? 'Personal trainers e alunos acessam com e-mail e senha cadastrados.'
                : 'Cadastre seu perfil profissional para gerenciar alunos, treinos e avaliações.'}
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Tipo de acesso"
            className="grid grid-cols-2 rounded-lg bg-[#eef1f0] p-1 border border-[#dce1de]"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'login'}
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`min-h-10 rounded-md text-sm font-medium transition-colors ${
                mode === 'login'
                  ? 'bg-white text-[#16181C] shadow-xs'
                  : 'text-[#4a5058] hover:text-[#16181C]'
              }`}
            >
              Entrar
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'cadastro'}
              onClick={() => {
                setMode('cadastro');
                setEmail('');
                setPassword('');
                setError(null);
              }}
              className={`min-h-10 rounded-md text-sm font-medium transition-colors ${
                mode === 'cadastro'
                  ? 'bg-white text-[#16181C] shadow-xs'
                  : 'text-[#4a5058] hover:text-[#16181C]'
              }`}
            >
              Cadastro Personal
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'cadastro' && (
              <>
                <Field label="Nome completo" htmlFor="signup-name">
                  <TextInput
                    id="signup-name"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Ex.: Rafael Mendes"
                    autoComplete="name"
                  />
                </Field>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Field label="Registro CREF" htmlFor="signup-cref">
                    <TextInput
                      id="signup-cref"
                      value={cref}
                      onChange={(e) => setCref(e.target.value)}
                      placeholder="000000-G/UF"
                    />
                  </Field>
                  <Field label="Telefone / WhatsApp" htmlFor="signup-phone">
                    <TextInput
                      id="signup-phone"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="(11) 99999-9999"
                      autoComplete="tel"
                    />
                  </Field>
                </div>
              </>
            )}

            <Field label="E-mail" htmlFor="auth-email">
              <TextInput
                id="auth-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nome@exemplo.com"
                autoComplete="email"
              />
            </Field>

            <Field
              label="Senha"
              htmlFor="auth-password"
              helper={
                mode === 'cadastro'
                  ? 'Mínimo de 6 caracteres. Alunos recebem o acesso criado pelo personal.'
                  : undefined
              }
            >
              <TextInput
                id="auth-password"
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Digite sua senha"
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              />
            </Field>

            {infoMessage && (
              <div
                role="status"
                className="rounded-lg border border-[#bde4d0] bg-[#e7f5ee] px-3.5 py-2.5 text-sm text-[#157F4C]"
              >
                {infoMessage}
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="rounded-lg border border-[#f4c6c5] bg-[#fdecec] px-3.5 py-2.5 text-sm text-[#B92B27]"
              >
                {error}
              </div>
            )}

            <Button type="submit" variant="dark" disabled={submitting} className="w-full">
              <Lock className="h-4 w-4" aria-hidden="true" />
              <span>
                {submitting
                  ? 'Validando acesso...'
                  : mode === 'login'
                    ? 'Acessar plataforma'
                    : 'Criar conta de Personal'}
              </span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </form>

          {/* Acesso Rápido às Contas DEMO quando Supabase ainda não está configurado */}
          {!isSupabaseReady && (
            <div className="border-t border-[#dce1de] pt-6">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-[#16181C]">
                  Contas de demonstração (dados fictícios)
                </h3>
                <StatusBadge tone="brand">DEMO</StatusBadge>
              </div>
              <p className="mt-1 text-xs text-[#4a5058]">
                Selecione um perfil para testar o isolamento entre Personal e Alunos:
              </p>

              <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {DEMO_USERS.map((demo) => (
                  <button
                    key={demo.id}
                    type="button"
                    disabled={submitting}
                    onClick={() => handleQuickDemo(demo.email, demo.passwordHint)}
                    className="flex min-h-12 items-center justify-between gap-2 rounded-lg border border-[#dce1de] bg-white px-3 py-2.5 text-left transition-colors hover:border-[#0E7482] hover:bg-[#f2fafb]"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-[#16181C]">
                        {demo.fullName.replace(' (DEMO)', '')}
                      </p>
                      <p className="truncate text-[11px] text-[#4a5058]">
                        {demo.role === 'personal' ? 'Personal Trainer' : 'Aluno'}
                      </p>
                    </div>
                    {demo.role === 'personal' ? (
                      <UserCheck className="h-4 w-4 shrink-0 text-[#0E7482]" aria-hidden="true" />
                    ) : (
                      <User className="h-4 w-4 shrink-0 text-[#4a5058]" aria-hidden="true" />
                    )}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
