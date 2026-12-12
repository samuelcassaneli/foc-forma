import { Link } from 'react-router-dom';
import { CheckCircle2, MessageCircle } from 'lucide-react';
import { Avatar, Card, CardHeader, ICON_STROKE, StatusBadge } from '../../ui';
import { InlineEmpty } from './InlineEmpty';
import type { AttentionItem } from './attention';

const TONE = {
  sumiu: 'warning',
  cobrar: 'danger',
  consultoria: 'brand',
  treinou: 'success',
} as const;

const BTN =
  'inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-control px-3.5 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]';

export function AttentionList({ items }: { items: AttentionItem[] }) {
  return (
    <Card as="section" aria-label="Precisa de atenção" className="p-5">
      <CardHeader icon={CheckCircle2} title="Precisa de atenção" />
      {items.length === 0 ? (
        <div className="mt-3">
          <InlineEmpty icon={CheckCircle2}>Tudo em dia por aqui.</InlineEmpty>
        </div>
      ) : (
        <ul className="mt-3 divide-y divide-line">
          {items.map((it) => (
            <li key={it.key} className="flex flex-wrap items-center gap-3 py-3">
              <Avatar name={it.name} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-ink">{it.name}</p>
                <p className="mt-0.5">
                  <StatusBadge tone={TONE[it.kind]}>{it.reason}</StatusBadge>
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {it.whatsappUrl && (
                  <a
                    href={it.whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`${BTN} bg-success text-white hover:bg-success-hover`}
                  >
                    <MessageCircle className="h-4 w-4" strokeWidth={ICON_STROKE} aria-hidden="true" />
                    {it.whatsappLabel}
                  </a>
                )}
                {(!it.whatsappUrl || it.kind === 'cobrar') && (
                  <Link
                    to={it.to}
                    className={`${BTN} border border-border-strong bg-surface text-ink hover:bg-surface-subtle`}
                  >
                    {it.kind === 'cobrar' && it.whatsappUrl ? 'Pagamentos' : it.actionLabel}
                  </Link>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
