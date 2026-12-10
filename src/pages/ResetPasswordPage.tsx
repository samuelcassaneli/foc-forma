import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, KeyRound } from 'lucide-react';
import { dataService } from '../services/dataService';
import { appPath } from '../lib/appBase';
import { BrandMark, Button, Field, TextInput } from '../components/ui';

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
    <div className="flex min-h-dvh items-center justify-center bg-[#f7f8f7] px-4 py-10">
      <div className="w-full max-w-md space-y-6 rounded-xl border border-[#dce1de] bg-white p-6">
        <BrandMark />
        <div>
          <h1 className="flex items-center gap-2 font-display text-2xl font-bold text-[#16181C]">
            <KeyRound className="h-5 w-5 text-[#0E7482]" aria-hidden="true" />
            Redefinir senha
          </h1>
        </div>

        {stage === 'checking' && (
          <p role="status" className="text-sm text-[#4a5058]">
            Validando o link de redefinição...
          </p>
        )}

        {stage === 'invalid' && (
          <div className="space-y-4">
            <p role="alert" className="text-sm text-[#B92B27]">
              Este link é inválido, já foi usado ou expirou. Peça um novo link na tela de entrar.
            </p>
            <Link
              to={`${appPath('/entrar')}?esqueci=1`}
              className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-[#16181C] px-4 text-sm font-semibold text-white hover:bg-[#262a31]"
            >
              Pedir novo link
            </Link>
          </div>
        )}

        {stage === 'ready' && (
          <form onSubmit={handleSubmit} className="space-y-4">
            <p className="text-sm text-[#4a5058]">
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
              <p role="alert" className="text-sm text-[#B92B27]">
                {error}
              </p>
            )}
            <Button type="submit" variant="dark" disabled={saving} className="min-h-12 w-full">
              {saving ? 'Salvando...' : 'Salvar nova senha'}
            </Button>
          </form>
        )}

        <Link
          to={appPath('/entrar')}
          className="inline-flex items-center gap-1 text-xs font-semibold text-[#0E7482] hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Voltar para entrar
        </Link>
      </div>
    </div>
  );
}
