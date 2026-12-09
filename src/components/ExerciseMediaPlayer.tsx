import { useEffect, useState } from 'react';
import { Film, RefreshCw } from 'lucide-react';
import type { Exercise } from '../types/domain';

function BiomechanicalSvg({
  pattern,
  label,
}: {
  pattern: Exercise['animationPattern'];
  label: string;
}) {
  const pathConfig: Record<
    Exercise['animationPattern'],
    { caption: string; cx: number; cy1: number; cy2: number; barY1: number; barY2: number }
  > = {
    press: {
      caption: 'Fase excêntrica controlada -> empurrão estável',
      cx: 120,
      cy1: 112,
      cy2: 64,
      barY1: 108,
      barY2: 60,
    },
    squat: {
      caption: 'Desça com quadril para trás -> suba pelo meio do pé',
      cx: 120,
      cy1: 72,
      cy2: 126,
      barY1: 66,
      barY2: 120,
    },
    hinge: {
      caption: 'Coluna neutra -> controle de quadril e posterior',
      cx: 120,
      cy1: 82,
      cy2: 122,
      barY1: 96,
      barY2: 132,
    },
    pull: {
      caption: 'Depressão escapular -> conduza pelos cotovelos',
      cx: 120,
      cy1: 58,
      cy2: 108,
      barY1: 54,
      barY2: 104,
    },
    curl: {
      caption: 'Cotovelos fixos -> flexão e retorno controlado',
      cx: 120,
      cy1: 124,
      cy2: 76,
      barY1: 122,
      barY2: 74,
    },
    extension: {
      caption: 'Ombros encaixados -> extensão completa controlada',
      cx: 120,
      cy1: 78,
      cy2: 124,
      barY1: 74,
      barY2: 120,
    },
    core: {
      caption: 'Expiração ativa -> estabilização lombo-pélvica',
      cx: 120,
      cy1: 118,
      cy2: 86,
      barY1: 114,
      barY2: 82,
    },
    calf: {
      caption: 'Amplitude total -> pausa 1s no topo da elevação',
      cx: 120,
      cy1: 124,
      cy2: 86,
      barY1: 120,
      barY2: 82,
    },
  };

  const cfg = pathConfig[pattern];

  return (
    <div
      className="relative flex h-full w-full flex-col items-center justify-center bg-[#16181C] px-4 py-5 text-[#f7f8f7]"
      role="img"
      aria-label={`Animação esquemática de execução: ${label}`}
    >
      <svg viewBox="0 0 240 176" className="h-40 w-full max-w-[240px]">
        {/* Grade de referência */}
        <line x1="24" y1="146" x2="216" y2="146" stroke="#2c313b" strokeWidth="2" />
        <line
          x1="120"
          y1="30"
          x2="120"
          y2="146"
          stroke="#2c313b"
          strokeDasharray="4 4"
          strokeWidth="1.5"
        />
        {/* Arco guia da trajetória */}
        <line
          x1={cfg.cx}
          y1={cfg.cy1}
          x2={cfg.cx}
          y2={cfg.cy2}
          stroke="#35C8D8"
          strokeOpacity="0.35"
          strokeWidth="4"
          strokeLinecap="round"
        />
        {/* Barra / Eixo de carga animado */}
        <g>
          <line
            x1="68"
            x2="172"
            y1={cfg.barY1}
            y2={cfg.barY1}
            stroke="#f7f8f7"
            strokeWidth="4"
            strokeLinecap="round"
          >
            <animate
              attributeName="y1"
              values={`${cfg.barY1};${cfg.barY2};${cfg.barY1}`}
              dur="2.6s"
              repeatCount="indefinite"
            />
            <animate
              attributeName="y2"
              values={`${cfg.barY1};${cfg.barY2};${cfg.barY1}`}
              dur="2.6s"
              repeatCount="indefinite"
            />
          </line>
          <rect x="58" y={cfg.barY1 - 12} width="10" height="24" rx="3" fill="#35C8D8">
            <animate
              attributeName="y"
              values={`${cfg.barY1 - 12};${cfg.barY2 - 12};${cfg.barY1 - 12}`}
              dur="2.6s"
              repeatCount="indefinite"
            />
          </rect>
          <rect x="172" y={cfg.barY1 - 12} width="10" height="24" rx="3" fill="#35C8D8">
            <animate
              attributeName="y"
              values={`${cfg.barY1 - 12};${cfg.barY2 - 12};${cfg.barY1 - 12}`}
              dur="2.6s"
              repeatCount="indefinite"
            />
          </rect>
          <circle cx={cfg.cx} cy={cfg.cy1} r="8" fill="#35C8D8">
            <animate
              attributeName="cy"
              values={`${cfg.cy1};${cfg.cy2};${cfg.cy1}`}
              dur="2.6s"
              repeatCount="indefinite"
            />
          </circle>
        </g>
      </svg>
      <p className="mt-1 text-center text-xs font-medium text-[#35C8D8]">{cfg.caption}</p>
      <p className="mt-0.5 text-[11px] text-[#9ea6b2]">Guia de cadência offline (2-1-2)</p>
    </div>
  );
}

