import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, KeyRound } from 'lucide-react';
import { dataService } from '../services/dataService';
import { appPath } from '../lib/appBase';
import { BrandMark, Button, Card, Field, TextInput } from '../components/ui';
import { linkButtonClass } from '../components/public/linkStyles';

type Stage = 'checking' | 'ready' | 'invalid';

/**
 * /app/redefinir-senha — destino do link de recuperação do Supabase Auth (link único, com
 * expiração). O Auth valida o token do endereço e abre uma sessão de recuperação; aqui o
 * usuário (personal, aluno ou admin) define a senha nova. Depois, todas as sessões são
 * encerradas e ele entra de novo com a senha nova.
 */
export function ResetPasswordPage() {
  const navigate = useNavigate();
  const [stage, setStage] = useState<Stage>('checking');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    dataService
      .waitForPasswordRecovery()
      .then((result) => {
        if (active) setStage(result === 'ok' ? 'ready' : 'invalid');
      })
      .catch(() => {
        if (active) setStage('invalid');
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      await dataService.completePasswordRecovery(password, confirm);
      navigate(`${appPath('/entrar')}?senha=redefinida`, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível redefinir a senha.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex min-h-dvh items-center justify-center bg-canvas px-4 py-10">
      <Card className="w-full max-w-md space-y-6 rounded-sheet p-6 sm:p-8">
        <BrandMark />
        <div>
          <h1 className="flex items-center gap-2 font-display text-2xl font-bold text-ink">
            <KeyRound className="h-5 w-5 text-brand-ink" aria-hidden="true" />
            Redefinir senha
          </h1>
        </div>

        {stage === 'checking' && (
          <p role="status" className="text-sm text-ink-secondary">
            Validando o link de redefinição...
          </p>
        )}

        {stage === 'invalid' && (
          <div className="space-y-4">
            <p role="alert" className="text-sm text-danger">
              Este link é inválido, já foi usado ou expirou. Peça um novo link na tela de entrar.
            </p>
            <Link
              to={`${appPath('/entrar')}?esqueci=1`}
              className={linkButtonClass('primary', 'md')}
            >
              Pedir novo link
            </Link>
          </div>
        )}

        {stage === 'ready' && (
          <form onSubmit={handleSubmit} className="space-y-4">
            <p className="text-sm text-ink-secondary">
              Crie uma senha nova. Depois você entra de novo com ela em todos os aparelhos.
            </p>
            <Field label="Nova senha" htmlFor="rp-new" helper="Mínimo de 8 caracteres.">
              <TextInput
                id="rp-new"
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </Field>
            <Field label="Confirme a nova senha" htmlFor="rp-confirm">
              <TextInput
                id="rp-confirm"
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
              />
            </Field>
            {error && (
              <p role="alert" className="text-sm text-danger">
                {error}
              </p>
            )}
            <Button type="submit" variant="primary" size="lg" loading={saving} className="w-full">
              {saving ? 'Salvando...' : 'Salvar nova senha'}
            </Button>
          </form>
        )}

        <Link
          to={appPath('/entrar')}
          className="inline-flex items-center gap-1 text-xs font-semibold text-brand-ink hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Voltar para entrar
        </Link>
      </Card>
    </div>
  );
}
