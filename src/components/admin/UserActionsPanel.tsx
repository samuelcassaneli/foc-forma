import { useState, type ReactNode } from 'react';
import { dataService } from '../../services/dataService';
import type { AdminSupportUserRow } from '../../domain/adminStats';
import type {
  TrainerSubscription,
  TrainerSubscriptionStatus,
  UserProfile,
  UserRole,
} from '../../types/domain';
import { Button } from '../ui';
import { useToast } from '../ToastProvider';
import { ConfirmDialog } from './ConfirmDialog';

type SubStatus = Exclude<TrainerSubscriptionStatus, 'sem_assinatura'>;

const SUB_OPTIONS: Array<{ id: SubStatus; label: string }> = [
  { id: 'pendente', label: 'Aguardando pagamento' },
  { id: 'trial', label: 'Teste grátis' },
  { id: 'ativo', label: 'Ativa (pagando)' },
  { id: 'em_carencia', label: 'Em carência' },
  { id: 'inadimplente', label: 'Inadimplente' },
  { id: 'cancelado', label: 'Cancelada' },
  { id: 'cortesia', label: 'Cortesia' },
];
const NEEDS_DATE: SubStatus[] = ['ativo', 'trial', 'em_carencia'];
const ROLE_LABEL: Record<UserRole, string> = {
  personal: 'Personal',
  aluno: 'Aluno',
  admin: 'Admin',
};

type Pending =
  | { kind: 'role'; role: UserRole }
  | { kind: 'studentStatus'; status: 'ativo' | 'pausado' }
  | { kind: 'subscription'; status: SubStatus; periodEnd: string | null }
  | { kind: 'deleteSub' }
  | { kind: 'deleteUser' };

interface Props {
  actor: UserProfile;
  row: AdminSupportUserRow;
  subscription?: TrainerSubscription;
  /** Chamado após sucesso; removed=true quando o usuário/registro foi excluído. */
  onChanged: (opts?: { removed?: boolean }) => Promise<void> | void;
}

const fieldCls =
  'min-h-11 w-full rounded-lg border border-[#c3cbc6] bg-white px-3 py-2 text-sm text-[#16181C] focus:border-[#0E7482] focus:outline-none';

function toDateInput(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="space-y-2 rounded-lg border border-[#dce1de] bg-white p-3">
      <p className="text-xs font-semibold text-[#16181C]">{title}</p>
      {children}
    </div>
  );
}

