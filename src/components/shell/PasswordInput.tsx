import { useState, type InputHTMLAttributes } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { IconButton, TextInput } from '../ui';

/** Campo de senha com botão mostrar/ocultar (mantém id, label e demais props do input). */
export function PasswordInput(props: Omit<InputHTMLAttributes<HTMLInputElement>, 'type'>) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <TextInput {...props} type={visible ? 'text' : 'password'} className="pr-12" />
      <IconButton
        label={visible ? 'Ocultar senha' : 'Mostrar senha'}
        icon={visible ? EyeOff : Eye}
        aria-pressed={visible}
        onClick={() => setVisible((v) => !v)}
        className="absolute right-0 top-0"
      />
    </div>
  );
}
