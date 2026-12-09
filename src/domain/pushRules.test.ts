import { describe, expect, it } from 'vitest';
import {
  brtDateKey,
  classifyStudentPayment,
  dayDiff,
  isSubscriptionDunning,
  sanitizeAppUrl,
  selectStudentsForWorkoutReminder,
} from '../../supabase/functions/_shared/pushRules';

describe('pushRules', () => {
  it('seleciona só alunos ativos, com login, plano ativo e sem check-in hoje', () => {
    const students = [
      { studentId: 'a', userId: 'ua', status: 'ativo' },
      { studentId: 'b', userId: 'ub', status: 'ativo' },
      { studentId: 'c', userId: null, status: 'ativo' },
      { studentId: 'd', userId: 'ud', status: 'pausado' },
      { studentId: 'e', userId: 'ue', status: 'ativo' },
    ];
    const result = selectStudentsForWorkoutReminder(
      students,
      new Set(['a', 'b', 'c', 'd']),
      new Set(['b'])
    );
    expect(result.map((s) => s.studentId)).toEqual(['a']);
  });

  it('classifica mensalidades', () => {
    expect(classifyStudentPayment('pendente', '2026-12-10', '2026-12-09')).toBe('vencendo');
    expect(classifyStudentPayment('pendente', '2026-12-20', '2026-12-09')).toBeNull();
    expect(classifyStudentPayment('pago', '2026-12-10', '2026-12-09')).toBeNull();
    expect(classifyStudentPayment('atrasado', '2026-12-08', '2026-12-09')).toBe('vencida');
    expect(classifyStudentPayment('atrasado', '2026-12-06', '2026-12-09')).toBe('vencida');
    expect(classifyStudentPayment('atrasado', '2026-12-05', '2026-12-09')).toBeNull();
  });

  it('datas e URLs', () => {
    expect(dayDiff('2026-12-10', '2026-12-09')).toBe(1);
    expect(brtDateKey(new Date('2026-12-10T02:00:00Z'))).toBe('2026-12-09');
    expect(sanitizeAppUrl('https://x.com')).toBe('/app');
    expect(sanitizeAppUrl('/app/aluno')).toBe('/app/aluno');
  });

  it('identifica assinatura em cobrança problemática', () => {
    expect(isSubscriptionDunning('em_carencia')).toBe(true);
    expect(isSubscriptionDunning('ativo')).toBe(false);
  });
});
