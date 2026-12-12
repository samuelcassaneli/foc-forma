import { Link } from 'react-router-dom';
import { AlertTriangle, ArrowRight, CreditCard } from 'lucide-react';
import { computeBillingAlerts } from '../domain/billingAlerts';
import { useSubscriptionAccess } from '../context/SubscriptionAccessContext';
import { appPath } from '../lib/appBase';
import { ICON_STROKE } from './ui';

const TONE_CLASSES = {
  danger: 'border-danger-line bg-danger-soft text-danger',
  warning: 'border-warning-line bg-warning-soft text-warning',
  brand: 'border-brand-line bg-brand-soft text-brand-ink',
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
            className={`flex flex-wrap items-center justify-between gap-3 rounded-card border px-4 py-3 ${TONE_CLASSES[alert.tone]}`}
          >
            <div className="flex min-w-0 items-start gap-2.5">
              <Icon className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={ICON_STROKE} aria-hidden="true" />
              <div className="min-w-0">
                <p className="text-sm font-semibold">{alert.title}</p>
                <p className="text-xs leading-relaxed opacity-90">{alert.message}</p>
              </div>
            </div>
            <Link
              to={appPath('/personal/assinatura')}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-control bg-ink px-3.5 text-xs font-semibold text-canvas transition-colors hover:bg-ink-hover focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
            >
              {alert.ctaLabel}
              <ArrowRight className="h-3.5 w-3.5" strokeWidth={ICON_STROKE} aria-hidden="true" />
            </Link>
          </div>
        );
      })}
    </div>
  );
}
