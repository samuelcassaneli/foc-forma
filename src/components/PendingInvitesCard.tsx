import { useEffect, useState } from 'react';
import { UserPlus } from 'lucide-react';
import { dataService } from '../services/dataService';
import type { UserProfile } from '../types/domain';
import { Button } from './ui';

/**
 * Convites de personais para o e-mail do aluno. O vínculo só acontece quando ele aceita
 * (nada é vinculado automaticamente só porque o e-mail bate).
 */
export function PendingInvitesCard({
  user,
  onAccepted,
}: {
  user: UserProfile;
  onAccepted: () => void | Promise<void>;
}) {
  const [invites, setInvites] = useState<
    Awaited<ReturnType<typeof dataService.listMyPendingInvites>>
  >([]);
  const [busyToken, setBusyToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    dataService
      .listMyPendingInvites(user)
      .then((list) => {
        if (active) setInvites(list);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [user.id]);

  if (invites.length === 0) return null;

  const accept = async (token: string) => {
    setBusyToken(token);
    setError(null);
    try {
      await dataService.acceptMyInvite(user, token);
      await onAccepted();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível aceitar o convite.');
    } finally {
      setBusyToken(null);
    }
  };

  return (
    <section className="space-y-3 rounded-xl border border-[#b7e6ec] bg-[#f2fafb] p-5 text-left">
      <h2 className="flex items-center gap-2 font-display text-lg font-semibold text-[#16181C]">
        <UserPlus className="h-4 w-4 text-[#0E7482]" aria-hidden="true" />
        Convites para você
      </h2>
      <ul className="space-y-2">
        {invites.map((inv) => (
          <li
            key={inv.inviteToken}
            className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-white p-3"
          >
            <p className="text-sm text-[#16181C]">
              <strong>{inv.trainerName}</strong> convidou você para treinar
              {inv.trainerCity ? ` · ${inv.trainerCity}` : ''}.
            </p>
            <Button
              type="button"
              variant="dark"
              disabled={busyToken !== null}
              onClick={() => accept(inv.inviteToken)}
            >
              {busyToken === inv.inviteToken ? 'Aceitando...' : 'Aceitar convite'}
            </Button>
          </li>
        ))}
      </ul>
      {error && (
        <p role="alert" className="text-sm text-[#B92B27]">
          {error}
        </p>
      )}
    </section>
  );
}
