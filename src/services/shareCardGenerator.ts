export interface WorkoutShareSummary {
  workoutTitle: string;
  workoutSubtitle: string;
  dateLabel: string;
  durationMinutes: number;
  completedExercises: number;
  totalExercises: number;
  totalSets: number;
  totalVolumeKg: number;
  studentName?: string;
  showStudentName: boolean;
  highlightText?: string;
  exercises: Array<{
    name: string;
    detail: string;
    deltaLabel?: string;
  }>;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function truncateText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let out = text;
  while (out.length > 3 && ctx.measureText(`${out}...`).width > maxWidth) {
    out = out.slice(0, -1);
  }
  return `${out}...`;
}

/**
 * Gera imagem PNG 1080x1920 (formato 9:16 Status WhatsApp / Instagram Stories)
 * com a identidade visual FOC Forma (#16181C / #f7f8f7 / #35C8D8).
 */
export function renderWorkoutShareCanvas(
  canvas: HTMLCanvasElement,
  summary: WorkoutShareSummary
): void {
  const W = 1080;
  const H = 1920;
  canvas.width = W;
  canvas.height = H;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Fundo charcoal FOC Smart com grade geométrica discreta
  ctx.fillStyle = '#16181C';
  ctx.fillRect(0, 0, W, H);

  ctx.strokeStyle = 'rgba(247, 248, 247, 0.045)';
  ctx.lineWidth = 1;
  for (let x = 72; x < W; x += 72) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, H);
    ctx.stroke();
  }
  for (let y = 72; y < H; y += 72) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.stroke();
  }

  // Barra superior de acento FOC Smart
  ctx.fillStyle = '#35C8D8';
  ctx.fillRect(0, 0, W, 14);

  const pad = 80;

  // Logo geométrico FOC Forma
  drawRoundedRect(ctx, pad, 108, 76, 76, 18);
  ctx.fillStyle = '#20242B';
  ctx.fill();
  ctx.strokeStyle = '#323844';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Letra "F" geométrica
  ctx.fillStyle = '#f7f8f7';
  ctx.fillRect(pad + 20, 128, 36, 9);
  ctx.fillRect(pad + 20, 128, 10, 40);
  ctx.fillRect(pad + 20, 145, 26, 9);
  ctx.fillStyle = '#35C8D8';
  drawRoundedRect(ctx, pad + 44, 159, 13, 9, 2);
  ctx.fill();

  ctx.fillStyle = '#f7f8f7';
  ctx.font = '700 38px "Space Grotesk", Inter, sans-serif';
  ctx.fillText('FOC', pad + 98, 158);
  const focW = ctx.measureText('FOC ').width;
  ctx.fillStyle = '#35C8D8';
  ctx.fillText('Forma', pad + 98 + focW, 158);

  ctx.fillStyle = '#9ea6b2';
  ctx.font = '500 26px Inter, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(summary.dateLabel, W - pad, 156);
  ctx.textAlign = 'left';

  // Título do treino
  ctx.fillStyle = '#35C8D8';
  ctx.font = '600 26px Inter, sans-serif';
  ctx.fillText('TREINO CONCLUÍDO', pad, 290);

  ctx.fillStyle = '#f7f8f7';
  ctx.font = '700 66px "Space Grotesk", Inter, sans-serif';
  const mainTitle = truncateText(ctx, summary.workoutTitle, W - pad * 2);
  ctx.fillText(mainTitle, pad, 372);

  ctx.fillStyle = '#b8c0cc';
  ctx.font = '400 30px Inter, sans-serif';
  const subTitle = truncateText(ctx, summary.workoutSubtitle, W - pad * 2);
  ctx.fillText(subTitle, pad, 424);

  // Grade 2x2 de métricas principais (estilo Strava limpo)
  const metrics = [
    {
      label: 'DURAÇÃO',
      value: summary.durationMinutes > 0 ? `${summary.durationMinutes} min` : 'Concluído',
      accent: false,
    },
    {
      label: 'EXERCÍCIOS',
      value: `${summary.completedExercises}/${summary.totalExercises}`,
      accent: true,
    },
    {
      label: 'SÉRIES TOTAIS',
      value: `${summary.totalSets}`,
      accent: false,
    },
    {
      label: 'VOLUME MOVIDO',
      value:
        summary.totalVolumeKg > 0
          ? `${summary.totalVolumeKg.toLocaleString('pt-BR')} kg`
          : 'Peso corporal',
      accent: true,
    },
  ];

  const cardGap = 24;
  const cardW = (W - pad * 2 - cardGap) / 2;
  const cardH = 190;
  const gridTop = 490;

  metrics.forEach((m, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const x = pad + col * (cardW + cardGap);
    const y = gridTop + row * (cardH + cardGap);

    drawRoundedRect(ctx, x, y, cardW, cardH, 24);
    ctx.fillStyle = '#20242B';
    ctx.fill();
    ctx.strokeStyle = '#2E3440';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#9ea6b2';
    ctx.font = '600 22px Inter, sans-serif';
    ctx.fillText(m.label, x + 32, y + 58);

    ctx.fillStyle = m.accent ? '#35C8D8' : '#f7f8f7';
    ctx.font = '700 54px "Space Grotesk", Inter, sans-serif';
    ctx.fillText(truncateText(ctx, m.value, cardW - 64), x + 32, y + 138);
  });

  // Bloco de destaque de evolução (quando houve ganho de carga)
  let listTop = 944;
  if (summary.highlightText) {
    drawRoundedRect(ctx, pad, listTop, W - pad * 2, 128, 22);
    ctx.fillStyle = '#143339';
    ctx.fill();
    ctx.strokeStyle = '#35C8D8';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#35C8D8';
    ctx.font = '600 22px Inter, sans-serif';
    ctx.fillText('EVOLUÇÃO DO DIA', pad + 32, listTop + 46);

    ctx.fillStyle = '#f7f8f7';
    ctx.font = '700 32px "Space Grotesk", Inter, sans-serif';
    ctx.fillText(
      truncateText(ctx, summary.highlightText, W - pad * 2 - 64),
      pad + 32,
      listTop + 96
    );
    listTop += 168;
  }

  // Lista dos exercícios realizados
  ctx.fillStyle = '#9ea6b2';
  ctx.font = '600 24px Inter, sans-serif';
  ctx.fillText('EXERCÍCIOS REALIZADOS', pad, listTop + 22);

  const visibleExercises = summary.exercises.slice(0, 6);
  let rowY = listTop + 56;
  const rowH = 88;

  visibleExercises.forEach((ex, i) => {
    drawRoundedRect(ctx, pad, rowY, W - pad * 2, rowH, 16);
    ctx.fillStyle = '#1D2026';
    ctx.fill();

    // Índice
    ctx.fillStyle = '#35C8D8';
    ctx.font = '700 26px "Space Grotesk", Inter, sans-serif';
    ctx.fillText(String(i + 1).padStart(2, '0'), pad + 26, rowY + 54);

    // Nome
    ctx.fillStyle = '#f7f8f7';
    ctx.font = '600 27px Inter, sans-serif';
    ctx.fillText(truncateText(ctx, ex.name, 520), pad + 84, rowY + 54);

    // Detalhe + delta
    ctx.textAlign = 'right';
    ctx.fillStyle = ex.deltaLabel ? '#35C8D8' : '#c9cfd8';
    ctx.font = '600 24px Inter, sans-serif';
    const rightText = ex.deltaLabel ? `${ex.detail} · ${ex.deltaLabel}` : ex.detail;
    ctx.fillText(rightText, W - pad - 28, rowY + 54);
    ctx.textAlign = 'left';

    rowY += rowH + 14;
  });

  if (summary.exercises.length > 6) {
    ctx.fillStyle = '#9ea6b2';
    ctx.font = '500 24px Inter, sans-serif';
    ctx.fillText(
      `+ ${summary.exercises.length - 6} exercício(s) concluído(s)`,
      pad,
      rowY + 26
    );
  }

  // Rodapé institucional
  ctx.strokeStyle = '#2A2F3A';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(pad, H - 156);
  ctx.lineTo(W - pad, H - 156);
  ctx.stroke();

  if (summary.showStudentName && summary.studentName) {
    ctx.fillStyle = '#f7f8f7';
    ctx.font = '600 28px Inter, sans-serif';
    ctx.fillText(truncateText(ctx, summary.studentName, 480), pad, H - 92);
  } else {
    ctx.fillStyle = '#9ea6b2';
    ctx.font = '500 26px Inter, sans-serif';
    ctx.fillText('Treino registrado no FOC Forma', pad, H - 92);
  }

  ctx.textAlign = 'right';
  ctx.fillStyle = '#35C8D8';
  ctx.font = '600 26px Inter, sans-serif';
  ctx.fillText('focforma.focsmart.com.br', W - pad, H - 92);
  ctx.textAlign = 'left';
}

export async function generateWorkoutSharePngBlob(
  summary: WorkoutShareSummary
): Promise<Blob> {
  const canvas = document.createElement('canvas');
  renderWorkoutShareCanvas(canvas, summary);
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Não foi possível gerar a imagem do resumo do treino.'));
    }, 'image/png');
  });
}
