import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  MailCheck,
  ShieldCheck,
  UserPlus,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { appPath, safeReturnPath } from '../lib/appBase';
import { isTurnstileEnabled } from '../lib/turnstile';
import { isValidCpf, CPF_INVALID_MESSAGE } from '../domain/cpf';
import { BrandMark, Button, Field, TextInput } from '../components/ui';
import { CpfConsentFields } from '../components/CpfConsentFields';
import { PasswordInput } from '../components/shell/PasswordInput';

/**
 * Cadastro GRATUITO do aluno (/app/cadastro): CPF obrigatório e validado (1 CPF = 1 conta),
 * consentimento LGPD explícito, anti-robô (Turnstile) e confirmação de e-mail obrigatória.
 * Personal trainer NÃO se cadastra aqui (entra pela assinatura em /assinar).
 */
export function StudentSignUpPage() {
  const { signUpStudentFree } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  // Veio do perfil público (ex.: Agendar consultoria): volta para lá depois de confirmar e entrar
  const returnTo = safeReturnPath(searchParams.get('voltar'));
  const loginPath = appPath(returnTo ? `/entrar?voltar=${encodeURIComponent(returnTo)}` : '/entrar');

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [cpf, setCpf] = useState('');
  const [cpfConsent, setCpfConsent] = useState(false);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmationSentTo, setConfirmationSentTo] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password !== confirmPassword) {
      setError('As senhas digitadas não coincidem.');
      return;
    }
    if (!isValidCpf(cpf)) {
      setError(CPF_INVALID_MESSAGE);
      return;
    }
    if (isTurnstileEnabled() && !captchaToken) {
      setError('Conclua a verificação anti-robô antes de criar a conta.');
      return;
    }
    setSubmitting(true);
    try {
      const result = await signUpStudentFree({
        fullName,
        email,
        password,
        cpf,
        cpfConsent,
        captchaToken: captchaToken ?? undefined,
        returnTo: returnTo ?? undefined,
      });
      if (result.emailConfirmationRequired) {
        setConfirmationSentTo(email.trim().toLowerCase());
      } else {
        navigate(returnTo ?? appPath('/aluno'), { replace: true });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível criar sua conta.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-dvh flex-col bg-canvas lg:grid lg:grid-cols-12">
      <section className="order-2 border-t border-line bg-surface-subtle px-6 py-10 text-ink lg:order-none lg:border-t-0 lg:border-r lg:col-span-5 lg:flex lg:flex-col lg:justify-between lg:px-12 lg:py-12">
        <div>
          <div className="flex items-center justify-between gap-4">
            <Link to="/" aria-label="Voltar para a página inicial">
              <BrandMark />
            </Link>
            <Link
              to={loginPath}
              className="inline-flex min-h-11 items-center gap-1 text-xs text-ink-secondary hover:text-ink"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Já tenho conta
            </Link>
          </div>
          <h1 className="mt-10 font-display text-3xl font-bold leading-tight">
            Conta de aluno grátis
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-ink-secondary">
            Crie seu acesso, encontre um personal perto de você e treine com a ficha, as animações e
            a evolução no celular.
          </p>
          <ul className="mt-8 space-y-3 text-sm text-ink-secondary">
            <li className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-brand-ink" aria-hidden="true" />
              <span>Sem custo para o aluno.</span>
            </li>
            <li className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-brand-ink" aria-hidden="true" />
              <span>Uma conta por pessoa: o CPF evita perfis duplicados.</span>
            </li>
            <li className="flex items-start gap-2.5">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-brand-ink" aria-hidden="true" />
              <span>CPF e dados de saúde protegidos pela LGPD e nunca exibidos a terceiros.</span>
            </li>
          </ul>
        </div>
        <p className="mt-10 border-t border-border pt-5 text-xs text-ink-muted">
          FOC Forma · Plataforma FOC Smart
        </p>
      </section>

      <section className="order-1 flex items-center justify-center px-4 py-10 sm:px-8 lg:order-none lg:col-span-7 lg:px-14">
        <div className="w-full max-w-md space-y-6">
          {/* No celular o formulário vem primeiro; a marca aparece aqui */}
          <div className="lg:hidden">
            <BrandMark />
          </div>
          <div>
            <h2 className="font-display text-2xl font-bold text-ink">Criar conta de aluno</h2>
            <p className="mt-1 text-sm text-ink-secondary">
              Recebeu convite do seu personal? Use o link do convite para já entrar vinculado.
            </p>
          </div>

          {confirmationSentTo ? (
            <div
              role="status"
              className="space-y-3 rounded-card border border-success-line bg-success-soft p-5 text-sm text-success"
            >
              <div className="flex items-center gap-2 font-semibold">
                <MailCheck className="h-5 w-5 shrink-0" aria-hidden="true" />
                Confirme seu e-mail para ativar a conta
              </div>
              <p className="text-xs leading-relaxed">
                Enviamos um link para <strong>{confirmationSentTo}</strong>. Abra sua caixa de
                entrada (ou spam), clique no link e depois entre com sua senha.
              </p>
              <Link to={loginPath}>
                <Button type="button" variant="primary">
                  Ir para o login
                </Button>
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <Field label="Nome completo" htmlFor="signup-name">
                <TextInput
                  id="signup-name"
                  required
                  minLength={3}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  autoComplete="name"
                />
              </Field>
              <Field label="E-mail" htmlFor="signup-email">
                <TextInput
                  id="signup-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nome@exemplo.com"
                  autoComplete="email"
                />
              </Field>
              <Field label="Crie sua senha" htmlFor="signup-password">
                <PasswordInput
                  id="signup-password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Mínimo de 8 caracteres"
                  autoComplete="new-password"
                />
              </Field>
              <Field label="Confirme sua senha" htmlFor="signup-password-confirm">
                <PasswordInput
                  id="signup-password-confirm"
                  required
                  minLength={8}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  autoComplete="new-password"
                />
              </Field>

              <CpfConsentFields
                idPrefix="signup"
                cpf={cpf}
                onCpfChange={setCpf}
                consent={cpfConsent}
                onConsentChange={setCpfConsent}
                onCaptchaToken={setCaptchaToken}
              />

              {error && (
                <div
                  role="alert"
                  className="rounded-control border border-danger-line bg-danger-soft px-3.5 py-2.5 text-sm text-danger"
                >
                  {error}
                </div>
              )}

              <Button type="submit" variant="primary" size="lg" loading={submitting} className="w-full">
                <UserPlus className="h-4 w-4" aria-hidden="true" />
                <span>{submitting ? 'Criando conta...' : 'Criar conta grátis'}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </form>
          )}
        </div>
      </section>
    </div>
  );
}
