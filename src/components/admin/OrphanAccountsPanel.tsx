import { useEffect, useState } from 'react';
import { UserX } from 'lucide-react';
import { dataService } from '../../services/dataService';
import type { UserProfile } from '../../types/domain';
import { Button, StatusBadge, formatDatePtBr } from '../ui';
import { useToast } from '../ToastProvider';
import { ConfirmDialog } from './ConfirmDialog';

type Orphan = Awaited<ReturnType<typeof dataService.adminListAuthOrphans>>[number];

/**
 * Contas que existem no login (Supabase Auth) mas não têm perfil no app — por exemplo, um
 * cadastro antigo travado. Não aparecem na lista de usuários; aqui o dono pode excluí-las
 * de verdade (apaga do Auth), liberando o e-mail para um novo cadastro.
 */
export function OrphanAccountsPanel({ actor }: { actor: UserProfile }) {
  const toast = useToast();
  const [orphans, setOrphans] = useState<Orphan[]>([]);
  const [target, setTarget] = useState<Orphan | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    try {
      setOrphans(await dataService.adminListAuthOrphans(actor));
    } catch {
      setOrphans([]);
    }
  };

  useEffect(() => {
    void load();
  }, [actor.id]);

  if (orphans.length === 0) return null;

  const handleDelete = async () => {
    if (!target) return;
    setBusy(true);
    setError(null);
    try {
      await dataService.adminDeleteUser(actor, target.userId);
      toast.success('Conta excluída', `${target.email} pode se cadastrar de novo.`);
      setTarget(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível excluir a conta.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="space-y-3 rounded-xl border border-[#f2d6a6] bg-white p-5">
      <div>
        <h2 className="flex items-center gap-2 font-display text-lg font-semibold text-[#16181C]">
          <UserX className="h-4 w-4 text-[#9A5B00]" aria-hidden="true" />
          Contas sem perfil ({orphans.length})
        </h2>
        <p className="mt-1 text-xs text-[#4a5058]">
          Existem no login, mas o cadastro não foi concluído no app. Excluir apaga a conta de
          verdade e libera o e-mail para um novo cadastro.
        </p>
      </div>
      <ul className="divide-y divide-[#eef1f0]">
        {orphans.map((o) => (
          <li key={o.userId} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-[#16181C]">{o.email}</p>
              <p className="text-xs text-[#4a5058]">
                Criada em {formatDatePtBr(o.createdAt)}
                {o.signupRole ? ` · cadastro de ${o.signupRole}` : ''}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <StatusBadge tone={o.confirmed ? 'brand' : 'warning'}>
                {o.confirmed ? 'E-mail confirmado' : 'Não confirmado'}
              </StatusBadge>
              <Button type="button" variant="danger" onClick={() => setTarget(o)}>
                Excluir
              </Button>
            </div>
          </li>
        ))}
      </ul>
      {target && (
        <ConfirmDialog
          title="Excluir conta sem perfil"
          description={
            <p>
              A conta <strong>{target.email}</strong> será apagada do login definitivamente. Digite
              o e-mail para confirmar.
            </p>
          }
          confirmLabel="Excluir definitivamente"
          tone="danger"
          requireText={target.email}
          busy={busy}
          error={error}
          onConfirm={handleDelete}
          onCancel={() => {
            setTarget(null);
            setError(null);
          }}
        />
      )}
    </section>
  );
}
