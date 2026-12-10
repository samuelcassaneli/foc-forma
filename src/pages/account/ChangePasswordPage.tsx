import { useState, type FormEvent } from 'react';
import { KeyRound } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../components/ToastProvider';
import { dataService } from '../../services/dataService';
import { Button, Field, TextInput } from '../../components/ui';

/** Alterar senha logado (personal, aluno e admin): pede a senha atual e a nova com confirmação. */
export function ChangePasswordPage() {
  const { user } = useAuth();
  const toast = useToast();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!user) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      await dataService.changeMyPassword(user, current, next, confirm);
      setCurrent('');
      setNext('');
      setConfirm('');
      toast.success('Senha alterada', 'Use a nova senha no próximo acesso.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível alterar a senha.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-lg space-y-6">
      <div>
        <h1 className="flex items-center gap-2 font-display text-2xl font-bold text-[#16181C] sm:text-3xl">
          <KeyRound className="h-6 w-6 text-[#0E7482]" aria-hidden="true" />
          Alterar senha
        </h1>
        <p className="mt-1 text-sm text-[#4a5058]">
          Conta {user.email}. Esqueceu a senha atual? Saia e use "Esqueci minha senha" na tela de
          entrar.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="space-y-4 rounded-xl border border-[#dce1de] bg-white p-5"
      >
        <Field label="Senha atual" htmlFor="cp-current">
          <TextInput
            id="cp-current"
            type="password"
            required
            autoComplete="current-password"
            value={current}
            onChange={(e) => setCurrent(e.target.value)}
          />
        </Field>
        <Field label="Nova senha" htmlFor="cp-new" helper="Mínimo de 8 caracteres.">
          <TextInput
            id="cp-new"
            type="password"
            required
            minLength={8}
            autoComplete="new-password"
            value={next}
            onChange={(e) => setNext(e.target.value)}
          />
        </Field>
        <Field label="Confirme a nova senha" htmlFor="cp-confirm">
          <TextInput
            id="cp-confirm"
            type="password"
            required
            minLength={8}
            autoComplete="new-password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
          />
        </Field>
        {error && (
          <p role="alert" className="text-sm text-[#B92B27]">
            {error}
          </p>
        )}
        <Button type="submit" variant="dark" disabled={saving} className="min-h-12">
          {saving ? 'Salvando...' : 'Salvar nova senha'}
        </Button>
      </form>
    </div>
  );
}
