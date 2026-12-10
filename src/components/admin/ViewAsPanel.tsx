import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Eye } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { dataService } from '../../services/dataService';
import type { AdminSupportUserRow } from '../../domain/adminStats';
import { Button, Field } from '../ui';

const SELECT_CLASS =
  'min-h-11 w-full rounded-lg border border-[#c3cbc6] bg-white px-3 text-sm text-[#16181C] focus:border-[#0E7482] focus:outline-none';

/**
 * "Ver como" (somente admin): abre a experiência de um personal ou aluno específico, em modo
 * somente leitura, com a sessão do próprio admin (sem credencial nem sessão do outro usuário).
 */
export function ViewAsPanel({ rows }: { rows: AdminSupportUserRow[] }) {
  const { realUser, startViewAs } = useAuth();
  const navigate = useNavigate();
  const [role, setRole] = useState<'personal' | 'aluno'>('personal');
  const [targetId, setTargetId] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Só quem tem conta (profile) pode ser visualizado
  const options = useMemo(
    () =>
      rows
        .filter((r) => r.role === role && r.profileId)
        .sort((a, b) => a.fullName.localeCompare(b.fullName, 'pt-BR')),
    [rows, role]
  );

  if (realUser?.role !== 'admin') return null;

  const handleStart = async () => {
    if (!targetId) {
      setError(`Escolha ${role === 'aluno' ? 'o aluno' : 'o personal'} para ver.`);
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const target = await dataService.getViewAsUser(realUser, targetId);
      startViewAs(target);
      navigate(target.role === 'aluno' ? '/app/aluno' : '/app/personal');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível abrir o modo Ver como.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="space-y-4 rounded-xl border border-[#dce1de] bg-white p-5">
      <div>
        <h2 className="flex items-center gap-2 font-display text-lg font-semibold text-[#16181C]">
          <Eye className="h-4 w-4 text-[#0E7482]" aria-hidden="true" />
          Ver como
        </h2>
        <p className="mt-1 text-xs text-[#4a5058]">
          Teste as telas como um personal ou aluno, sem sair da sua conta. Modo somente leitura:
          nada é criado, editado ou excluído.
        </p>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[180px_1fr_auto]">
        <Field label="Papel" htmlFor="va-role">
          <select
            id="va-role"
            className={SELECT_CLASS}
            value={role}
            onChange={(e) => {
              setRole(e.target.value as 'personal' | 'aluno');
              setTargetId('');
            }}
          >
            <option value="personal">Personal</option>
            <option value="aluno">Aluno</option>
          </select>
        </Field>
        <Field label={role === 'aluno' ? 'Aluno' : 'Personal'} htmlFor="va-target">
          <select
            id="va-target"
            className={SELECT_CLASS}
            value={targetId}
            onChange={(e) => setTargetId(e.target.value)}
          >
            <option value="">Selecione...</option>
            {options.map((r) => (
              <option key={r.id} value={r.profileId}>
                {r.fullName} · {r.email}
              </option>
            ))}
          </select>
        </Field>
        <div className="flex items-end">
          <Button
            type="button"
            variant="dark"
            disabled={loading}
            onClick={handleStart}
            className="min-h-11 w-full"
          >
            {loading ? 'Abrindo...' : 'Ver como'}
          </Button>
        </div>
      </div>
      {options.length === 0 && (
        <p className="text-xs text-[#4a5058]">
          Nenhum {role === 'aluno' ? 'aluno' : 'personal'} com conta para visualizar.
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-[#B92B27]">
          {error}
        </p>
      )}
    </section>
  );
}
