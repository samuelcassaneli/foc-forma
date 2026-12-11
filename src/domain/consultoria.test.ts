import { describe, expect, it } from 'vitest';
import {
  canMarkDone,
  consultoriaStatusLabel,
  groupConsultorias,
  joinState,
  mapConsultoriaError,
  safeMeetingUrl,
} from './consultoria';
import {
  noticeForStatus,
  reminderNotices,
  type ConsultoriaRow,
} from '../../supabase/functions/_shared/consultoriaRules';
import type { Consultoria } from '../types/domain';
import { safeReturnPath } from '../lib/appBase';

const NOW = new Date('2026-12-11T15:00:00Z');
const at = (min: number) => new Date(NOW.getTime() + min * 60_000).toISOString();

function make(partial: Partial<Consultoria>): Consultoria {
  return {
    id: 'c1',
    personalId: 'p1',
    alunoId: 'a1',
    alunoNome: 'Ana Souza',
    alunoEmail: 'ana@x.com',
    personalNome: 'Paula Lima',
    dataHora: at(60),
    duracaoMin: 30,
    modo: 'online',
    status: 'confirmada',
    linkReuniao: 'https://meet.google.com/abc-defg-hij',
    objetivo: 'hipertrofia',
    criadoPor: 'aluno',
    createdAt: at(-1000),
    ...partial,
  };
}

describe('consultoria — botão Entrar e agrupamento', () => {
  it('Entrar libera 15 min antes e encerra 30 min depois do fim', () => {
    expect(joinState(make({ dataHora: at(16) }), NOW)).toBe('cedo');
    expect(joinState(make({ dataHora: at(15) }), NOW)).toBe('liberado');
    expect(joinState(make({ dataHora: at(-59) }), NOW)).toBe('liberado');
    expect(joinState(make({ dataHora: at(-61) }), NOW)).toBe('encerrado');
    expect(joinState(make({ status: 'solicitada', dataHora: at(5) }), NOW)).toBe('indisponivel');
    expect(joinState(make({ linkReuniao: undefined, dataHora: at(5) }), NOW)).toBe('indisponivel');
  });

  it('marcar como realizada só a partir de 15 min antes, e só confirmada', () => {
    expect(canMarkDone(make({ dataHora: at(20) }), NOW)).toBe(false);
    expect(canMarkDone(make({ dataHora: at(10) }), NOW)).toBe(true);
    expect(canMarkDone(make({ status: 'solicitada', dataHora: at(-10) }), NOW)).toBe(false);
  });

  it('separa pendentes, próximas e histórico', () => {
    const list = [
      make({ id: 'pend', status: 'solicitada', dataHora: at(120) }),
      make({ id: 'expirada', status: 'solicitada', dataHora: at(-120) }),
      make({ id: 'prox', status: 'confirmada', dataHora: at(30) }),
      make({ id: 'agora', status: 'confirmada', dataHora: at(-10) }),
      make({ id: 'velha', status: 'confirmada', dataHora: at(-600) }),
      make({ id: 'feita', status: 'realizada', dataHora: at(-2000) }),
    ];
    const g = groupConsultorias(list, NOW);
    expect(g.pendentes.map((c) => c.id)).toEqual(['pend']);
    expect(g.proximas.map((c) => c.id)).toEqual(['agora', 'prox']);
    expect(g.historico.map((c) => c.id)).toEqual(['expirada', 'velha', 'feita']);
    expect(consultoriaStatusLabel(list[1], NOW)).toBe('Pedido expirado');
    expect(consultoriaStatusLabel(list[4], NOW)).toBe('Aguardando registro');
  });

  it('só abre link https e traduz erros do banco', () => {
    expect(safeMeetingUrl('javascript:alert(1)')).toBeNull();
    expect(safeMeetingUrl('http://meet.google.com/x')).toBeNull();
    expect(safeMeetingUrl('https://meet.google.com/x')).toBe('https://meet.google.com/x');
    expect(mapConsultoriaError('LINK_INVALIDO: cole...')).toMatch(/https:\/\//);
    expect(mapConsultoriaError('PERSONAL_INDISPONIVEL: x')).toMatch(/não está recebendo/);
    expect(mapConsultoriaError('erro qualquer do postgres')).toBe('Não foi possível concluir. Tente novamente.');
  });
});

describe('consultoria — avisos (push + e-mail)', () => {
  const row: ConsultoriaRow = {
    id: 'c1',
    personal_id: 'p1',
    aluno_id: 'a1',
    aluno_nome: 'Ana Souza',
    personal_nome: 'Paula Lima',
    data_hora: '2026-12-11T21:00:00Z',
    modo: 'online',
    status: 'solicitada',
    local: null,
    resposta_personal: null,
    horario_sugerido: null,
    cancelado_por: null,
    criado_por: 'aluno',
  };

  it('pedido avisa o personal; confirmação e recusa avisam o aluno', () => {
    const pedido = noticeForStatus(row)!;
    expect(pedido.to).toBe('p1');
    expect(pedido.body).toContain('Ana');
    expect(pedido.body).toContain('18:00'); // horário de Brasília
    const confirmada = noticeForStatus({ ...row, status: 'confirmada' })!;
    expect(confirmada.to).toBe('a1');
    expect(confirmada.title).toBe('Consultoria confirmada');
    const recusada = noticeForStatus({
      ...row,
      status: 'recusada',
      horario_sugerido: '2026-12-12T21:30:00Z',
    })!;
    expect(recusada.to).toBe('a1');
    expect(recusada.body).toContain('18:30');
    expect(noticeForStatus({ ...row, status: 'realizada' })).toBeNull();
  });

  it('cancelamento avisa a outra parte; lembrete vai para os dois', () => {
    expect(noticeForStatus({ ...row, status: 'cancelada', cancelado_por: 'a1' })!.to).toBe('p1');
    expect(noticeForStatus({ ...row, status: 'cancelada', cancelado_por: 'p1' })!.to).toBe('a1');
    const lembretes = reminderNotices({ ...row, status: 'confirmada' });
    expect(lembretes.map((n) => n.to).sort()).toEqual(['a1', 'p1']);
    expect(reminderNotices(row)).toEqual([]);
  });
});

describe('retorno seguro (?voltar=)', () => {
  it('aceita só /app/p/<slug>', () => {
    expect(safeReturnPath('/app/p/paula-lima')).toBe('/app/p/paula-lima');
    expect(safeReturnPath('https://evil.example')).toBeNull();
    expect(safeReturnPath('//evil.example')).toBeNull();
    expect(safeReturnPath('/app/admin')).toBeNull();
    expect(safeReturnPath('/app/p/x?y=1')).toBeNull();
    expect(safeReturnPath(null)).toBeNull();
  });
});