export function UserActionsPanel({ actor, row, subscription, onChanged }: Props) {
  const toast = useToast();
  const isSelf = row.profileId === actor.id;
  const isOtherAdmin = row.role === 'admin' && !isSelf;
  const canDelete = !isSelf && !isOtherAdmin && Boolean(row.profileId || row.studentId);

  const [role, setRole] = useState<UserRole>(row.role);
  const [studentStatus, setStudentStatus] = useState<'ativo' | 'pausado'>(
    row.statusLabel === 'Pausado' ? 'pausado' : 'ativo'
  );
  const [subStatus, setSubStatus] = useState<SubStatus>(
    (subscription?.status && subscription.status !== 'sem_assinatura'
      ? subscription.status
      : 'trial') as SubStatus
  );
  const [subDate, setSubDate] = useState(
    toDateInput(subscription?.currentPeriodEnd || subscription?.trialEndsAt)
  );
  const [pending, setPending] = useState<Pending | null>(null);
  const [busy, setBusy] = useState(false);
  const [dialogError, setDialogError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const isStudentRow = row.role === 'aluno';
  const isPersonalRow = row.role === 'personal' && Boolean(row.profileId);

  const open = (p: Pending) => {
    setDialogError(null);
    setPending(p);
  };

  const requestSubscription = () => {
    setFormError(null);
    let periodEnd: string | null = null;
    // Sem data, o banco aplicava 7 dias em silêncio: agora a data é obrigatória
    if (NEEDS_DATE.includes(subStatus) && !subDate) {
      setFormError('Informe a data de término para este status.');
      return;
    }
    if (NEEDS_DATE.includes(subStatus) && subDate) {
      periodEnd = new Date(`${subDate}T23:59:59`).toISOString();
    }
    if (subStatus === 'ativo') {
      if (!periodEnd || new Date(periodEnd).getTime() <= Date.now()) {
        setFormError('Assinatura ativa exige um fim de período no futuro.');
        return;
      }
    }
    open({ kind: 'subscription', status: subStatus, periodEnd });
  };

  const execute = async () => {
    if (!pending) return;
    setBusy(true);
    setDialogError(null);
    try {
      let removed = false;
      let message = 'Alteração aplicada.';
      switch (pending.kind) {
        case 'role':
          await dataService.adminUpdateUser(actor, row.profileId!, { role: pending.role });
          message = `Papel alterado para ${ROLE_LABEL[pending.role]}.`;
          break;
        case 'studentStatus':
          if (row.profileId) {
            await dataService.adminUpdateUser(actor, row.profileId, {
              studentStatus: pending.status,
            });
          } else {
            await dataService.adminUpdateStudentRecord(actor, row.studentId!, pending.status);
          }
          message = `Aluno marcado como ${pending.status}.`;
          break;
        case 'subscription':
          await dataService.adminUpdateSubscription(
            actor,
            row.profileId!,
            pending.status,
            pending.periodEnd
          );
          message =
            pending.status === 'cortesia'
              ? 'Cortesia concedida. Cobrança do Mercado Pago cancelada, se existia.'
              : 'Assinatura atualizada.';
          break;
        case 'deleteSub':
          await dataService.adminDeleteSubscription(actor, row.profileId!);
          message = 'Assinatura excluída.';
          break;
        case 'deleteUser':
          if (row.profileId) await dataService.adminDeleteUser(actor, row.profileId, row.role);
          else await dataService.adminDeleteStudentRecord(actor, row.studentId!);
          removed = true;
          message = 'Usuário excluído definitivamente.';
          break;
      }
      toast.success('Ação concluída', message);
      setPending(null);
      await onChanged({ removed });
    } catch (err) {
      setDialogError(err instanceof Error ? err.message : 'Não foi possível concluir a ação.');
    } finally {
      setBusy(false);
    }
  };

  const dialog = (() => {
    if (!pending) return null;
    const who = <strong>{row.fullName}</strong>;
    switch (pending.kind) {
      case 'role':
        return {
          title: 'Alterar papel do usuário',
          description: (
            <p>
              {who} passará de <strong>{ROLE_LABEL[row.role]}</strong> para{' '}
              <strong>{ROLE_LABEL[pending.role]}</strong>. O acesso e as telas do usuário mudam
              imediatamente
              {pending.role === 'admin' ? ', e ele passará a ver todos os dados da plataforma' : ''}
              .
            </p>
          ),
          confirmLabel: 'Alterar papel',
          tone: pending.role === 'admin' ? ('danger' as const) : ('dark' as const),
          requireText: pending.role === 'admin' ? row.email : undefined,
        };
      case 'studentStatus':
        return {
          title: pending.status === 'pausado' ? 'Pausar aluno' : 'Reativar aluno',
          description: (
            <p>
              {who} ficará <strong>{pending.status}</strong>.{' '}
              {pending.status === 'pausado'
                ? 'O aluno deixa de ser contado como ativo para o personal.'
                : 'O aluno volta a ser contado como ativo.'}
            </p>
          ),
          confirmLabel: pending.status === 'pausado' ? 'Pausar' : 'Reativar',
          tone: 'dark' as const,
        };
      case 'subscription': {
        const label = SUB_OPTIONS.find((o) => o.id === pending.status)?.label;
        return {
          title: 'Editar assinatura do personal',
          description:
            pending.status === 'cortesia' ? (
              <p>
                {who} passará a usar o FOC Forma de graça (plano cortesia, R$ 0). Se houver
                assinatura no Mercado Pago, ela será <strong>cancelada no Mercado Pago</strong>{' '}
                antes, para não haver cobrança. Se o cancelamento falhar, nada é alterado.
              </p>
            ) : (
              <p>
                A assinatura de {who} será definida como <strong>{label}</strong>
                {pending.periodEnd
                  ? ` com fim do período em ${new Date(pending.periodEnd).toLocaleDateString('pt-BR')}`
                  : ''}
                . Isso altera o acesso ao app e a receita B2B exibida.
              </p>
            ),
          confirmLabel: 'Salvar assinatura',
          tone: 'dark' as const,
        };
      }
      case 'deleteSub':
        return {
          title: 'Excluir assinatura',
          description: (
            <p>
              A assinatura de {who} será removida. O personal ficará sem assinatura e poderá ser
              bloqueado pelo paywall.
            </p>
          ),
          confirmLabel: 'Excluir assinatura',
          tone: 'danger' as const,
        };
      case 'deleteUser':
        return {
          title: row.profileId ? 'Excluir usuário' : 'Excluir convite de aluno',
          description: (
            <>
              <p>
                {who} será excluído <strong>definitivamente</strong>, junto dos dados associados.
                Esta ação não pode ser desfeita.
              </p>
              {row.role === 'personal' && (
                <p className="font-semibold text-[#B92B27]">
                  Isto apaga definitivamente{' '}
                  {row.studentsCount
                    ? `os ${row.studentsCount} aluno(s) deste personal`
                    : 'todos os alunos deste personal'}{' '}
                  e o histórico deles (fichas, check-ins, avaliações e pagamentos). A assinatura no
                  Mercado Pago é cancelada antes.
                </p>
              )}
            </>
          ),
          confirmLabel: 'Excluir definitivamente',
          tone: 'danger' as const,
          requireText: row.email,
        };
    }
  })();

  return (
    <section aria-label="Ações administrativas" className="space-y-3">
      <h3 className="text-sm font-semibold text-[#16181C]">Ações administrativas</h3>
      {isSelf && (
        <p className="text-xs text-[#4a5058]">
          Esta é a sua conta: edição de papel e exclusão ficam desabilitadas por segurança.
        </p>
      )}
      {isOtherAdmin && (
        <p className="text-xs text-[#4a5058]">
          Outro administrador: papel e exclusão só podem ser alterados direto no banco, por
          segurança.
        </p>
      )}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {row.profileId && (
          <Block title="Papel do usuário">
            <select
              aria-label="Papel do usuário"
              className={fieldCls}
              value={role}
              disabled={isSelf || isOtherAdmin}
              onChange={(e) => setRole(e.target.value as UserRole)}
            >
              <option value="personal">Personal</option>
              <option value="aluno">Aluno</option>
              <option value="admin">Admin</option>
            </select>
            <Button
              type="button"
              variant="secondary"
              disabled={isSelf || isOtherAdmin || role === row.role}
              onClick={() => open({ kind: 'role', role })}
            >
              Alterar papel
            </Button>
          </Block>
        )}

        {isStudentRow && (
          <Block title="Status do aluno">
            <select
              aria-label="Status do aluno"
              className={fieldCls}
              value={studentStatus}
              onChange={(e) => setStudentStatus(e.target.value as 'ativo' | 'pausado')}
            >
              <option value="ativo">Ativo</option>
              <option value="pausado">Pausado</option>
            </select>
            <Button
              type="button"
              variant="secondary"
              disabled={
                studentStatus === (row.statusLabel === 'Pausado' ? 'pausado' : 'ativo') ||
                (!row.profileId && !row.studentId)
              }
              onClick={() => open({ kind: 'studentStatus', status: studentStatus })}
            >
              Aplicar status
            </Button>
          </Block>
        )}

        {isPersonalRow && (
          <Block title="Assinatura do personal">
            <select
              aria-label="Status da assinatura"
              className={fieldCls}
              value={subStatus}
              onChange={(e) => setSubStatus(e.target.value as SubStatus)}
            >
              {SUB_OPTIONS.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label}
                </option>
              ))}
            </select>
            {NEEDS_DATE.includes(subStatus) && (
              <label className="block space-y-1 text-xs text-[#4a5058]">
                Fim do período
                <input
                  type="date"
                  className={fieldCls}
                  value={subDate}
                  onChange={(e) => setSubDate(e.target.value)}
                />
              </label>
            )}
            {formError && (
              <p role="alert" className="text-xs text-[#B92B27]">
                {formError}
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="secondary" onClick={requestSubscription}>
                Salvar assinatura
              </Button>
              <Button
                type="button"
                variant="secondary"
                disabled={!subscription}
                onClick={() => open({ kind: 'deleteSub' })}
                className="text-[#B92B27]"
              >
                Excluir assinatura
              </Button>
            </div>
          </Block>
        )}

        {canDelete && (
          <Block title="Zona de risco">
            <p className="text-xs text-[#4a5058]">
              {row.profileId
                ? 'Remove a conta e os dados do usuário.'
                : 'Remove o convite pendente deste aluno.'}
            </p>
            <Button type="button" variant="danger" onClick={() => open({ kind: 'deleteUser' })}>
              {row.profileId ? 'Excluir usuário' : 'Excluir convite'}
            </Button>
          </Block>
        )}
      </div>

      {pending && dialog && (
        <ConfirmDialog
          title={dialog.title}
          description={dialog.description}
          confirmLabel={dialog.confirmLabel}
          tone={dialog.tone}
          requireText={'requireText' in dialog ? dialog.requireText : undefined}
          busy={busy}
          error={dialogError}
          onConfirm={() => void execute()}
          onCancel={() => setPending(null)}
        />
      )}
    </section>
  );
}
