/**
 * Datas "do dia" no fuso do Brasil (America/Sao_Paulo). `toISOString()` é UTC: depois das 21h
 * já é "amanhã" em UTC, o treino do dia sumia e o check-in caía na data errada.
 */
export const APP_TIME_ZONE = 'America/Sao_Paulo';

const dayFormatter = new Intl.DateTimeFormat('pt-BR', {
  timeZone: APP_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** Data de hoje (ou de `date`) em São Paulo, no formato YYYY-MM-DD. */
export function todayIsoLocal(date: Date = new Date()): string {
  const parts = Object.fromEntries(
    dayFormatter.formatToParts(date).map((p) => [p.type, p.value])
  ) as Record<string, string>;
  return `${parts.year}-${parts.month}-${parts.day}`;
}

/** Mês atual em São Paulo, YYYY-MM. */
export function currentMonthIsoLocal(date: Date = new Date()): string {
  return todayIsoLocal(date).slice(0, 7);
}

/** Soma dias a uma data YYYY-MM-DD (aritmética de calendário, sem fuso). */
export function addDaysToIsoDate(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.slice(0, 10).split('-').map(Number);
  const base = new Date(Date.UTC(y, m - 1, d + days));
  return base.toISOString().slice(0, 10);
}

/** Hoje em São Paulo + `days`, YYYY-MM-DD. */
export function isoDateFromToday(days: number): string {
  return addDaysToIsoDate(todayIsoLocal(), days);
}
