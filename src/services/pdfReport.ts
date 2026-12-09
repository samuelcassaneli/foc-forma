import { jsPDF } from 'jspdf';
import { calculateAge, compareAssessments } from '../domain/assessment';
import type { PhysicalAssessment, Student } from '../types/domain';

function fmtDate(iso: string): string {
  const parts = iso.slice(0, 10).split('-');
  return parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : iso;
}

function fmtDelta(val: number | undefined, unit: string): string {
  if (val === undefined) return '—';
  const sign = val > 0 ? '+' : '';
  return `${sign}${val.toFixed(2).replace('.', ',')} ${unit}`;
}

export function buildAssessmentPdfDocument(params: {
  student: Student;
  current: PhysicalAssessment;
  previous?: PhysicalAssessment;
  trainerName: string;
  trainerCref?: string;
}): jsPDF {
  const { student, current, previous, trainerName, trainerCref } = params;
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const comparison = compareAssessments(current, previous);
  const age = calculateAge(student.birthDate, current.assessedAt);

  // Cabeçalho FOC Smart (#16181C + detalhe #35C8D8)
  doc.setFillColor(22, 24, 28);
  doc.rect(0, 0, 210, 34, 'F');
  doc.setFillColor(53, 200, 216);
  doc.rect(0, 34, 210, 1.5, 'F');

  doc.setTextColor(247, 248, 247);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text('FOC FORMA', 16, 16);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(53, 200, 216);
  doc.text('RELATÓRIO DE AVALIAÇÃO FÍSICA', 16, 23);

  doc.setTextColor(210, 216, 224);
  doc.setFontSize(9);
  doc.text(`Data da avaliação: ${fmtDate(current.assessedAt)}`, 194, 15, { align: 'right' });
  doc.text(
    `Protocolo: ${current.protocol === 'pollock_7' ? 'Jackson & Pollock (7 dobras)' : 'Jackson & Pollock (3 dobras)'}`,
    194,
    21,
    { align: 'right' }
  );
  doc.text(
    `Responsável: ${trainerName}${trainerCref ? ` · CREF ${trainerCref}` : ''}`,
    194,
    27,
    { align: 'right' }
  );

  let y = 44;

  // Identificação do Aluno
  doc.setTextColor(22, 24, 28);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(`Aluno(a): ${student.fullName}`, 16, y);
  y += 6;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(74, 80, 88);
  doc.text(
    `Idade: ${age} anos  |  Sexo: ${student.sex === 'F' ? 'Feminino' : 'Masculino'}  |  Altura: ${current.heightCm} cm  |  Objetivo: ${student.goal}`,
    16,
    y
  );
  y += 9;

  // Bloco 1 — Composição Corporal e Comparativo
  doc.setFillColor(238, 241, 240);
  doc.rect(16, y, 178, 8, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(22, 24, 28);
  doc.text('1. Composição Corporal e Comparação com Avaliação Anterior', 19, y + 5.5);
  y += 13;

  // Cabeçalho da tabela
  doc.setFontSize(8.5);
  doc.setTextColor(74, 80, 88);
  doc.text('Indicador', 18, y);
  doc.text('Atual', 86, y);
  doc.text(previous ? `Anterior (${fmtDate(previous.assessedAt)})` : 'Anterior', 118, y);
  doc.text('Variação', 164, y);
  y += 2;
  doc.setDrawColor(220, 225, 222);
  doc.line(16, y, 194, y);
  y += 5;

  const rows: Array<[string, string, string, string]> = [
    [
      'Peso corporal',
      `${current.weightKg.toFixed(1).replace('.', ',')} kg`,
      previous ? `${previous.weightKg.toFixed(1).replace('.', ',')} kg` : '—',
      fmtDelta(comparison?.weightDeltaKg, 'kg'),
    ],
    [
      `IMC (${current.composition.bmiClassification})`,
      `${current.composition.bmi.toFixed(2).replace('.', ',')}`,
      previous ? `${previous.composition.bmi.toFixed(2).replace('.', ',')}` : '—',
      fmtDelta(comparison?.bmiDelta, ''),
    ],
    [
      `Gordura corporal (${current.composition.bodyFatClassification})`,
      `${current.composition.bodyFatPercent.toFixed(1).replace('.', ',')}%`,
      previous ? `${previous.composition.bodyFatPercent.toFixed(1).replace('.', ',')}%` : '—',
      fmtDelta(comparison?.bodyFatDeltaPercent, 'pp'),
    ],
    [
      'Massa magra estimada',
      `${current.composition.leanMassKg.toFixed(1).replace('.', ',')} kg`,
      previous ? `${previous.composition.leanMassKg.toFixed(1).replace('.', ',')} kg` : '—',
      fmtDelta(comparison?.leanMassDeltaKg, 'kg'),
    ],
    [
      'Massa gorda estimada',
      `${current.composition.fatMassKg.toFixed(1).replace('.', ',')} kg`,
      previous ? `${previous.composition.fatMassKg.toFixed(1).replace('.', ',')} kg` : '—',
      fmtDelta(comparison?.fatMassDeltaKg, 'kg'),
    ],
    [
      `Relação Cintura/Quadril (${current.composition.waistHipRisk ?? '—'})`,
      current.composition.waistHipRatio !== undefined
        ? current.composition.waistHipRatio.toFixed(2).replace('.', ',')
        : '—',
      previous?.composition.waistHipRatio !== undefined
        ? previous.composition.waistHipRatio.toFixed(2).replace('.', ',')
        : '—',
      fmtDelta(comparison?.waistDeltaCm, 'cm (cint.)'),
    ],
  ];

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  for (const [label, curVal, prevVal, delta] of rows) {
    doc.setTextColor(22, 24, 28);
    doc.text(label, 18, y);
    doc.setFont('helvetica', 'bold');
    doc.text(curVal, 86, y);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(74, 80, 88);
    doc.text(prevVal, 118, y);
    doc.setTextColor(14, 116, 130);
    doc.text(delta, 164, y);
    y += 6.2;
  }

  y += 4;

  // Bloco 2 — Circunferências e Dobras
  doc.setFillColor(238, 241, 240);
  doc.rect(16, y, 178, 8, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(22, 24, 28);
  doc.text('2. Perimetria (cm) e Dobras Cutâneas (mm)', 19, y + 5.5);
  y += 13;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(22, 24, 28);
  const c = current.circumferences;
  const circLines = [
    `Tórax: ${c.chestCm ?? '—'} cm`,
    `Cintura: ${c.waistCm ?? '—'} cm`,
    `Abdômen: ${c.abdomenCm ?? '—'} cm`,
    `Quadril: ${c.hipCm ?? '—'} cm`,
    `Braço Dir./Esq.: ${c.rightArmCm ?? '—'} / ${c.leftArmCm ?? '—'} cm`,
    `Coxa Dir./Esq.: ${c.rightThighCm ?? '—'} / ${c.leftThighCm ?? '—'} cm`,
    `Panturrilha: ${c.calfCm ?? '—'} cm`,
  ];

  const sf = current.skinfolds;
  const sfLines = [
    `Peitoral: ${sf.chestMm ?? '—'} mm`,
    `Axilar média: ${sf.midaxillaryMm ?? '—'} mm`,
    `Tricipital: ${sf.tricepsMm ?? '—'} mm`,
    `Subescapular: ${sf.subscapularMm ?? '—'} mm`,
    `Abdominal: ${sf.abdomenMm ?? '—'} mm`,
    `Supra-ilíaca: ${sf.suprailiacMm ?? '—'} mm`,
    `Coxa: ${sf.thighMm ?? '—'} mm  |  Soma: ${current.composition.skinfoldSumMm} mm`,
  ];

  const startY = y;
  circLines.forEach((line, idx) => {
    doc.text(line, 18, startY + idx * 5.5);
  });
  sfLines.forEach((line, idx) => {
    doc.text(line, 108, startY + idx * 5.5);
  });
  y = startY + Math.max(circLines.length, sfLines.length) * 5.5 + 5;

  // Bloco 3 — Anamnese Resumida
  doc.setFillColor(238, 241, 240);
  doc.rect(16, y, 178, 8, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(22, 24, 28);
  doc.text('3. Anamnese (Dados Sensíveis — Uso Restrito)', 19, y + 5.5);
  y += 13;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(74, 80, 88);
  const anamnesisSummary = [
    `Nível de atividade: ${current.anamnesis.activityLevel}  |  Sono médio: ${current.anamnesis.sleepHours}h/noite  |  PAR-Q liberado: ${current.anamnesis.parqCleared ? 'Sim' : 'Atenção'}`,
    `Lesões / Restrições: ${current.anamnesis.injuries || 'Nenhuma informada'}`,
    `Medicamentos: ${current.anamnesis.medications || 'Nenhum informado'}`,
  ];
  anamnesisSummary.forEach((line) => {
    const wrapped = doc.splitTextToSize(line, 176);
    doc.text(wrapped, 18, y);
    y += wrapped.length * 5;
  });

  y += 4;

  // Bloco 4 — Recomendações do Personal
  doc.setFillColor(238, 241, 240);
  doc.rect(16, y, 178, 8, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(22, 24, 28);
  doc.text('4. Recomendações e Plano de Ação do Personal Trainer', 19, y + 5.5);
  y += 13;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(22, 24, 28);
  const recWrapped = doc.splitTextToSize(
    current.recommendations || 'Sem recomendações adicionais registradas.',
    176
  );
  doc.text(recWrapped, 18, y);

  // Rodapé LGPD
  doc.setDrawColor(220, 225, 222);
  doc.line(16, 278, 194, 278);
  doc.setFontSize(7.5);
  doc.setTextColor(100, 108, 117);
  doc.text(
    `FOC Forma — Documento confidencial protegido pela LGPD (Lei 13.709/2018).${student.isDemo ? ' [REGISTRO DE DEMONSTRAÇÃO]' : ''}`,
    16,
    284
  );
  doc.text('Sem compartilhamento com terceiros.', 194, 284, { align: 'right' });

  return doc;
}

export function downloadAssessmentPdf(params: {
  student: Student;
  current: PhysicalAssessment;
  previous?: PhysicalAssessment;
  trainerName: string;
  trainerCref?: string;
}): void {
  const doc = buildAssessmentPdfDocument(params);
  const safeName = params.student.fullName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
  doc.save(`foc-forma-avaliacao-${safeName}-${params.current.assessedAt}.pdf`);
}
