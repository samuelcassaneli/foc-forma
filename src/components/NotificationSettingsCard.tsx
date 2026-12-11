import { useCallback, useEffect, useState } from 'react';
import { Bell, BellOff } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from './ToastProvider';
import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  dataService,
  type NotificationPreferences,
} from '../services/dataService';
import {
  getCurrentSubscription,
  getPermission,
  isIosDevice,
  isPushConfigured,
  isPushSupported,
  isStandalonePwa,
  subscribePush,
  unsubscribePush,
} from '../lib/push';
import { Button, StatusBadge } from './ui';

type CategoryKey = Exclude<keyof NotificationPreferences, 'pushEnabled'>;

const CATEGORIES: Record<
  'personal' | 'aluno' | 'admin',
  { key: CategoryKey; label: string; help: string }[]
> = {
  personal: [
    {
      key: 'treinoFinalizado',
      label: 'Aluno concluiu o treino',
      help: 'Aviso quando um aluno finaliza o treino do dia.',
    },
    {
      key: 'pagamento',
      label: 'Pagamentos',
      help: 'Assinatura pendente, cartão vencendo e renovação.',
    },
    {
      key: 'convite',
      label: 'Solicitações de alunos',
      help: 'Pedidos pendentes para treinar com você.',
    },
  ],
  aluno: [
    {
      key: 'lembreteTreino',
      label: 'Lembrete do treino do dia',
      help: 'Aviso quando ainda não treinou hoje.',
    },
    { key: 'pagamento', label: 'Mensalidade', help: 'Mensalidade vencendo ou em atraso.' },
  ],
  // Dono/admin: só liga/desliga neste dispositivo (avisos operacionais e testes de push)
  admin: [],
};

export function NotificationSettingsCard() {
  const { user } = useAuth();
  const toast = useToast();
  const [prefs, setPrefs] = useState<NotificationPreferences>(DEFAULT_NOTIFICATION_PREFERENCES);
  const [active, setActive] = useState(false);
  const [busy, setBusy] = useState(false);

  const supported = isPushSupported();
  const configured = isPushConfigured();
  const permission = getPermission();
  const needsInstall = isIosDevice() && !isStandalonePwa();

  const refresh = useCallback(async () => {
    if (!supported) return;
    setActive(Boolean(await getCurrentSubscription()) && getPermission() === 'granted');
    try {
      setPrefs(await dataService.getNotificationPreferences());
    } catch {
      // mantém padrão
    }
  }, [supported]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  if (!user || (user.role !== 'personal' && user.role !== 'aluno' && user.role !== 'admin')) {
    return null;
  }
  const categories = CATEGORIES[user.role];

  if (!supported || !configured) {
    return (
      <section className="rounded-xl border border-[#dce1de] bg-white p-5">
        <h2 className="flex items-center gap-2 font-display text-lg font-bold text-[#16181C]">
          <BellOff className="h-5 w-5 text-[#646c75]" aria-hidden="true" />
          Notificações indisponíveis
        </h2>
        <p className="mt-1 text-sm text-[#4a5058]">
          {configured
            ? 'Este navegador não suporta notificações push. No iPhone, instale o app na Tela de Início (iOS 16.4 ou superior).'
            : 'As notificações ainda não foram habilitadas neste ambiente.'}
        </p>
      </section>
    );
  }

  const handleActivate = async () => {
    setBusy(true);
    try {
      const result = await subscribePush();
      if (result.ok) {
        await dataService.updateNotificationPreferences({ ...prefs, pushEnabled: true });
        setPrefs((p) => ({ ...p, pushEnabled: true }));
        setActive(true);
        toast.success('Notificações ativadas', 'Você receberá avisos neste dispositivo.');
      } else if (result.reason === 'denied') {
        toast.error('Permissão negada', 'Libere as notificações nas configurações do navegador.');
      } else {
        toast.error('Não foi possível ativar', 'Tente novamente em instantes.');
      }
    } catch (err) {
      toast.error(
        'Não foi possível ativar',
        err instanceof Error ? err.message : 'Erro inesperado.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleDeactivate = async () => {
    setBusy(true);
    try {
      await unsubscribePush();
      setActive(false);
      toast.success('Notificações desativadas', 'Este dispositivo não receberá mais avisos.');
    } catch (err) {
      toast.error(
        'Não foi possível desativar',
        err instanceof Error ? err.message : 'Erro inesperado.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleToggle = async (key: CategoryKey) => {
    const next = { ...prefs, [key]: !prefs[key] };
    setPrefs(next);
    try {
      await dataService.updateNotificationPreferences(next);
    } catch {
      setPrefs(prefs);
      toast.error('Não foi possível salvar', 'Verifique sua conexão.');
    }
  };

  return (
    <section className="space-y-4 rounded-xl border border-[#dce1de] bg-white p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 font-display text-lg font-bold text-[#16181C]">
            <Bell className="h-5 w-5 text-[#0E7482]" aria-hidden="true" />
            Notificações
          </h2>
          <p className="mt-1 text-sm text-[#4a5058]">Receba avisos mesmo com o app fechado.</p>
        </div>
        <StatusBadge tone={active ? 'success' : 'neutral'}>
          {active ? 'Ativas' : 'Desativadas'}
        </StatusBadge>
      </div>

      {needsInstall && (
        <p className="rounded-lg border border-[#e6d9a8] bg-[#fbf7e6] p-3 text-sm text-[#4a5058]">
          No iPhone, as notificações só funcionam com o app instalado na Tela de Início (iOS 16.4 ou
          superior). Toque em Compartilhar e depois em Adicionar à Tela de Início.
        </p>
      )}
      {permission === 'denied' && (
        <p className="text-sm text-[#8a2c2c]">
          As notificações estão bloqueadas neste navegador. Libere nas configurações do site para
          ativar.
        </p>
      )}

      {active ? (
        <>
          {categories.length === 0 && (
            <p className="text-sm text-[#4a5058]">
              Este dispositivo recebe os avisos da sua conta, mesmo com o app fechado.
            </p>
          )}
          <ul className="divide-y divide-[#eef1f0]">
            {categories.map((c) => {
              const field = c.key;
              return (
                <li key={String(c.key)} className="flex items-center justify-between gap-3 py-3">
                  <label
                    htmlFor={`notif-${String(c.key)}`}
                    className="min-w-0 flex-1 cursor-pointer"
                  >
                    <span className="block text-sm font-semibold text-[#16181C]">{c.label}</span>
                    <span className="block text-xs text-[#4a5058]">{c.help}</span>
                  </label>
                  <input
                    id={`notif-${String(c.key)}`}
                    type="checkbox"
                    checked={prefs[field]}
                    onChange={() => void handleToggle(field)}
                    className="h-6 w-6 shrink-0 accent-[#0E7482]"
                  />
                </li>
              );
            })}
          </ul>
          <Button
            type="button"
            variant="secondary"
            onClick={handleDeactivate}
            disabled={busy}
            className="min-h-11"
          >
            Desativar neste dispositivo
          </Button>
        </>
      ) : (
        <Button
          type="button"
          variant="primary"
          onClick={handleActivate}
          disabled={busy || needsInstall || permission === 'denied'}
          className="min-h-11"
        >
          Ativar notificações
        </Button>
      )}
    </section>
  );
}
