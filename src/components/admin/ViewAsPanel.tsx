import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Eye } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { dataService } from '../../services/dataService';
import type { AdminSupportUserRow } from '../../domain/adminStats';
import { Button, Card, Field, SelectInput } from '../ui';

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
    <Card as="section" className="space-y-4 p-5">
      <div>
        <h2 className="flex items-center gap-2 text-base font-bold text-ink">
          <Eye className="h-4 w-4 text-brand-ink" aria-hidden="true" />
          Ver como
        </h2>
        <p className="mt-1 text-xs text-ink-secondary">
          Teste as telas como um personal ou aluno, sem sair da sua conta. Modo somente leitura:
          nada é criado, editado ou excluído.
        </p>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[180px_1fr_auto]">
        <Field label="Papel" htmlFor="va-role">
          <SelectInput
            id="va-role"
            value={role}
            onChange={(e) => {
              setRole(e.target.value as 'personal' | 'aluno');
              setTargetId('');
            }}
          >
            <option value="personal">Personal</option>
            <option value="aluno">Aluno</option>
          </SelectInput>
        </Field>
        <Field label={role === 'aluno' ? 'Aluno' : 'Personal'} htmlFor="va-target">
          <SelectInput
            id="va-target"
            value={targetId}
            onChange={(e) => setTargetId(e.target.value)}
          >
            <option value="">Selecione...</option>
            {options.map((r) => (
              <option key={r.id} value={r.profileId}>
                {r.fullName} · {r.email}
              </option>
            ))}
          </SelectInput>
        </Field>
        <div className="flex items-end">
          <Button
            type="button"
            variant="primary"
            loading={loading}
            onClick={handleStart}
            className="w-full"
          >
            {loading ? 'Abrindo...' : 'Ver como'}
          </Button>
        </div>
      </div>
      {options.length === 0 && (
        <p className="text-xs text-ink-secondary">
          Nenhum {role === 'aluno' ? 'aluno' : 'personal'} com conta para visualizar.
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
    </Card>
  );
}
