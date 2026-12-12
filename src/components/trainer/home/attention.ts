import { addDaysToIsoDate, todayIsoLocal } from '../../../lib/dates';
import type { Consultoria, Student, StudentPayment, WorkoutCheckin } from '../../../types/domain';

export type AttentionKind = 'sumiu' | 'cobrar' | 'consultoria' | 'treinou';

export interface AttentionItem {
  key: string;
  kind: AttentionKind;
  name: string;
  reason: string;
  /** Link interno (react-router). */
  to: string;
  actionLabel: string;
  /** Link externo do WhatsApp (só quando há telefone válido). */
  whatsappUrl?: string;
  whatsappLabel?: string;
}

const MS_DAY = 86_400_000;

function dayNumber(iso: string): number {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / MS_DAY);
}

export function daysBetween(fromIso: string, toIso: string): number {
  return dayNumber(toIso) - dayNumber(fromIso);
}

/** Telefone BR com DDI 55, ou null se não parecer um número válido. */
export function whatsappDigits(phone: string): string | null {
  const digits = phone.replace(/\D/g, '');
  if (digits.length === 10 || digits.length === 11) return `55${digits}`;
  if ((digits.length === 12 || digits.length === 13) && digits.startsWith('55')) return digits;
  return null;
}

export function whatsappUrl(phone: string, message: string): string | undefined {
  const digits = whatsappDigits(phone);
  return digits ? `https://wa.me/${digits}?text=${encodeURIComponent(message)}` : undefined;
}

const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? name;

function brl(cents: number): string {
  return (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function dmy(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split('-');
  return `${d}/${m}/${y}`;
}

export const SUMIU_DAYS = 7;
export const MAX_ATTENTION = 6;

/** Treinaram por dia (alunos distintos), do mais antigo ao mais novo. */
export function buildWeekCounts(checkins: WorkoutCheckin[], today: string, days = 7) {
  const out: Array<{ date: string; count: number; isToday: boolean }> = [];
  for (let i = days - 1; i >= 0; i -= 1) {
    const date = addDaysToIsoDate(today, -i);
    const ids = new Set(
      checkins.filter((c) => c.completed && c.performedDate === date).map((c) => c.studentId)
    );
    out.push({ date, count: ids.size, isToday: i === 0 });
  }
  return out;
}

export function buildAttentionItems(input: {
  students: Student[];
  checkins: WorkoutCheckin[];
  payments: StudentPayment[];
  consultorias: Consultoria[];
  today?: string;
  max?: number;
}): AttentionItem[] {
  const today = input.today ?? todayIsoLocal();
  const max = input.max ?? MAX_ATTENTION;
  const active = input.students.filter((s) => s.status === 'ativo');
  const lastByStudent = new Map<string, string>();
  const trainedToday = new Set<string>();
  for (const c of input.checkins) {
    if (!c.completed) continue;
    const prev = lastByStudent.get(c.studentId);
    if (!prev || c.performedDate > prev) lastByStudent.set(c.studentId, c.performedDate);
    if (c.performedDate === today) trainedToday.add(c.studentId);
  }

  const sumiu: AttentionItem[] = [];
  for (const s of active) {
    const last = lastByStudent.get(s.id);
    const ref = last ?? s.createdAt?.slice(0, 10);
    if (!ref) continue;
    const gap = daysBetween(ref, today);
    if (gap < SUMIU_DAYS) continue;
    const msg = `Oi, ${firstName(s.fullName)}! Sumiu por aqui. Bora retomar os treinos essa semana?`;
    sumiu.push({
      key: `sumiu-${s.id}`,
      kind: 'sumiu',
      name: s.fullName,
      reason: last ? `Sem treinar há ${gap} dias` : 'Ainda não treinou',
      to: `/app/personal/alunos/${s.id}`,
      actionLabel: 'Ver ficha',
      whatsappUrl: whatsappUrl(s.phone ?? '', msg),
      whatsappLabel: 'Chamar no WhatsApp',
    });
  }

  const limit = addDaysToIsoDate(today, 3);
  const nameOf = (id: string) => input.students.find((s) => s.id === id);
  const seenPay = new Set<string>();
  const cobrar: AttentionItem[] = [];
  const duePayments = input.payments
    .filter((p) => p.status !== 'pago' && (p.status === 'atrasado' || p.dueDate <= limit))
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  for (const p of duePayments) {
    if (seenPay.has(p.studentId)) continue;
    seenPay.add(p.studentId);
    const st = nameOf(p.studentId);
    const overdue = p.status === 'atrasado' || p.dueDate < today;
    const name = st?.fullName ?? 'Aluno';
    const msg = `Oi, ${firstName(name)}! Passando para lembrar da mensalidade de ${brl(p.amountCents)} ${
      overdue ? 'que venceu' : 'que vence'
    } em ${dmy(p.dueDate)}. Qualquer dúvida é só falar.`;
    cobrar.push({
      key: `cobrar-${p.id}`,
      kind: 'cobrar',
      name,
      reason: `${brl(p.amountCents)} · ${overdue ? 'venceu' : 'vence'} ${dmy(p.dueDate)}`,
      to: '/app/personal/pagamentos',
      actionLabel: 'Cobrar',
      whatsappUrl: st ? whatsappUrl(st.phone ?? '', msg) : undefined,
      whatsappLabel: 'Cobrar',
    });
  }

  const horizon = addDaysToIsoDate(today, 7);
  const consultoria: AttentionItem[] = input.consultorias
    .filter((c) => {
      if (c.status !== 'solicitada') return false;
      const day = todayIsoLocal(new Date(c.dataHora));
      return day >= today && day <= horizon;
    })
    .sort((a, b) => a.dataHora.localeCompare(b.dataHora))
    .map((c) => ({
      key: `cons-${c.id}`,
      kind: 'consultoria' as const,
      name: c.alunoNome,
      reason: 'Consultoria aguardando confirmação',
      to: '/app/personal/consultorias',
      actionLabel: 'Responder',
    }));

  const treinou: AttentionItem[] = active
    .filter((s) => trainedToday.has(s.id))
    .map((s) => ({
      key: `treinou-${s.id}`,
      kind: 'treinou' as const,
      name: s.fullName,
      reason: 'Treinou hoje',
      to: `/app/personal/alunos/${s.id}`,
      actionLabel: 'Ver',
    }));

  return [...sumiu, ...cobrar, ...consultoria, ...treinou].slice(0, max);
}