export function ExerciseMediaPlayer({
  exercise,
  compact = false,
}: {
  exercise: Exercise;
  compact?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [forceSchematic, setForceSchematic] = useState(false);

  useEffect(() => {
    setFailed(false);
    setLoaded(false);
    setForceSchematic(false);
  }, [exercise.id, exercise.mediaUrl]);

  const tryMedia = Boolean(exercise.mediaUrl) && !failed && !forceSchematic;
  const showMediaLayer = tryMedia && (exercise.mediaType === 'video' || loaded);

  return (
    <div
      className={`relative overflow-hidden rounded-lg border border-[#dce1de] bg-[#16181C] ${
        compact ? 'h-36' : 'h-60 sm:h-72'
      }`}
    >
      {/* Fallback animado offline sempre presente até o GIF/vídeo concluir carregamento */}
      {!showMediaLayer && (
        <BiomechanicalSvg pattern={exercise.animationPattern} label={exercise.namePt} />
      )}

      {tryMedia && exercise.mediaType === 'video' ? (
        <video
          src={exercise.mediaUrl}
          autoPlay
          loop
          muted
          playsInline
          onError={() => setFailed(true)}
          className="h-full w-full object-contain bg-[#16181C]"
        />
      ) : tryMedia && exercise.mediaUrl ? (
        <img
          src={exercise.mediaUrl}
          alt={`Animação de execução: ${exercise.namePt}`}
          onLoad={() => setLoaded(true)}
          onError={() => setFailed(true)}
          className={`h-full w-full object-contain bg-white transition-opacity duration-200 ${
            loaded ? 'opacity-100' : 'sr-only'
          }`}
        />
      ) : null}

      {!compact && (
        <div className="absolute inset-x-2 bottom-2 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1 rounded bg-[#16181C]/90 px-2 py-1 text-[11px] text-[#f7f8f7]">
            <Film className="h-3 w-3 text-[#35C8D8]" aria-hidden="true" />
            {exercise.isCustomUpload
              ? 'Mídia do Personal'
              : showMediaLayer
                ? exercise.mediaUrl?.startsWith('/exercises/')
                  ? 'Animação vendored (offline)'
                  : exercise.mediaUrl?.includes('supabase.co/storage')
                    ? 'Animação Supabase Storage'
                    : 'Animação ExerciseDB'
                : 'Guia de Cadência'}
          </span>

          {exercise.mediaUrl && !failed && loaded && (
            <button
              type="button"
              onClick={() => setForceSchematic((prev) => !prev)}
              className="inline-flex items-center gap-1 rounded bg-[#16181C]/90 px-2 py-1 text-[11px] text-[#35C8D8] hover:bg-[#16181C]"
            >
              <RefreshCw className="h-3 w-3" aria-hidden="true" />
              {forceSchematic ? 'Ver GIF' : 'Ver cadência'}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
