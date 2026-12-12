import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, CheckCircle2, CreditCard, Lock, MailCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { dataService } from '../services/dataService';
import { BILLING_CONFIG, formatBrlFromCents } from '../lib/billingConfig';
import { appPath } from '../lib/appBase';
import { BrandMark, Button, Card, Field, TextInput } from '../components/ui';
import { CpfConsentFields } from '../components/CpfConsentFields';
import { CREF_FORMAT_ERROR, isValidCrefFormat } from '../domain/cref';
import { CPF_CONSENT_MESSAGE, CPF_INVALID_MESSAGE, isValidCpf } from '../domain/cpf';
import { isTurnstileEnabled } from '../lib/turnstile';
import { PhoneInput } from '../components/PhoneInput';
import { assertValidPhone } from '../domain/phone';
import { PasswordInput } from '../components/shell/PasswordInput';

export function SubscribePage() {
  const { user, signUpPersonal } = useAuth();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState(user?.fullName || '');
  const [cref, setCref] = useState(user?.cref || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [email, setEmail] = useState(user?.email || '');
  const [password, setPassword] = useState('');
  const [cpf, setCpf] = useState('');
  const [cpfConsent, setCpfConsent] = useState(false);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  const priceLabel = formatBrlFromCents(BILLING_CONFIG.monthlyPriceCents);

  const proceedToCheckout = async () => {
    const res = await dataService.startTrainerCheckout();
    if (res.alreadyActive) {
      navigate(appPath('/personal'), { replace: true });
      return;
    }
    if (res.checkoutUrl) {
      window.location.assign(res.checkoutUrl);
      return;
    }
    setInfoMessage(
      res.message ||
        'Conta criada. Entre no app para concluir a assinatura pelo Mercado Pago e liberar o painel.'
    );
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMessage(null);
    setSubmitting(true);

    try {
      if (user && user.role === 'personal') {
        await proceedToCheckout();
        return;
      }

      // Validação na página (o serviço e o banco validam de novo)
      assertValidPhone(phone, { required: true });
      if (!isValidCrefFormat(cref)) throw new Error(CREF_FORMAT_ERROR);
      if (!isValidCpf(cpf)) throw new Error(CPF_INVALID_MESSAGE);
      if (!cpfConsent) throw new Error(CPF_CONSENT_MESSAGE);
      if (password.length < 8) throw new Error('A senha precisa ter pelo menos 8 caracteres.');
      if (isTurnstileEnabled() && !captchaToken) {
        throw new Error('Conclua a verificação anti-robô antes de continuar.');
      }
      const result = await signUpPersonal({
        fullName,
        email,
        password,
        cref,
        phone,
        cpf,
        cpfConsent,
        captchaToken: captchaToken ?? undefined,
      });
      if (result.emailConfirmationRequired) {
        setInfoMessage(
          'Conta criada. Abra o link enviado ao seu e-mail: ao confirmar, você vai direto ao pagamento seguro do Mercado Pago para começar os 7 dias grátis.'
        );
      } else if (result.user) {
        await proceedToCheckout();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível iniciar sua assinatura.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-dvh bg-canvas lg:grid lg:grid-cols-12">
      <section className="border-b border-line bg-surface-subtle px-6 py-10 text-ink lg:border-b-0 lg:border-r lg:col-span-5 lg:flex lg:flex-col lg:justify-between lg:px-12 lg:py-12">
        <div>
          <div className="flex items-center justify-between gap-4">
            <Link to="/" aria-label="Voltar para a página inicial">
              <BrandMark />
            </Link>
            <Link
              to="/"
              className="inline-flex items-center gap-1 text-xs text-ink-secondary hover:text-ink"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Voltar
            </Link>
          </div>

          <Card className="mt-10 space-y-3 p-5">
            <p className="text-xs font-semibold text-brand-ink">{BILLING_CONFIG.planName}</p>
            <p className="font-display text-3xl font-bold text-ink tabular-nums">
              {priceLabel}
              <span className="text-sm font-normal text-ink-muted">/mês</span>
            </p>
            <p className="text-xs text-ink-secondary">
              {BILLING_CONFIG.trialDays} dias grátis, depois {priceLabel}/mês. Alunos ilimitados,
              treinos com animações, avaliações em PDF, gestão de mensalidades e acesso offline.
            </p>
          </Card>

          <ul className="mt-8 space-y-3 text-sm text-ink-secondary">
            {[
              'Sem taxa por aluno cadastrado',
              'Convite exclusivo com link e QR Code para WhatsApp',
              `${BILLING_CONFIG.trialDays} dias grátis para testar com seus alunos`,
              'Cancele quando quiser, sem fidelidade',
            ].map((item) => (
              <li key={item} className="flex items-start gap-2.5">
                <CheckCircle2
                  className="mt-0.5 h-4 w-4 shrink-0 text-brand-ink"
                  aria-hidden="true"
                />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <p className="mt-10 border-t border-border pt-5 text-xs text-ink-muted">
          Pagamento seguro pelo Mercado Pago. O FOC Forma nunca vê o número do seu cartão.
        </p>
      </section>

      <section className="flex items-center justify-center px-4 py-10 sm:px-8 lg:col-span-7 lg:px-14">
        <div className="w-full max-w-md space-y-6">
          <div>
            <h1 className="font-display text-2xl font-bold text-ink">Assinar o FOC Forma</h1>
            <p className="mt-1 text-sm text-ink-secondary">
              {user && user.role === 'personal'
                ? `Você está logado como ${user.email}. Continue para o pagamento seguro do Mercado Pago.`
                : 'Informe seus dados profissionais para criar sua conta de assinante e seguir para o pagamento seguro do Mercado Pago.'}
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {(!user || user.role !== 'personal') && (
              <>
                <Field label="Nome completo" htmlFor="sub-name">
                  <TextInput
                    id="sub-name"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Seu nome profissional"
                    autoComplete="name"
                  />
                </Field>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Field
                    label="CREF"
                    htmlFor="sub-cref"
                    error={
                      cref.trim() && !isValidCrefFormat(cref)
                        ? 'Formato inválido. Ex.: 012345-G/SP'
                        : undefined
                    }
                  >
                    <TextInput
                      id="sub-cref"
                      required
                      value={cref}
                      onChange={(e) => setCref(e.target.value)}
                      placeholder="000000-G/UF"
                    />
                  </Field>
                  <Field label="WhatsApp" htmlFor="sub-phone">
                    <PhoneInput
                      id="sub-phone"
                      required
                      value={phone}
                      onChange={setPhone}
                      placeholder="(11) 99999-9999"
                      autoComplete="tel"
                    />
                  </Field>
                </div>
                <Field label="E-mail profissional" htmlFor="sub-email">
                  <TextInput
                    id="sub-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="voce@exemplo.com"
                    autoComplete="email"
                  />
                </Field>
                <CpfConsentFields
                  idPrefix="sub"
                  cpf={cpf}
                  onCpfChange={setCpf}
                  consent={cpfConsent}
                  onConsentChange={setCpfConsent}
                  onCaptchaToken={setCaptchaToken}
                />
                <Field
                  label="Crie sua senha de acesso"
                  htmlFor="sub-pass"
                  helper="Mínimo de 8 caracteres. O painel é liberado assim que a assinatura (ou o teste grátis) começar."
                >
                  <PasswordInput
                    id="sub-pass"
                    required
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Digite uma senha segura"
                    autoComplete="new-password"
                  />
                </Field>
              </>
            )}

            {infoMessage && (
              <div
                role="status"
                className="flex items-start gap-2.5 rounded-control border border-success-line bg-success-soft px-3.5 py-3 text-sm text-success"
              >
                <MailCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{infoMessage}</span>
              </div>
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
              <CreditCard className="h-4 w-4" aria-hidden="true" />
              <span>
                {submitting
                  ? 'Abrindo Mercado Pago...'
                  : `Começar ${BILLING_CONFIG.trialDays} dias grátis`}
              </span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>

            <div className="flex items-center justify-between pt-2 text-xs text-ink-secondary">
              <span className="inline-flex items-center gap-1">
                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                Pagamento via Mercado Pago
              </span>
              <button
                type="button"
                onClick={() => navigate(appPath('/entrar'))}
                className="font-semibold text-brand-ink hover:underline"
              >
                Já tenho conta · Entrar
              </button>
            </div>
          </form>
        </div>
      </section>
    </div>
  );
}
