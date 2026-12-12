import { emailLayout, escapeHtml } from './email.ts';
import { appUrl } from './env.ts';

export interface AssessmentEmailRow {
  assessed_at: string;
  weight_kg: number | null; bmi: number | null; body_fat_percent: number | null;
  lean_mass_kg: number | null; fat_mass_kg: number | null; waist_hip_ratio: number | null;
  circ_waist_cm: number | null; circ_hip_cm: number | null; recommendations: string | null;
}
interface StudentEmailRow {
  full_name: string; user_id: string | null; invite_status: string | null; invite_token: string | null;
}
const date = (value: string) => value.slice(0, 10).split('-').reverse().join('/');
const number = (value: number) => value.toFixed(2).replace('.', ',');
export function buildAssessmentEmail(student: StudentEmailRow, trainerName: string, current: AssessmentEmailRow, previous?: AssessmentEmailRow): string {
  const metrics: Array<[string, keyof AssessmentEmailRow, string, string?]> = [
    ['Peso', 'weight_kg', 'kg'], ['IMC', 'bmi', ''], ['Gordura corporal', 'body_fat_percent', '%', 'pp'],
    ['Massa magra', 'lean_mass_kg', 'kg'], ['Massa gorda', 'fat_mass_kg', 'kg'],
    ['Cintura', 'circ_waist_cm', 'cm'], ['Quadril', 'circ_hip_cm', 'cm'], ['Relação cintura/quadril', 'waist_hip_ratio', ''],
  ];
  const cell = 'padding:10px 6px;border-bottom:1px solid #dce1de;text-align:left;font-family:Arial,sans-serif;font-size:13px;color:#16181C;';
  const rows = metrics.map(([label, key, unit, deltaUnit]) => {
    const value = current[key], before = previous?.[key];
    const valid = typeof value === 'number' && Number.isFinite(value);
    const comparable = valid && typeof before === 'number' && Number.isFinite(before);
    const delta = comparable ? value - before : null;
    return `<tr><th scope="row" style="${cell}font-weight:500;">${label}</th><td style="${cell}">${valid ? `${number(value)} ${unit}`.trim() : '—'}</td><td style="${cell}">${delta === null ? '—' : `${delta > 0 ? '+' : ''}${number(delta)} ${deltaUnit ?? unit}`.trim()}</td></tr>`;
  }).join('');
  const active = Boolean(student.user_id) || student.invite_status === 'ativo';
  const invite = !active && Boolean(student.invite_token);
  return emailLayout({
    title: 'Sua avaliação física', preheader: `Avaliação de ${date(current.assessed_at)} · ${trainerName}`,
    paragraphs: [
      `Olá, ${escapeHtml(student.full_name)}.`,
      `${escapeHtml(trainerName)} registrou sua avaliação em <strong>${escapeHtml(date(current.assessed_at))}</strong>.`,
    ],
    contentHtml: `<table width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;table-layout:fixed;margin:0 0 16px;"><thead><tr><th style="${cell}">Indicador</th><th style="${cell}">Resultado</th><th style="${cell}">Variação</th></tr></thead><tbody>${rows}</tbody></table>
<p style="font:12px/1.5 Arial,sans-serif;color:#5b6068;">${previous ? `Comparação com ${escapeHtml(date(previous.assessed_at))}. Gordura corporal em pontos percentuais (pp).` : 'Primeira avaliação: ainda não há comparação anterior.'}</p>
<h2 style="font:600 16px Arial,sans-serif;color:#16181C;">Recomendações do personal</h2><p style="font:15px/1.6 Arial,sans-serif;color:#16181C;overflow-wrap:anywhere;">${escapeHtml(current.recommendations || 'Sem recomendações adicionais registradas.').replace(/\r?\n/g, '<br>')}</p>`,
    ctaLabel: invite ? 'Aceitar convite e ver no app' : 'Ver minha avaliação no app',
    ctaUrl: invite ? appUrl(`/convite/${encodeURIComponent(student.invite_token!)}`) : appUrl('/aluno/avaliacoes'),
    footnote: 'Este relatório contém informações pessoais. Guarde-o com cuidado e não compartilhe seu convite.',
  });
}

export function validatePdfAttachment(value: unknown): { filename: string; content: string } | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== 'string' || !value.length || value.length > 2_800_000 || !/^[A-Za-z0-9+/]+={0,2}$/.test(value) || value.length % 4 !== 0) throw new Error('pdf_invalido');
  const bytes = atob(value);
  if (bytes.length > 2 * 1024 * 1024 || !bytes.startsWith('%PDF-') || !bytes.trimEnd().endsWith('%%EOF')) throw new Error('pdf_invalido');
  return { filename: 'avaliacao-fisica.pdf', content: value };
}
