import {
  Award,
  Calendar,
  ClipboardCheck,
  Dumbbell,
  Flag,
  Flame,
  TrendingUp,
  Trophy,
} from 'lucide-react';
import type { BadgeIconKey, GamificationSummary } from '../domain/gamification';
import { Card, ICON_STROKE, ProgressBar, StatusBadge } from './ui';

const ICON_MAP: Record<BadgeIconKey, typeof Trophy> = {
  flag: Flag,
  flame: Flame,
  calendar: Calendar,
  trophy: Trophy,
  trending: TrendingUp,
  award: Award,
  weight: Dumbbell,
  clipboard: ClipboardCheck,
};

export function GamificationBadgesPanel({
  summary,
  compact = false,
}: {
  summary: GamificationSummary;
  compact?: boolean;
}) {
  return (
    <Card as="section" className="space-y-5 p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-ink">
            Conquistas e Sequência de Treinos
          </h2>
          <p className="text-xs text-ink-secondary">
            Cada treino concluído e evolução de carga registrada desbloqueia medalhas no seu perfil.
          </p>
        </div>
        <StatusBadge tone="brand">
          <Trophy className="h-3.5 w-3.5" strokeWidth={ICON_STROKE} aria-hidden="true" />
          {summary.unlockedCount}/{summary.totalBadges} medalhas
        </StatusBadge>
      </div>

      {/* Faixa de sequência e acumulados */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 tabular-nums">
        <div className="rounded-card bg-ink p-3.5 text-canvas">
          <p className="text-[11px] text-ink-faint">Sequência atual</p>
          <p className="mt-1 text-2xl font-extrabold text-brand">
            {summary.currentStreakDays}{' '}
            <span className="text-xs font-normal text-canvas/70">
              {summary.currentStreakDays === 1 ? 'treino' : 'treinos'}
            </span>
          </p>
        </div>
        <div className="rounded-card border border-line bg-surface-subtle p-3.5">
          <p className="text-[11px] text-ink-secondary">Melhor sequência</p>
          <p className="mt-1 text-2xl font-extrabold text-ink">
            {summary.bestStreakDays}
          </p>
        </div>
        <div className="rounded-card border border-line bg-surface-subtle p-3.5">
          <p className="text-[11px] text-ink-secondary">Treinos (30 dias)</p>
          <p className="mt-1 text-2xl font-extrabold text-ink">
            {summary.last30DaysSessions}
          </p>
        </div>
        <div className="rounded-card border border-line bg-surface-subtle p-3.5">
          <p className="text-[11px] text-ink-secondary">Volume acumulado</p>
          <p className="mt-1 text-xl font-extrabold text-ink">
            {summary.totalVolumeKg.toLocaleString('pt-BR')} kg
          </p>
        </div>
      </div>

      {/* Grade de medalhas */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {(compact ? summary.badges.slice(0, 4) : summary.badges).map((badge) => {
          const Icon = ICON_MAP[badge.icon];
          const pct = Math.min(100, Math.round((badge.progress / badge.target) * 100));
          return (
            <div
              key={badge.id}
              className={`rounded-card border p-3.5 transition-colors ${
                badge.unlocked
                  ? 'border-brand-line bg-brand-soft'
                  : 'border-line bg-surface-subtle'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-control ${
                    badge.unlocked
                      ? 'bg-ink text-brand'
                      : 'bg-surface-sunken text-ink-secondary'
                  }`}
                >
                  <Icon
                    data-testid={`badge-icon-${badge.id}`}
                    data-unlocked={badge.unlocked}
                    className="h-4 w-4"
                    strokeWidth={ICON_STROKE}
                    aria-hidden="true"
                  />
                </div>
                <StatusBadge tone={badge.unlocked ? 'success' : 'neutral'}>
                  {badge.unlocked ? 'Conquistada' : `${pct}%`}
                </StatusBadge>
              </div>
              <h3 className="mt-3 text-sm font-bold text-ink">
                {badge.title}
              </h3>
              <p className="mt-0.5 text-xs leading-relaxed text-ink-secondary">
                {badge.description}
              </p>
              <div className="mt-3 space-y-1">
                <ProgressBar value={badge.progress} max={badge.target} label={`Progresso: ${badge.title}`} />
                <p className="text-[11px] text-ink-secondary tabular-nums">
                  {badge.progress.toLocaleString('pt-BR')} / {badge.target.toLocaleString('pt-BR')}{' '}
                  {badge.unit}
                </p>
              </div>
            </div>
          );
        })}
      </div>
    </Card>
  );
}
