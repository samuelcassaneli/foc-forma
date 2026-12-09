import { Link } from 'react-router-dom';
import { AlertTriangle, ArrowRight, CreditCard } from 'lucide-react';
import { computeBillingAlerts } from '../domain/billingAlerts';
import { useSubscriptionAccess } from '../context/SubscriptionAccessContext';
import { appPath } from '../lib/appBase';

const TONE_CLASSES = {
  danger: 'border-[#f4c6c5] bg-[#fdecec] text-[#B92B27]',
  warning: 'border-[#f2d6a6] bg-[#fef4e4] text-[#9A5B00]',
  brand: 'border-[#b7e6ec] bg-[#f2fafb] text-[#0E7482]',
} as const;

/** Avisos in-app de cobrança: trial, cartão vencendo (15/7 dias), renovação e carência. */
export function BillingAlertsBanner() {
  const { access } = useSubscriptionAccess();
  const alerts = computeBillingAlerts(access);
  if (alerts.length === 0) return null;

  return (
    <div className="mb-6 space-y-2">
      {alerts.map((alert) => {
        const Icon = alert.tone === 'brand' ? CreditCard : AlertTriangle;
        return (
          <div
            key={alert.id}
            role={alert.tone === 'danger' ? 'alert' : 'status'}
            className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 ${TONE_CLASSES[alert.tone]}`}
          >
            <div className="flex min-w-0 items-start gap-2.5">
              <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <div className="min-w-0">
                <p className="text-sm font-semibold">{alert.title}</p>
                <p className="text-xs leading-relaxed opacity-90">{alert.message}</p>
              </div>
            </div>
            <Link
              to={appPath('/personal/assinatura')}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-[#16181C] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-[#262a31]"
            >
              {alert.ctaLabel}
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        );
      })}
    </div>
  );
}
