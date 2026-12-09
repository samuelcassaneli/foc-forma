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
import { StatusBadge } from './ui';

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
    <section className="rounded-xl border border-[#dce1de] bg-white p-5 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold text-[#16181C]">
            Conquistas e Sequência de Treinos
          </h2>
          <p className="text-xs text-[#4a5058]">
            Cada treino concluído e evolução de carga registrada desbloqueia medalhas no seu perfil.
          </p>
        </div>
        <StatusBadge tone="brand">
          <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
          {summary.unlockedCount}/{summary.totalBadges} medalhas
        </StatusBadge>
      </div>

      {/* Faixa de sequência e acumulados */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 tabular-nums">
        <div className="rounded-lg bg-[#16181C] p-3.5 text-[#f7f8f7]">
          <p className="text-[11px] text-[#9ea6b2]">Sequência atual</p>
          <p className="mt-1 font-display text-2xl font-bold text-[#35C8D8]">
            {summary.currentStreakDays}{' '}
            <span className="text-xs font-normal text-[#c9cfd8]">
              {summary.currentStreakDays === 1 ? 'treino' : 'treinos'}
            </span>
          </p>
        </div>
        <div className="rounded-lg border border-[#eef1f0] bg-[#f7f8f7] p-3.5">
          <p className="text-[11px] text-[#4a5058]">Melhor sequência</p>
          <p className="mt-1 font-display text-2xl font-bold text-[#16181C]">
            {summary.bestStreakDays}
          </p>
        </div>
        <div className="rounded-lg border border-[#eef1f0] bg-[#f7f8f7] p-3.5">
          <p className="text-[11px] text-[#4a5058]">Treinos (30 dias)</p>
          <p className="mt-1 font-display text-2xl font-bold text-[#16181C]">
            {summary.last30DaysSessions}
          </p>
        </div>
        <div className="rounded-lg border border-[#eef1f0] bg-[#f7f8f7] p-3.5">
          <p className="text-[11px] text-[#4a5058]">Volume acumulado</p>
          <p className="mt-1 font-display text-xl font-bold text-[#16181C]">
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
              className={`rounded-xl border p-3.5 transition-colors ${
                badge.unlocked
                  ? 'border-[#b7e6ec] bg-[#f2fafb]'
                  : 'border-[#eef1f0] bg-[#f7f8f7] opacity-80'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                    badge.unlocked
                      ? 'bg-[#16181C] text-[#35C8D8]'
                      : 'bg-[#e4e8e6] text-[#646c75]'
                  }`}
                >
                  <Icon className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                </div>
                <StatusBadge tone={badge.unlocked ? 'success' : 'neutral'}>
                  {badge.unlocked ? 'Conquistada' : `${pct}%`}
                </StatusBadge>
              </div>
              <h3 className="mt-3 font-display text-sm font-bold text-[#16181C]">
                {badge.title}
              </h3>
              <p className="mt-0.5 text-xs leading-relaxed text-[#4a5058]">
                {badge.description}
              </p>
              <div className="mt-3 space-y-1">
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#dce1de]">
                  <div
                    className={`h-full rounded-full ${
                      badge.unlocked ? 'bg-[#0E7482]' : 'bg-[#8f9993]'
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <p className="text-[11px] text-[#4a5058] tabular-nums">
                  {badge.progress.toLocaleString('pt-BR')} / {badge.target.toLocaleString('pt-BR')}{' '}
                  {badge.unit}
                </p>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
