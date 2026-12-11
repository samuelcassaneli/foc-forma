import type { Consultoria, ConsultoriaStatus } from '../types/domain';

/** O botão "Entrar na consultoria" libera 15 min antes e fica até 30 min depois do fim. */
export const JOIN_OPENS_BEFORE_MIN = 15;
export const JOIN_CLOSES_AFTER_END_MIN = 30;

export type JoinState = 'cedo' | 'liberado' | 'encerrado' | 'indisponivel';

export function joinState(c: Consultoria, now: Date = new Date()): JoinState {
  if (c.status !== 'confirmada' || c.modo !== 'online' || !c.linkReuniao) return 'indisponivel';
  const start = new Date(c.dataHora).getTime();
  const opens = start - JOIN_OPENS_BEFORE_MIN * 60_000;
  const closes = start + (c.duracaoMin + JOIN_CLOSES_AFTER_END_MIN) * 60_000;
  const t = now.getTime();
  if (t < opens) return 'cedo';
  if (t > closes) return 'encerrado';
  return 'liberado';
}

/** Personal pode marcar como realizada a partir de 15 min antes do horário (igual ao banco). */
export function canMarkDone(c: Consultoria, now: Date = new Date()): boolean {
  return (
    c.status === 'confirmada' &&
    new Date(c.dataHora).getTime() - JOIN_OPENS_BEFORE_MIN * 60_000 <= now.getTime()
  );
}

/** Link seguro para abrir: só https (o banco já recusa outros). */
export function safeMeetingUrl(raw?: string): string | null {
  if (!raw) return null;
  try {
    const u = new URL(raw);
    return u.protocol === 'https:' ? u.toString() : null;
  } catch {
    return null;
  }
}

export interface ConsultoriaGroups {
  pendentes: Consultoria[];
  proximas: Consultoria[];
  historico: Consultoria[];
}

/**
 * Pendentes: pedidos aguardando o personal. Próximas: confirmadas que ainda não encerraram
 * (inclui a que está acontecendo). Histórico: o resto (mais recente primeiro).
 */
export function groupConsultorias(list: Consultoria[], now: Date = new Date()): ConsultoriaGroups {
  const byDate = (a: Consultoria, b: Consultoria) => a.dataHora.localeCompare(b.dataHora);
  const pendentes = list
    .filter((c) => c.status === 'solicitada' && new Date(c.dataHora).getTime() > now.getTime())
    .sort(byDate);
  const proximas = list
    .filter((c) => {
      if (c.status !== 'confirmada') return false;
      const end = new Date(c.dataHora).getTime() + (c.duracaoMin + JOIN_CLOSES_AFTER_END_MIN) * 60_000;
      return end >= now.getTime();
    })
    .sort(byDate);
  const shown = new Set([...pendentes, ...proximas].map((c) => c.id));
  const historico = list.filter((c) => !shown.has(c.id)).sort((a, b) => byDate(b, a));
  return { pendentes, proximas, historico };
}

export function consultoriaStatusLabel(c: Consultoria, now: Date = new Date()): string {
  const labels: Record<ConsultoriaStatus, string> = {
    solicitada: 'Aguardando confirmação',
    confirmada: 'Confirmada',
    recusada: 'Não confirmada',
    cancelada: 'Cancelada',
    realizada: 'Realizada',
  };
  if (c.status === 'solicitada' && new Date(c.dataHora).getTime() <= now.getTime()) {
    return 'Pedido expirado';
  }
  if (c.status === 'confirmada' && joinState(c, now) === 'encerrado') return 'Aguardando registro';
  return labels[c.status];
}

/** "qui., 11/12 às 18:00" no fuso do aparelho. */
export function formatConsultoriaWhen(iso: string): string {
  const date = new Date(iso);
  const day = date.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' });
  const time = date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', hour12: false });
  return `${day} às ${time}`;
}

/** Valor de <input type="datetime-local"> (hora local) -> ISO; vazio/inválido -> null. */
export function localInputToIso(value: string): string | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

/** ISO -> valor de <input type="datetime-local"> na hora local. */
export function isoToLocalInput(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const ERROR_MESSAGES: Array<[RegExp, string]> = [
  [/CONSULTORIA_CONSIGO/, 'Você não agenda consultoria consigo mesmo.'],
  [/PERSONAL_INDISPONIVEL/, 'Este personal não está recebendo agendamentos no momento.'],
  [/SOMENTE_ALUNO/, 'Entre com uma conta de aluno para agendar.'],
  [/HORARIO_INVALIDO/, 'Escolha um horário a partir de 30 minutos a partir de agora (até 120 dias).'],
  [/HORARIO_OCUPADO/, 'Você já tem uma consultoria confirmada nesse horário.'],
  [/HORARIO_PASSOU/, 'O horário pedido já passou. Recuse sugerindo outro horário.'],
  [/OBJETIVO_INVALIDO/, 'Descreva o objetivo (3 a 500 caracteres).'],
  [/LINK_INVALIDO/, 'Cole o link da sala começando com https:// (Meet, Zoom...).'],
  [/LOCAL_INVALIDO/, 'Informe o local da consultoria presencial.'],
  [/MENSAGEM_OBRIGATORIA/, 'Escreva uma mensagem para o aluno (ex.: sugestão de outro horário).'],
  [/LIMITE_SOLICITACOES/, 'Você já tem pedidos em aberto. Aguarde a resposta do personal.'],
  [/ASSINATURA_INATIVA/, 'Sua assinatura não está ativa. Regularize em Minha Assinatura.'],
  [/ALUNO_SEM_CONTA/, 'Este aluno ainda não aceitou o convite. Ele precisa ter conta para agendar.'],
  [/AINDA_NAO_COMECOU/, 'Marque como realizada depois da conversa.'],
  [/STATUS_INVALIDO/, 'Esta consultoria mudou de situação. Atualize a página.'],
  [/CONSULTORIA_NAO_ENCONTRADA|ALUNO_NAO_ENCONTRADO/, 'Consultoria não encontrada.'],
  [/function .*(consultoria|solicitar_consultoria).* does not exist|consultorias.* does not exist/i,
    'Consultorias ainda não ativadas no banco (migração 024).'],
];

export function mapConsultoriaError(message: string): string {
  for (const [re, text] of ERROR_MESSAGES) if (re.test(message)) return text;
  return 'Não foi possível concluir. Tente novamente.';
}
