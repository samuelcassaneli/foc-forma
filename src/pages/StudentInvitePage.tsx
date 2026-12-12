import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  Lock,
  MailCheck,
  MapPin,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { dataService } from '../services/dataService';
import type { StudentInviteInfo } from '../types/domain';
import { linkButtonClass } from '../components/public/linkStyles';
import { BrandMark, Button, Card, Field, StatusBadge, TextInput } from '../components/ui';
import { CpfConsentFields } from '../components/CpfConsentFields';
import { appPath } from '../lib/appBase';
import { CPF_CONSENT_MESSAGE, CPF_INVALID_MESSAGE, isValidCpf } from '../domain/cpf';
import { isTurnstileEnabled } from '../lib/turnstile';
import { PasswordInput } from '../components/shell/PasswordInput';

export function StudentInvitePage() {
  const { token = '' } = useParams();
  const navigate = useNavigate();
  const { user, signIn, acceptStudentInviteSignUp, refreshSession, switchAccessMode } = useAuth();

  const [invite, setInvite] = useState<StudentInviteInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [authAction, setAuthAction] = useState<'create' | 'login'>('create');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [emailConfirmationSent, setEmailConfirmationSent] = useState(false);
  const [cpf, setCpf] = useState('');
  // Convite de aluno cadastrado sem e-mail: o próprio aluno informa o dele
  const [ownEmail, setOwnEmail] = useState('');
  // Logado + convite sem e-mail: aceite só com toque explícito
  const [confirmAccept, setConfirmAccept] = useState<{ asDual: boolean } | null>(null);
  const [accepting, setAccepting] = useState(false);

  const handleConfirmAccept = async () => {
    if (!user || !confirmAccept) return;
    setAccepting(true);
    setError(null);
    try {
      const linked = await dataService.acceptStudentInviteExistingSession(token);
      if (!linked) {
        setError(
          `Não foi possível aceitar este convite com ${user.email}: ele já foi usado, venceu ou sua conta já é aluna de outro personal. Peça um novo link ao seu personal.`
        );
        return;
      }
      await refreshSession();
      if (confirmAccept.asDual) switchAccessMode('aluno');
      navigate(appPath('/aluno'), { replace: true });
    } finally {
      setAccepting(false);
    }
  };
  const [cpfConsent, setCpfConsent] = useState(false);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    dataService
      .getStudentInvite(token)
      .then(async (info) => {
        if (!active) return;
        setInvite(info);
        // Se o aluno já estiver autenticado (ex.: voltou do link de confirmação de e-mail), vincula direto
        // Conta dupla: personal/admin sem ficha de aluno aceita convite feito para o próprio e-mail
        const accountAcceptsAsStudent =
          user &&
          user.role !== 'aluno' &&
          !user.ownStudentRecordId &&
          info &&
          (!info.studentEmail || user.email.toLowerCase() === info.studentEmail.toLowerCase());
        if (info && user && (user.role === 'aluno' || accountAcceptsAsStudent)) {
          // Convite sem e-mail (aluno cadastrado só com nome + WhatsApp): nunca vincula sozinho ao
          // abrir o link — a pessoa logada confirma com um toque quem é o personal
          if (!info.studentEmail) {
            if (active) setConfirmAccept({ asDual: Boolean(accountAcceptsAsStudent) });
            return;
          }
          const linked = await dataService.acceptStudentInviteExistingSession(token);
          if (linked) {
            await refreshSession();
            if (accountAcceptsAsStudent) switchAccessMode('aluno');
            navigate(appPath('/aluno'), { replace: true });
          } else if (active) {
            // Antes falhava em silêncio: explica por que o vínculo não aconteceu
            setError(
              info.studentEmail
                ? `Você está conectado como ${user.email}, mas este convite é para ${info.studentEmail} ou já foi usado. Entre com o e-mail do convite ou peça um novo link ao seu personal.`
                : `Não foi possível aceitar este convite com ${user.email}: ele já foi usado, venceu ou sua conta já é aluna de outro personal. Peça um novo link ao seu personal.`
            );
          }
        }
      })
      .catch((err) => {
        if (active) {
          setLoadError(err instanceof Error ? err.message : 'Não foi possível validar o convite.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token, user]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!invite) return;
    setError(null);

    if (authAction === 'create') {
      if (password.length < 8) {
        setError('A senha precisa ter pelo menos 8 caracteres.');
        return;
      }
      if (password !== confirmPassword) {
        setError('As senhas digitadas não coincidem.');
        return;
      }
      if (!isValidCpf(cpf)) {
        setError(CPF_INVALID_MESSAGE);
        return;
      }
      if (!cpfConsent) {
        setError(CPF_CONSENT_MESSAGE);
        return;
      }
      if (isTurnstileEnabled() && !captchaToken) {
        setError('Conclua a verificação anti-robô antes de continuar.');
        return;
      }
    }

    setSubmitting(true);
    try {
      if (authAction === 'create') {
        const result = await acceptStudentInviteSignUp({
          inviteToken: token,
          email: invite.studentEmail ? undefined : ownEmail,
          password,
          cpf,
          cpfConsent,
          captchaToken: captchaToken ?? undefined,
        });
        if (result.emailConfirmationRequired) {
          setEmailConfirmationSent(true);
        } else {
          navigate(appPath('/aluno'), { replace: true });
        }
      } else {
        await signIn(invite.studentEmail || ownEmail, password);
        const linked = await dataService.acceptStudentInviteExistingSession(token);
        if (!linked) {
          throw new Error(
            'Você entrou, mas o convite não pôde ser aceito (já usado ou expirado). Peça um novo link ao seu personal.'
          );
        }
        await refreshSession();
        navigate(appPath('/aluno'), { replace: true });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Falha ao aceitar o convite.';
      setError(msg);
      if (/já possui conta|já existe/i.test(msg)) {
        setAuthAction('login');
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-canvas text-sm text-ink-secondary">
        Validando seu convite no FOC Forma...
      </div>
    );
  }

  if (loadError || !invite) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center bg-canvas px-4 text-center">
        <BrandMark />
        <h1 className="mt-6 font-display text-2xl font-bold text-ink">
          Convite não encontrado ou expirado
        </h1>
        <p className="mt-2 max-w-md text-sm text-ink-secondary">
          {loadError ||
            'Peça ao seu personal trainer um novo link de convite ou procure um profissional no diretório FOC Forma.'}
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link to={appPath('/personais')} className={linkButtonClass('primary')}>
            Encontre seu personal
          </Link>
          <Link to={appPath('/entrar')} className={linkButtonClass('secondary')}>
            Ir para login
          </Link>
        </div>
      </div>
    );
  }

  if (confirmAccept && user) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-canvas px-4 py-10">
        <Card as="section" className="w-full max-w-md space-y-4 rounded-sheet p-6 sm:p-8">
          <BrandMark />
          <h1 className="font-display text-xl font-bold text-ink">
            Treinar com {invite.trainerName}?
          </h1>
          <p className="text-sm text-ink-secondary">
            {invite.trainerName} convidou <strong>{invite.studentName}</strong>. Ao aceitar, sua conta
            ({user.email}) passa a ser aluna dele(a) e ele(a) monta seus treinos.
          </p>
          {error && (
            <p role="alert" className="text-sm font-medium text-danger">
              {error}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="primary" disabled={accepting} onClick={handleConfirmAccept}>
              {accepting ? 'Aceitando...' : `Aceitar convite de ${invite.trainerName}`}
            </Button>
            <Button type="button" variant="secondary" onClick={() => navigate(appPath('/'), { replace: true })}>
              Agora não
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-canvas lg:grid lg:grid-cols-12">
      {/* Coluna clara mostrando quem convidou */}
      <section className="border-b border-line bg-surface-subtle px-6 py-10 text-ink lg:border-b-0 lg:border-r lg:col-span-5 lg:flex lg:flex-col lg:justify-between lg:px-12 lg:py-12">
        <div>
          <BrandMark />
          <Card className="mt-8 space-y-3 p-5">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge tone="brand">
                <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                Convite oficial
              </StatusBadge>
              {invite.trainerCref && (
                <span className="text-xs font-medium text-brand-ink">
                  CREF {invite.trainerCref}
                </span>
              )}
            </div>
            <h1 className="font-display text-2xl font-bold text-ink">
              {invite.trainerName} convidou você para treinar no FOC Forma
            </h1>
            {invite.trainerCity && (
              <p className="flex items-center gap-1.5 text-xs text-ink-secondary">
                <MapPin className="h-3.5 w-3.5 text-brand-ink" aria-hidden="true" />
                {invite.trainerCity}
              </p>
            )}
            {invite.trainerSpecialties.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {invite.trainerSpecialties.map((spec) => (
                  <span
                    key={spec}
                    className="rounded-control bg-surface px-2.5 py-1 text-[11px] font-medium text-ink-secondary"
                  >
                    {spec}
                  </span>
                ))}
              </div>
            )}
          </Card>

          <ul className="mt-8 space-y-3 text-sm text-ink-secondary">
            <li className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-brand-ink" aria-hidden="true" />
              <span>
                Plano inicial: <strong>{invite.planName}</strong> · Objetivo:{' '}
                <strong>{invite.goal}</strong>
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-brand-ink" aria-hidden="true" />
              <span>
                Após criar sua senha, você completa um onboarding rápido (disponibilidade,
                experiência e PAR-Q) para o personal prescrever seu 1º treino.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-brand-ink" aria-hidden="true" />
              <span>
                Seus dados de saúde e fotos são protegidos com isolamento RLS e consentimento LGPD.
              </span>
            </li>
          </ul>
        </div>

        <p className="mt-10 border-t border-border pt-5 text-xs text-ink-muted">
          FOC Forma · Plataforma FOC Smart
        </p>
      </section>

      {/* Formulário de aceitação do convite */}
      <section className="flex items-center justify-center px-4 py-10 sm:px-8 lg:col-span-7 lg:px-14">
        <div className="w-full max-w-md space-y-6">
          <div>
            <h2 className="font-display text-2xl font-bold text-ink">
              Olá, {invite.studentName}
            </h2>
            <p className="mt-1 text-sm text-ink-secondary">
              {authAction === 'create'
                ? 'Defina sua senha para confirmar seu e-mail e iniciar o onboarding.'
                : 'Entre com sua senha existente para vincular seu acesso a este personal.'}
            </p>
          </div>

          {emailConfirmationSent ? (
            <div className="rounded-card border border-success-line bg-success-soft p-5 space-y-3 text-sm text-success">
              <div className="flex items-center gap-2 font-semibold">
                <MailCheck className="h-5 w-5 shrink-0" aria-hidden="true" />
                Confirme seu e-mail para liberar o onboarding
              </div>
              <p className="text-xs leading-relaxed">
                Enviamos um link de confirmação para <strong>{invite.studentEmail || ownEmail}</strong>. Abra
                sua caixa de entrada (ou spam), clique no link e volte aqui para acessar sua ficha
                com {invite.trainerName}.
              </p>
              <Button
                type="button"
                variant="primary"
                onClick={() => {
                  setEmailConfirmationSent(false);
                  setAuthAction('login');
                }}
              >
                Já confirmei · Entrar agora
              </Button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div
                role="tablist"
                aria-label="Modo de aceitação do convite"
                className="grid grid-cols-2 rounded-control border border-border bg-surface-subtle p-1"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={authAction === 'create'}
                  onClick={() => {
                    setAuthAction('create');
                    setError(null);
                  }}
                  className={`min-h-11 rounded-control px-3 text-xs font-medium ${
                    authAction === 'create' ? 'bg-surface text-ink shadow-card' : 'text-ink-secondary'
                  }`}
                >
                  Criar minha senha
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={authAction === 'login'}
                  onClick={() => {
                    setAuthAction('login');
                    setError(null);
                  }}
                  className={`min-h-11 rounded-control px-3 text-xs font-medium ${
                    authAction === 'login' ? 'bg-surface text-ink shadow-card' : 'text-ink-secondary'
                  }`}
                >
                  Já tenho conta
                </button>
              </div>

              {invite.studentEmail ? (
                <Field
                  label="E-mail vinculado ao convite"
                  htmlFor="invite-email"
                  helper="O e-mail é travado ao convite do seu personal para garantir segurança."
                >
                  <TextInput
                    id="invite-email"
                    type="email"
                    value={invite.studentEmail}
                    readOnly
                    className="bg-surface-subtle text-ink-secondary"
                  />
                </Field>
              ) : (
                <Field
                  label="Seu e-mail"
                  htmlFor="invite-email"
                  helper="Você usa este e-mail para entrar no app. Ele fica na sua ficha com o personal."
                >
                  <TextInput
                    id="invite-email"
                    type="email"
                    autoComplete="email"
                    required
                    value={ownEmail}
                    onChange={(e) => setOwnEmail(e.target.value)}
                  />
                </Field>
              )}

              <Field
                label={authAction === 'create' ? 'Crie sua senha' : 'Sua senha'}
                htmlFor="invite-password"
              >
                <PasswordInput
                  id="invite-password"
                  required
                  minLength={authAction === 'create' ? 8 : undefined}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={authAction === 'create' ? 'Mínimo de 8 caracteres' : 'Sua senha'}
                  autoComplete={authAction === 'create' ? 'new-password' : 'current-password'}
                />
              </Field>

              {authAction === 'create' && (
                <Field label="Confirme sua senha" htmlFor="invite-password-confirm">
                  <PasswordInput
                    id="invite-password-confirm"
                    required
                    minLength={8}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Repita a senha"
                    autoComplete="new-password"
                  />
                </Field>
              )}

              {authAction === 'create' && (
                <CpfConsentFields
                  idPrefix="invite"
                  cpf={cpf}
                  onCpfChange={setCpf}
                  consent={cpfConsent}
                  onConsentChange={setCpfConsent}
                  onCaptchaToken={setCaptchaToken}
                />
              )}

              {error && (
                <div
                  role="alert"
                  className="rounded-control border border-danger-line bg-danger-soft px-3.5 py-2.5 text-sm text-danger"
                >
                  {error}
                </div>
              )}

              <Button type="submit" variant="primary" size="lg" loading={submitting} className="w-full">
                <Lock className="h-4 w-4" aria-hidden="true" />
                <span>
                  {submitting
                    ? 'Processando...'
                    : authAction === 'create'
                      ? 'Aceitar convite e criar acesso'
                      : 'Entrar e vincular ao personal'}
                </span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </form>
          )}
        </div>
      </section>
    </div>
  );
}
