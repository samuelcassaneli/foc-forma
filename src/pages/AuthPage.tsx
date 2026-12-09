import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Compass, Lock, MailCheck, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { BrandMark, Button, Field, TextInput } from '../components/ui';

type AuthMode = 'login' | 'cadastro_personal';

export function AuthPage() {
  const { signIn, signUpPersonal, isSupabaseReady } = useAuth();
  const navigate = useNavigate();

  const [mode, setMode] = useState<AuthMode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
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
        const dest =
          profile.role === 'admin'
            ? '/admin'
            : profile.role === 'personal'
              ? '/personal'
              : '/aluno';
        navigate(dest, { replace: true });
      } else {
        const result = await signUpPersonal({ fullName, email, password, cref, phone });
        if (result.emailConfirmationRequired) {
          setInfoMessage(
            'Conta de personal criada! Verifique sua caixa de entrada (ou spam), confirme o link de ativação e depois faça login.'
          );
          setMode('login');
        } else if (result.user) {
          navigate('/personal', { replace: true });
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha na autenticação.');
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
            avaliação física em PDF. O aluno entra por convite do seu personal, dá check-in na
            academia mesmo offline e acompanha sua evolução.
          </p>

          <ul className="mt-8 space-y-3.5 text-sm text-[#d6dce5]">
            <li className="flex items-start gap-3">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#35C8D8]" aria-hidden="true" />
              <span>Controle de acesso separado por perfil (Personal e Aluno) com isolamento RLS.</span>
            </li>
            <li className="flex items-start gap-3">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#35C8D8]" aria-hidden="true" />
              <span>Execução guiada com animação, cadência, erros comuns e timer de descanso.</span>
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
          <p>FOC Forma · Plataforma FOC Smart</p>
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
                ? 'Personal trainers e alunos convidados acessam com e-mail e senha.'
                : 'Cadastre seu perfil profissional para convidar alunos, prescrever treinos e gerar avaliações.'}
            </p>
          </div>

          {!isSupabaseReady && (
            <div
              role="alert"
              className="rounded-lg border border-[#f2d6a6] bg-[#fef4e4] px-3.5 py-2.5 text-xs text-[#9A5B00]"
            >
              Conexão com o servidor indisponível neste build. Verifique as variáveis de ambiente.
            </div>
          )}

          <div
            role="tablist"
            aria-label="Tipo de acesso"
            className="grid grid-cols-2 rounded-lg border border-[#dce1de] bg-[#eef1f0] p-1"
          >
            {(
              [
                ['login', 'Entrar'],
                ['cadastro_personal', 'Sou Personal Trainer'],
              ] as Array<[AuthMode, string]>
            ).map(([tabMode, label]) => (
              <button
                key={tabMode}
                type="button"
                role="tab"
                aria-selected={mode === tabMode}
                onClick={() => {
                  setMode(tabMode);
                  setError(null);
                  setInfoMessage(null);
                }}
                className={`min-h-10 rounded-md px-2 text-xs sm:text-sm font-medium transition-colors ${
                  mode === tabMode
                    ? 'bg-white text-[#16181C] shadow-xs'
                    : 'text-[#4a5058] hover:text-[#16181C]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'cadastro_personal' && (
              <>
                <Field label="Nome completo" htmlFor="signup-name">
                  <TextInput
                    id="signup-name"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Seu nome completo"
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
              label={mode === 'login' ? 'Senha' : 'Crie sua senha'}
              htmlFor="auth-password"
              helper={
                mode === 'cadastro_personal'
                  ? 'Mínimo de 6 caracteres. Você receberá um e-mail de confirmação para liberar o acesso.'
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
                className="flex items-start gap-2.5 rounded-lg border border-[#bde4d0] bg-[#e7f5ee] px-3.5 py-3 text-sm text-[#157F4C]"
              >
                <MailCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{infoMessage}</span>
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
                  ? 'Processando...'
                  : mode === 'login'
                    ? 'Acessar plataforma'
                    : 'Criar conta de Personal'}
              </span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </form>

          {/* Orientação clara para alunos: entrada exclusiva por convite ou diretório de personais */}
          <div className="rounded-xl border border-[#dce1de] bg-white p-4 space-y-2.5">
            <p className="text-xs font-semibold text-[#16181C]">É aluno e quer começar a treinar?</p>
            <p className="text-xs leading-relaxed text-[#4a5058]">
              O acesso de aluno no FOC Forma é exclusivo por <strong>convite do seu personal</strong>.
              Se você já recebeu um link ou QR Code, abra-o para criar sua senha. Ainda não tem
              personal?
            </p>
            <Link
              to="/personais"
              className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-[#b7e6ec] bg-[#f2fafb] px-3.5 text-xs font-semibold text-[#0E7482] transition-colors hover:bg-[#e6f7f9]"
            >
              <Compass className="h-4 w-4" aria-hidden="true" />
              Encontre seu personal trainer
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
