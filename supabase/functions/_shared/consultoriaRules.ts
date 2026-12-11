// Regras PURAS das notificações de consultoria (sem Deno, sem rede): testáveis em vitest.

export interface ConsultoriaRow {
  id: string;
  personal_id: string;
  aluno_id: string;
  aluno_nome: string;
  personal_nome: string;
  data_hora: string;
  modo: 'online' | 'presencial';
  status: 'solicitada' | 'confirmada' | 'recusada' | 'cancelada' | 'realizada';
  local: string | null;
  resposta_personal: string | null;
  horario_sugerido: string | null;
  cancelado_por: string | null;
  criado_por: 'aluno' | 'personal';
}

export interface ConsultoriaNotice {
  /** Quem recebe (id do usuário). */
  to: string;
  /** Rota do app (sem /app) para abrir ao tocar. */
  route: string;
  title: string;
  body: string;
  /** Chave anti-duplicidade (mesmo status não avisa duas vezes). */
  dedupeKey: string;
}

/** "qui., 11/12 às 18:00" no fuso de São Paulo. */
export function formatConsultoriaWhen(iso: string): string {
  const date = new Date(iso);
  const day = new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    weekday: 'short',
    day: '2-digit',
    month: '2-digit',
  }).format(date);
  const time = new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);
  return `${day} às ${time}`;
}

function firstName(name: string): string {
  return (name || '').trim().split(/\s+/)[0] || 'Seu aluno';
}

/**
 * Aviso devido pelo status ATUAL da consultoria (o conteúdo nunca vem do cliente).
 * - solicitada (pedido do aluno) -> personal
 * - confirmada -> aluno
 * - recusada -> aluno (com a mensagem/sugestão)
 * - cancelada -> a outra parte de quem cancelou
 * - realizada -> ninguém
 */
export function noticeForStatus(c: ConsultoriaRow): ConsultoriaNotice | null {
  const when = formatConsultoriaWhen(c.data_hora);
  const key = `consultoria:${c.id}:${c.status}`;
  switch (c.status) {
    case 'solicitada':
      if (c.criado_por !== 'aluno') return null;
      return {
        to: c.personal_id,
        route: '/personal/consultorias',
        title: 'Nova solicitação de consultoria',
        body: `${firstName(c.aluno_nome)} pediu uma consultoria ${c.modo} para ${when}.`,
        dedupeKey: key,
      };
    case 'confirmada':
      return {
        to: c.aluno_id,
        route: '/aluno/consultorias',
        title: c.criado_por === 'personal' ? 'Consultoria agendada' : 'Consultoria confirmada',
        body:
          c.modo === 'online'
            ? `${firstName(c.personal_nome)} confirmou sua consultoria online para ${when}. O link já está no app.`
            : `${firstName(c.personal_nome)} confirmou sua consultoria presencial para ${when}${c.local ? ` em ${c.local}` : ''}.`,
        dedupeKey: key,
      };
    case 'recusada': {
      const suggestion = c.horario_sugerido
        ? ` Sugestão: ${formatConsultoriaWhen(c.horario_sugerido)}.`
        : '';
      return {
        to: c.aluno_id,
        route: '/aluno/consultorias',
        title: 'Consultoria não confirmada',
        body: `${firstName(c.personal_nome)} não pode em ${when}.${suggestion} Veja a mensagem no app.`,
        dedupeKey: key,
      };
    }
    case 'cancelada': {
      const byTrainer = c.cancelado_por === c.personal_id;
      return {
        to: byTrainer ? c.aluno_id : c.personal_id,
        route: byTrainer ? '/aluno/consultorias' : '/personal/consultorias',
        title: 'Consultoria cancelada',
        body: byTrainer
          ? `${firstName(c.personal_nome)} cancelou a consultoria de ${when}.`
          : `${firstName(c.aluno_nome)} cancelou a consultoria de ${when}.`,
        dedupeKey: key,
      };
    }
    default:
      return null;
  }
}

/** Lembrete de 1 h antes: um aviso para cada lado. */
export function reminderNotices(c: ConsultoriaRow): ConsultoriaNotice[] {
  if (c.status !== 'confirmada') return [];
  const when = formatConsultoriaWhen(c.data_hora);
  const key = `consultoria:${c.id}:lembrete`;
  const where = c.modo === 'online' ? 'O botão Entrar libera 15 min antes.' : c.local ? `Local: ${c.local}.` : '';
  return [
    {
      to: c.aluno_id,
      route: '/aluno/consultorias',
      title: 'Sua consultoria é em 1 hora',
      body: `Com ${firstName(c.personal_nome)}, ${when}. ${where}`.trim(),
      dedupeKey: key,
    },
    {
      to: c.personal_id,
      route: '/personal/consultorias',
      title: 'Consultoria em 1 hora',
      body: `Com ${firstName(c.aluno_nome)}, ${when}. ${where}`.trim(),
      dedupeKey: key,
    },
  ];
}

/** Janela do cron (a cada 10 min): confirmadas que começam nos próximos 65 min. */
export const REMINDER_WINDOW_MIN = 65;
