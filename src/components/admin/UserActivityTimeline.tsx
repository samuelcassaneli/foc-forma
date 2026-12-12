import { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { dataService } from '../../services/dataService';
import { summarizeLogDetails } from '../../domain/adminStats';
import type { ActivityLog, UserProfile } from '../../types/domain';
import { Button, Card, Chip, Skeleton, StatusBadge } from '../ui';
import { activityTone, formatDateTimePtBr } from './adminFormat';

interface Props {
  actor: UserProfile;
  profileId?: string;
  email?: string;
}

export function UserActivityTimeline({ actor, profileId, email }: Props) {
  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [typeFilter, setTypeFilter] = useState<string>('todos');
  const [reloadKey, setReloadKey] = useState(0);

  const canLoad = Boolean(profileId || email);

  const load = useCallback(
    async (cancelled: () => boolean) => {
      setLoading(true);
      setError(null);
      try {
        const data = await dataService.listUserActivityLogs(actor, { userId: profileId, email });
        if (!cancelled()) setLogs(data);
      } catch (err) {
        if (!cancelled()) {
          setLogs([]);
          setError(err instanceof Error ? err.message : 'Não foi possível carregar o histórico.');
        }
      } finally {
        if (!cancelled()) setLoading(false);
      }
    },
    [actor, profileId, email]
  );

  useEffect(() => {
    if (!canLoad) {
      setLogs([]);
      return;
    }
    let stop = false;
    setTypeFilter('todos');
    void load(() => stop);
    return () => {
      stop = true;
    };
  }, [load, canLoad, reloadKey]);

  const types = useMemo(() => Array.from(new Set(logs.map((l) => l.eventType))), [logs]);
  const visible = useMemo(
    () => (typeFilter === 'todos' ? logs : logs.filter((l) => l.eventType === typeFilter)),
    [logs, typeFilter]
  );

  return (
    <Card as="section" aria-label="Rastreio de atividade do usuário" className="space-y-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-ink">
          Rastreio de atividade{!loading && !error ? ` (${logs.length})` : ''}
        </h3>
        <Button
          type="button"
          variant="ghost"
          onClick={() => setReloadKey((k) => k + 1)}
          disabled={loading || !canLoad}
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          Recarregar
        </Button>
      </div>

      {!canLoad ? (
        <p className="text-xs text-ink-secondary">Convite sem conta: ainda não há atividade para rastrear.</p>
      ) : loading ? (
        <div className="space-y-2" aria-busy="true">
          {[1, 2, 3].map((n) => (
            <Skeleton key={n} className="h-9 rounded-control" />
          ))}
        </div>
      ) : error ? (
        <p role="alert" className="rounded-control bg-danger-soft px-3 py-2 text-xs text-danger">
          {error}
        </p>
      ) : logs.length === 0 ? (
        <p className="text-xs text-ink-secondary">Nenhum evento registrado para este usuário.</p>
      ) : (
        <>
          <div className="flex flex-wrap gap-1.5">
            {['todos', ...types].map((t) => (
              <Chip key={t} active={typeFilter === t} onClick={() => setTypeFilter(t)} className="capitalize">
                {t}
              </Chip>
            ))}
          </div>
          <ol className="max-h-96 space-y-0 overflow-y-auto border-l-2 border-line pl-4">
            {visible.map((log) => {
              const summary = summarizeLogDetails(log.details);
              return (
                <li key={log.id} className="relative pb-3">
                  <span
                    aria-hidden="true"
                    className="absolute -left-[21px] top-1.5 h-2 w-2 rounded-full bg-brand-ink"
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] tabular-nums text-ink-muted">
                      {formatDateTimePtBr(log.createdAt)}
                    </span>
                    <StatusBadge tone={activityTone(log.eventType)}>{log.eventType}</StatusBadge>
                  </div>
                  <p className="mt-0.5 break-words text-xs font-semibold text-ink">{log.action}</p>
                  {summary && <p className="break-words text-[11px] text-ink-secondary">{summary}</p>}
                </li>
              );
            })}
          </ol>
        </>
      )}
    </Card>
  );
}
