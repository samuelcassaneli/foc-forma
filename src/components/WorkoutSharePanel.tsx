import { useEffect, useRef, useState } from 'react';
import { Download, Share2, X } from 'lucide-react';
import {
  generateWorkoutSharePngBlob,
  renderWorkoutShareCanvas,
  type WorkoutShareSummary,
} from '../services/shareCardGenerator';
import { useToast } from './ToastProvider';
import { Button } from './ui';

export function WorkoutSharePanel({
  summary,
  dateIso,
  onClose,
}: {
  summary: WorkoutShareSummary;
  dateIso: string;
  onClose: () => void;
}) {
  const toast = useToast();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [showStudentName, setShowStudentName] = useState(summary.showStudentName);
  const [sharing, setSharing] = useState(false);

  const effectiveSummary: WorkoutShareSummary = {
    ...summary,
    showStudentName,
  };

  useEffect(() => {
    if (canvasRef.current) {
      renderWorkoutShareCanvas(canvasRef.current, effectiveSummary);
    }
  }, [effectiveSummary]);

  const fileName = `foc-forma-treino-${dateIso}.png`;

  const handleDownload = async () => {
    try {
      const blob = await generateWorkoutSharePngBlob(effectiveSummary);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      a.click();
      URL.revokeObjectURL(url);
      toast.success(
        'Imagem pronta!',
        'Resumo do treino salvo em PNG para postar no Status do WhatsApp ou Instagram.'
      );
    } catch (err) {
      toast.error(
        'Erro ao baixar imagem',
        err instanceof Error ? err.message : 'Tente novamente.'
      );
    }
  };

  const handleNativeShare = async () => {
    setSharing(true);
    try {
      const blob = await generateWorkoutSharePngBlob(effectiveSummary);
      const file = new File([blob], fileName, { type: 'image/png' });
      const nav = navigator as Navigator & {
        canShare?: (data: { files?: File[] }) => boolean;
      };

      if (typeof nav.share === 'function' && (!nav.canShare || nav.canShare({ files: [file] }))) {
        await nav.share({
          title: `FOC Forma — ${effectiveSummary.workoutTitle}`,
          text: `${effectiveSummary.workoutTitle} concluído no FOC Forma (${effectiveSummary.completedExercises}/${effectiveSummary.totalExercises} exercícios).`,
          files: [file],
        });
        toast.success('Compartilhamento aberto', 'Escolha WhatsApp, Instagram ou outro app.');
      } else {
        await handleDownload();
        toast.info(
          'Download realizado',
          'Este navegador não abre compartilhamento direto de arquivo. A imagem PNG foi baixada para você postar.'
        );
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }
      toast.error(
        'Não foi possível compartilhar',
        'Tente baixar a imagem PNG e enviar diretamente pelo WhatsApp ou Instagram.'
      );
    } finally {
      setSharing(false);
    }
  };

  return (
    <section className="rounded-xl border border-[#b7e6ec] bg-white p-5 space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold text-[#16181C]">
            Compartilhar resumo do treino
          </h2>
          <p className="text-xs text-[#4a5058]">
            Imagem em formato Stories / Status WhatsApp (1080×1920) gerada com seu treino de hoje.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar prévia de compartilhamento"
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[#4a5058] hover:bg-[#eef1f0]"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-12 md:items-center">
        <div className="flex justify-center md:col-span-5">
          <canvas
            ref={canvasRef}
            aria-label="Prévia da imagem do resumo do treino FOC Forma"
            className="w-full max-w-[240px] rounded-xl border border-[#dce1de] shadow-sm"
          />
        </div>

        <div className="space-y-4 md:col-span-7">
          <div className="rounded-lg bg-[#f7f8f7] p-4 text-xs text-[#4a5058] space-y-1.5 border border-[#eef1f0]">
            <p className="font-semibold text-[#16181C]">{effectiveSummary.workoutTitle}</p>
            <p>
              {effectiveSummary.completedExercises}/{effectiveSummary.totalExercises} exercícios ·{' '}
              {effectiveSummary.totalSets} séries ·{' '}
              {effectiveSummary.totalVolumeKg > 0
                ? `${effectiveSummary.totalVolumeKg.toLocaleString('pt-BR')} kg de volume`
                : 'Peso corporal'}
            </p>
            {effectiveSummary.highlightText && (
              <p className="font-medium text-[#0E7482]">
                Destaque: {effectiveSummary.highlightText}
              </p>
            )}
          </div>

          <label className="flex items-center gap-2.5 text-sm text-[#16181C]">
            <input
              type="checkbox"
              checked={showStudentName}
              onChange={(e) => setShowStudentName(e.target.checked)}
              className="h-4 w-4 accent-[#0E7482]"
            />
            Exibir meu nome no rodapé da imagem
          </label>

          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="primary"
              disabled={sharing}
              onClick={handleNativeShare}
              className="flex-1 min-w-[190px]"
            >
              <Share2 className="h-4 w-4" aria-hidden="true" />
              {sharing ? 'Preparando imagem...' : 'Compartilhar (WhatsApp / IG)'}
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={handleDownload}
              className="flex-1 min-w-[160px]"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              Baixar PNG
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}
