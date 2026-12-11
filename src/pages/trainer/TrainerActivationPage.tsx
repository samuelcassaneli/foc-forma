import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CreditCard } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { dataService } from '../../services/dataService';
import { AUTH_LINK_ERROR } from '../../lib/supabase';
import { appPath } from '../../lib/appBase';
import { BrandMark } from '../../components/ui';

type Stage = 'checking' | 'redirecting' | 'link_error' | 'needs_login';

/**
 * /app/personal/ativar — destino do link de confirmação de e-mail do personal (emailRedirectTo).
 * Com a sessão aberta pelo link, cria a assinatura no Mercado Pago (create-mp-subscription) e
 * abre o checkout (init_point) na hora. Quem já tem acesso (cortesia, teste, ativa) vai direto
 * ao painel. Qualquer falha leva para "Minha Assinatura" com a opção de tentar de novo — a conta
 * já existe e nada se perde.
 */
export function TrainerActivationPage() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const [stage, setStage] = useState<Stage>('checking');
  const started = useRef(false);

  useEffect(() => {
    if (loading || started.current) return;
    if (!user) {
      setStage(AUTH_LINK_ERROR ? 'link_error' : 'needs_login');
      return;
    }
    if (user.role !== 'personal') {
      navigate(appPath(user.role === 'admin' ? '/admin' : '/aluno'), { replace: true });
      return;
    }
    started.current = true;
    // F2: leva o motivo real (ex.: pagador igual ao recebedor) para a tela de assinatura
    const failed = (message?: string) =>
      navigate(appPath('/personal/assinatura?checkout=falhou'), {
        replace: true,
        state: message ? { checkoutMessage: message } : undefined,
      });

    void (async () => {
      try {
        const access = await dataService.getMySubscriptionStatus(user);
        if (access.hasAccess) {
          navigate(appPath('/personal'), { replace: true });
          return;
        }
        const res = await dataService.startTrainerCheckout();
        if (res.alreadyActive) {
          navigate(appPath('/personal'), { replace: true });
          return;
        }
        if (res.checkoutUrl) {
          setStage('redirecting');
          window.location.assign(res.checkoutUrl);
          return;
        }
        failed(res.message);
      } catch {
        failed();
      }
    })();
  }, [loading, user?.id]);

  return (
    <div className="flex min-h-dvh items-center justify-center bg-[#f7f8f7] px-4 py-10">
      <div className="w-full max-w-md space-y-5 rounded-xl border border-[#dce1de] bg-white p-6">
        <BrandMark />
        {(stage === 'checking' || stage === 'redirecting') && (
          <div role="status" className="space-y-2">
            <h1 className="flex items-center gap-2 font-display text-xl font-bold text-[#16181C]">
              <CreditCard className="h-5 w-5 text-[#0E7482]" aria-hidden="true" />
              E-mail confirmado
            </h1>
            <p className="text-sm text-[#4a5058]">
              {stage === 'redirecting'
                ? 'Abrindo o pagamento seguro do Mercado Pago...'
                : 'Preparando sua assinatura no Mercado Pago...'}
            </p>
          </div>
        )}
        {stage === 'link_error' && (
          <div className="space-y-3">
            <p role="alert" className="text-sm text-[#B92B27]">
              Este link de confirmação é inválido ou expirou. Entre com seu e-mail e senha para
              continuar a assinatura.
            </p>
            <Link
              to={appPath('/entrar')}
              className="inline-flex min-h-11 items-center rounded-lg bg-[#16181C] px-4 text-sm font-semibold text-white hover:bg-[#262a31]"
            >
              Entrar
            </Link>
          </div>
        )}
        {stage === 'needs_login' && (
          <div className="space-y-3">
            <p className="text-sm text-[#4a5058]">
              E-mail confirmado. Entre com seu e-mail e senha para seguir ao pagamento.
            </p>
            <Link
              to={appPath('/entrar')}
              className="inline-flex min-h-11 items-center rounded-lg bg-[#16181C] px-4 text-sm font-semibold text-white hover:bg-[#262a31]"
            >
              Entrar
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
