import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Compass,
  CreditCard,
  Lock,
  MailCheck,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { dataService, EMAIL_NOT_CONFIRMED_MESSAGE } from '../services/dataService';
import { appPath, safeReturnPath } from '../lib/appBase';
import type { UserProfile } from '../types/domain';
import { BrandMark, Button, Field, TextInput } from '../components/ui';

/**
 * Tela de Login do FOC Forma (/app/entrar).
 * - Alunos: convite do personal (/app/convite/:token) ou conta grátis com CPF (/app/cadastro).
 * - Personais: somente pela assinatura na landing page (/ -> /assinar), sem cadastro livre.
 */
export function AuthPage() {
  const { signIn, isSupabaseReady, user, loading } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchParams] = useSearchParams();
  // "Esqueci minha senha": e-mail com link único do Supabase Auth para /app/redefinir-senha
  const [forgotMode, setForgotMode] = useState(searchParams.get('esqueci') === '1');
  const [info, setInfo] = useState<string | null>(
    searchParams.get('senha') === 'redefinida'
      ? 'Senha redefinida. Entre com a nova senha.'
      : searchParams.get('confirmado') === '1'
        ? 'E-mail confirmado. Entre com sua senha para continuar.'
        : null
  );
  const safeReturn = safeReturnPath(searchParams.get('voltar'));
  const destFor = (role: UserProfile['role']) =>
    role === 'admin'
      ? appPath('/admin')
      : role === 'personal'
        ? appPath('/personal')
        : safeReturn ?? appPath('/aluno');

  // Já entrou (ex.: o link de confirmação abriu a sessão): segue direto, sem pedir a senha de novo
  useEffect(() => {
    if (!loading && user) navigate(destFor(user.role), { replace: true });
  }, [loading, user?.id]);

  const [resending, setResending] = useState(false);
  const handleResendConfirmation = async () => {
    setResending(true);
    try {
      await dataService.resendConfirmationEmail(email);
      setError(null);
      setInfo('Enviamos um novo link de confirmação. Abra o e-mail e depois entre com sua senha.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível reenviar o e-mail.');
    } finally {
      setResending(false);
    }
  };

  const handleForgot = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setSubmitting(true);
    try {
      await dataService.sendPasswordReset(email);
      // Mesma resposta para e-mail com ou sem conta (não revela quem é cadastrado)
      setInfo(
        'Se houver uma conta com este e-mail, enviamos um link para criar uma nova senha. O link vale por tempo limitado e só pode ser usado uma vez.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível enviar o e-mail.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const profile = await signIn(email, password);
      // Volta para o perfil público de onde o aluno veio (ex.: "Agendar consultoria")
      const dest = destFor(profile.role);
      navigate(dest, { replace: true });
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
          <div className="flex items-center justify-between gap-4">
            <Link to="/" aria-label="Voltar para a página inicial">
              <BrandMark />
            </Link>
            <Link
              to="/"
              className="inline-flex items-center gap-1 text-xs text-[#c9cfd8] hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Página inicial
            </Link>
          </div>

          <h1 className="mt-10 font-display text-3xl font-bold leading-tight text-[#f7f8f7] lg:text-4xl">
            Prescrição de treino e avaliação física em um só fluxo.
          </h1>
          <p className="mt-4 max-w-md text-sm leading-relaxed text-[#b8c0cc]">
            Acesso restrito a personal trainers assinantes e alunos convidados. Treinos com
            animações de execução, check-in offline na academia e avaliações físicas em PDF.
          </p>

          <ul className="mt-8 space-y-3.5 text-sm text-[#d6dce5]">
            <li className="flex items-start gap-3">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#35C8D8]" aria-hidden="true" />
              <span>Controle de acesso separado por perfil (Personal, Aluno e Admin) com RLS.</span>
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

      {/* Painel de Login Exclusivo (sem cadastro aberto) */}
      <section className="flex items-center justify-center px-4 py-10 sm:px-8 lg:col-span-7 lg:px-14">
        <div className="w-full max-w-md space-y-6">
          <div>
            <h2 className="font-display text-2xl font-bold text-[#16181C]">Entrar no FOC Forma</h2>
            <p className="mt-1 text-sm text-[#4a5058]">
              Use o e-mail e a senha da sua conta de personal assinante ou de aluno.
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

          <form onSubmit={forgotMode ? handleForgot : handleSubmit} className="space-y-4">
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

            {!forgotMode && (
              <Field label="Senha" htmlFor="auth-password">
                <TextInput
                  id="auth-password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Digite sua senha"
                  autoComplete="current-password"
                />
              </Field>
            )}

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => {
                  setForgotMode((v) => !v);
                  setError(null);
                  setInfo(null);
                }}
                className="min-h-11 text-xs font-semibold text-[#0E7482] hover:underline"
              >
                {forgotMode ? 'Voltar para entrar com senha' : 'Esqueci minha senha'}
              </button>
            </div>

            {info && (
              <div
                role="status"
                className="flex items-start gap-2.5 rounded-lg border border-[#bde4d0] bg-[#e7f5ee] px-3.5 py-3 text-sm text-[#157F4C]"
              >
                <MailCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{info}</span>
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="rounded-lg border border-[#f4c6c5] bg-[#fdecec] px-3.5 py-2.5 text-sm text-[#B92B27]"
              >
                {error}
                {error === EMAIL_NOT_CONFIRMED_MESSAGE && (
                  <button
                    type="button"
                    onClick={handleResendConfirmation}
                    disabled={resending}
                    className="mt-2 block min-h-11 font-semibold text-[#0E7482] hover:underline"
                  >
                    {resending ? 'Reenviando...' : 'Reenviar e-mail de confirmação'}
                  </button>
                )}
              </div>
            )}

            <Button type="submit" variant="dark" disabled={submitting} className="w-full min-h-12">
              <Lock className="h-4 w-4" aria-hidden="true" />
              <span>
                {forgotMode
                  ? submitting
                    ? 'Enviando...'
                    : 'Enviar link de redefinição'
                  : submitting
                    ? 'Entrando...'
                    : 'Acessar plataforma'}
              </span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </form>

          {/* Entradas controladas: Personal via Assinatura | Aluno via Convite ou Diretório */}
          <div className="space-y-3 pt-2">
            <div className="rounded-xl border border-[#dce1de] bg-white p-4 space-y-2.5">
              <p className="text-xs font-semibold text-[#16181C]">
                É personal trainer e ainda não é assinante?
              </p>
              <p className="text-xs leading-relaxed text-[#4a5058]">
                Conheça os benefícios do plano com alunos ilimitados e ative sua assinatura.
              </p>
              <Link
                to="/assinar"
                className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-[#16181C] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-[#262a31]"
              >
                <CreditCard className="h-3.5 w-3.5 text-[#35C8D8]" aria-hidden="true" />
                Ver plano e assinar
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>

            <div className="rounded-xl border border-[#dce1de] bg-white p-4 space-y-2.5">
              <p className="text-xs font-semibold text-[#16181C]">É aluno e ainda não tem conta?</p>
              <p className="text-xs leading-relaxed text-[#4a5058]">
                Recebeu convite? Use o link do seu personal. Sem treinador ainda? Crie sua conta
                grátis e encontre um profissional perto de você.
              </p>
              <div className="flex flex-wrap gap-2">
                <Link
                  to={appPath('/cadastro')}
                  className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-[#16181C] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-[#262a31]"
                >
                  Criar conta grátis de aluno
                </Link>
                <Link
                  to={appPath('/personais')}
                  className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-[#b7e6ec] bg-[#f2fafb] px-3.5 text-xs font-semibold text-[#0E7482] transition-colors hover:bg-[#e6f7f9]"
                >
                  <Compass className="h-4 w-4" aria-hidden="true" />
                  Encontre seu personal trainer
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
