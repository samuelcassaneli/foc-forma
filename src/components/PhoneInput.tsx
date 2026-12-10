import { useState, type InputHTMLAttributes } from 'react';
import { formatPhone, phoneError } from '../domain/phone';
import { TextInput } from './ui';

type PhoneInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type'> & {
  value: string;
  onChange: (value: string) => void;
};

/**
 * Telefone com DDD: aceita só dígitos (letras digitadas ou coladas nem entram) e aplica a
 * máscara (00) 00000-0000 enquanto digita. Ao sair do campo incompleto, mostra o erro.
 */
export function PhoneInput({ value, onChange, onBlur, required, ...rest }: PhoneInputProps) {
  const [touched, setTouched] = useState(false);
  const error = touched ? phoneError(value, { required }) : null;
  const errorId = rest.id ? `${rest.id}-erro` : undefined;
  return (
    <>
      <TextInput
        {...rest}
        type="tel"
        inputMode="numeric"
        autoComplete={rest.autoComplete ?? 'tel-national'}
        maxLength={15}
        required={required}
        value={formatPhone(value)}
        onBeforeInput={(e) => {
          const data = (e.nativeEvent as InputEvent).data;
          if (data && /\D/.test(data) && !/\d/.test(data)) e.preventDefault();
        }}
        onChange={(e) => onChange(formatPhone(e.target.value))}
        onBlur={(e) => {
          setTouched(true);
          onBlur?.(e);
        }}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : rest['aria-describedby']}
      />
      {error ? (
        <p id={errorId} className="text-xs font-medium text-[#B92B27]" role="alert">
          {error}
        </p>
      ) : null}
    </>
  );
}
