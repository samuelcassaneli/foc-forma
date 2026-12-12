import { PresenceBoundary } from '../Motion';
import { useEffect, useState, type FormEvent } from 'react';
import { Gift } from 'lucide-react';
import { dataService } from '../../services/dataService';
import type { CourtesyGrant, UserProfile } from '../../types/domain';
import { Button, Card, Field, StatusBadge, TextInput, formatDatePtBr } from '../ui';
import { useToast } from '../ToastProvider';
import { ConfirmDialog } from './ConfirmDialog';

/**
 * Cortesia pré-concedida: o dono cadastra o e-mail de quem vai usar de graça. Quando esse e-mail
 * se cadastra e confirma, a assinatura nasce como cortesia e o Mercado Pago nunca aparece.
 * Para quem já tem conta, use "Cortesia" na assinatura do usuário (cancela o Mercado Pago).
 */
export function CourtesyGrantsPanel({ actor }: { actor: UserProfile }) {
  const toast = useToast();
  const [grants, setGrants] = useState<CourtesyGrant[]>([]);
  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [revoking, setRevoking] = useState<CourtesyGrant | null>(null);
  const [revokeBusy, setRevokeBusy] = useState(false);
  const [revokeError, setRevokeError] = useState<string | null>(null);

  const [applyingId, setApplyingId] = useState<string | null>(null);
  const handleApplyNow = async (g: CourtesyGrant) => {
    if (!g.existingUserId) return;
    setApplyingId(g.id);
    try {
      await dataService.adminApplyPendingCourtesyGrant(actor, g.id, g.existingUserId);
      toast.success('Cortesia aplicada', `${g.email} agora usa sem cobrança.`);
      await load();
    } catch (err) {
      toast.error(
        'Não foi possível aplicar',
        err instanceof Error ? err.message : 'Tente de novo.'
      );
    } finally {
      setApplyingId(null);
    }
  };

  const load = async () => {
    try {
      setGrants(await dataService.adminListCourtesyGrants(actor));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível carregar as cortesias.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [actor.id]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      await dataService.adminCreateCourtesyGrant(actor, email, note);
      toast.success(
        'Cortesia pré-concedida',
        `${email.trim().toLowerCase()} entrará sem pagamento.`
      );
      setEmail('');
      setNote('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível conceder a cortesia.');
    } finally {
      setSaving(false);
    }
  };

  const handleRevoke = async () => {
    if (!revoking) return;
    setRevokeBusy(true);
    setRevokeError(null);
    try {
      await dataService.adminRevokeCourtesyGrant(actor, revoking.id);
      toast.success('Cortesia revogada', revoking.email);
      setRevoking(null);
      await load();
    } catch (err) {
      setRevokeError(err instanceof Error ? err.message : 'Não foi possível revogar.');
    } finally {
      setRevokeBusy(false);
    }
  };

  return (
    <Card as="section" className="space-y-4 p-5">
      <div>
        <h2 className="flex items-center gap-2 font-display text-lg font-semibold text-ink">
          <Gift className="h-4 w-4 text-brand-ink" aria-hidden="true" />
          Cortesias pré-concedidas
        </h2>
        <p className="mt-1 text-xs text-ink-secondary">
          Quem se cadastrar com este e-mail entra direto como cortesia (R$ 0), sem passar pelo
          Mercado Pago. Para quem já tem conta, use a opção Cortesia na assinatura do usuário.
        </p>
      </div>

      <form onSubmit={handleCreate} className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_1fr_auto]">
        <Field label="E-mail" htmlFor="cg-email">
          <TextInput
            id="cg-email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="pessoa@exemplo.com"
          />
        </Field>
        <Field label="Observação (opcional)" htmlFor="cg-note">
          <TextInput
            id="cg-note"
            maxLength={200}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Ex.: parceiro, família"
          />
        </Field>
        <div className="flex items-end">
          <Button type="submit" variant="primary" loading={saving} className="w-full">
            {saving ? 'Salvando...' : 'Conceder cortesia'}
          </Button>
        </div>
      </form>
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}

      {loading ? (
        <p className="text-sm text-ink-secondary">Carregando...</p>
      ) : grants.length === 0 ? (
        <p className="text-sm text-ink-secondary">Nenhuma cortesia pré-concedida.</p>
      ) : (
        <ul className="divide-y divide-line">
          {grants.map((g) => (
            <li key={g.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-ink">{g.email}</p>
                <p className="text-xs text-ink-secondary">
                  Concedida em {formatDatePtBr(g.createdAt)}
                  {g.note ? ` · ${g.note}` : ''}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {g.revokedAt ? (
                  <StatusBadge tone="neutral">Revogada</StatusBadge>
                ) : g.redeemedAt ? (
                  <StatusBadge tone="success">Usada em {formatDatePtBr(g.redeemedAt)}</StatusBadge>
                ) : (
                  <>
                    {g.existingUserId ? (
                      <Button
                        type="button"
                        variant="primary"
                        disabled={applyingId === g.id}
                        onClick={() => handleApplyNow(g)}
                      >
                        {applyingId === g.id ? 'Aplicando...' : 'Conta já existe: aplicar agora'}
                      </Button>
                    ) : (
                      <StatusBadge tone="brand">Aguardando cadastro</StatusBadge>
                    )}
                    <Button type="button" variant="secondary" onClick={() => setRevoking(g)}>
                      Revogar
                    </Button>
                  </>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      <PresenceBoundary>{revoking && (
        <ConfirmDialog
          title="Revogar cortesia"
          description={
            <p>
              <strong>{revoking.email}</strong> deixará de entrar como cortesia e, ao se cadastrar,
              passará pelo pagamento normal.
            </p>
          }
          confirmLabel="Revogar"
          tone="danger"
          busy={revokeBusy}
          error={revokeError}
          onConfirm={handleRevoke}
          onCancel={() => {
            setRevoking(null);
            setRevokeError(null);
          }}
        />
      )}</PresenceBoundary>
    </Card>
  );
}
