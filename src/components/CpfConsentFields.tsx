import { cleanCpf, formatCpf, isValidCpf } from '../domain/cpf';
import { Field, TextInput } from './ui';
import { TurnstileWidget } from './TurnstileWidget';

interface CpfConsentFieldsProps {
  idPrefix: string;
  cpf: string;
  onCpfChange: (value: string) => void;
  consent: boolean;
  onConsentChange: (value: boolean) => void;
  /** Omitir quando já há sessão (ex.: onboarding): não renderiza o anti-robô. */
  onCaptchaToken?: (token: string | null) => void;
}

/**
 * CPF obrigatório (1 CPF = 1 conta) + consentimento LGPD explícito + anti-robô (Turnstile).
 * O CPF nunca é exibido a outros usuários: fica em tabela protegida por RLS (próprio usuário e admin).
 */
export function CpfConsentFields({
  idPrefix,
  cpf,
  onCpfChange,
  consent,
  onConsentChange,
  onCaptchaToken,
}: CpfConsentFieldsProps) {
  const digits = cleanCpf(cpf);
  const showInvalid = digits.length === 11 && !isValidCpf(digits);

  return (
    <div className="space-y-4">
      <Field
        label="CPF"
        htmlFor={`${idPrefix}-cpf`}
        error={showInvalid ? 'CPF inválido. Confira os 11 dígitos.' : undefined}
        helper="Usado só para confirmar sua identidade e evitar contas duplicadas. Ninguém além de você vê seu CPF."
      >
        <TextInput
          id={`${idPrefix}-cpf`}
          inputMode="numeric"
          autoComplete="off"
          required
          value={formatCpf(cpf)}
          onChange={(e) => onCpfChange(cleanCpf(e.target.value))}
          placeholder="000.000.000-00"
          aria-invalid={showInvalid || undefined}
        />
      </Field>

      <label
        htmlFor={`${idPrefix}-cpf-consent`}
        className="flex cursor-pointer items-start gap-3 rounded-lg border border-[#dce1de] bg-white p-3.5 text-xs leading-relaxed text-[#4a5058]"
      >
        <input
          id={`${idPrefix}-cpf-consent`}
          type="checkbox"
          required
          checked={consent}
          onChange={(e) => onConsentChange(e.target.checked)}
          className="mt-0.5 h-4 w-4 shrink-0 accent-[#0E7482]"
        />
        <span>
          Autorizo o FOC Forma a tratar meu CPF exclusivamente para verificação de identidade e
          prevenção de contas duplicadas, conforme a LGPD. Ele não é compartilhado com personais,
          outros alunos ou terceiros.
        </span>
      </label>

      {onCaptchaToken && <TurnstileWidget onToken={onCaptchaToken} />}
    </div>
  );
}
