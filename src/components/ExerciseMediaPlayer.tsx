import { useCallback, useEffect, useRef, useState } from 'react';
import { Film, Gauge, ImageOff, Maximize2, Minimize2 } from 'lucide-react';
import type { Exercise } from '../types/domain';

interface CadenceSpec {
  tempoLabel: string;
  phases: Array<{
    name: string;
    seconds: number;
    cue: string;
  }>;
}

const CADENCE_BY_PATTERN: Record<Exercise['animationPattern'], CadenceSpec> = {
  press: {
    tempoLabel: 'Cadência 3-1-1',
    phases: [
      { name: 'Excêntrica', seconds: 3, cue: 'Desça controlando o movimento (inspire)' },
      { name: 'Pausa', seconds: 1, cue: 'Estabilize escápulas sem quicar' },
      { name: 'Concêntrica', seconds: 1, cue: 'Empurre firme mantendo o eixo (expire)' },
    ],
  },
  squat: {
    tempoLabel: 'Cadência 3-1-1',
    phases: [
      { name: 'Descida', seconds: 3, cue: 'Desça controlando joelhos e quadril (inspire)' },
      { name: 'Pausa', seconds: 1, cue: 'Mantenha coluna neutra no fundo' },
      { name: 'Subida', seconds: 1, cue: 'Empurre pelo meio do pé (expire)' },
    ],
  },
  hinge: {
    tempoLabel: 'Cadência 3-1-1',
    phases: [
      { name: 'Retorno', seconds: 3, cue: 'Alongue sob tensão controlada (inspire)' },
      { name: 'Pico', seconds: 1, cue: 'Sustente a contração máxima' },
      { name: 'Contração', seconds: 1, cue: 'Execute mantendo quadril estável (expire)' },
    ],
  },
  pull: {
    tempoLabel: 'Cadência 2-1-2',
    phases: [
      { name: 'Puxada', seconds: 2, cue: 'Deprima escápulas e conduza pelos cotovelos' },
      { name: 'Pico', seconds: 1, cue: 'Sustente o pico de contração nas costas' },
      { name: 'Retorno', seconds: 2, cue: 'Estenda controladamente sem soltar os ombros' },
    ],
  },
  curl: {
    tempoLabel: 'Cadência 2-1-3',
    phases: [
      { name: 'Subida', seconds: 2, cue: 'Flexione com cotovelos fixos ao tronco' },
      { name: 'Pico', seconds: 1, cue: 'Contraia o bíceps sem elevar ombros' },
      { name: 'Descida', seconds: 3, cue: 'Desça devagar resistindo à carga' },
    ],
  },
  extension: {
    tempoLabel: 'Cadência 2-1-2',
    phases: [
      { name: 'Descida', seconds: 2, cue: 'Flexione controladamente mantendo ombros baixos' },
      { name: 'Pausa', seconds: 1, cue: 'Controle a amplitude articular' },
      { name: 'Extensão', seconds: 2, cue: 'Estenda ativando o tríceps (expire)' },
    ],
  },
  core: {
    tempoLabel: 'Cadência 2-2-2',
    phases: [
      { name: 'Contração', seconds: 2, cue: 'Expire ativando o abdômen sem impulso' },
      { name: 'Isometria', seconds: 2, cue: 'Sustente o controle lombo-pélvico' },
      { name: 'Retorno', seconds: 2, cue: 'Retorne devagar sem arquear a lombar' },
    ],
  },
  calf: {
    tempoLabel: 'Cadência 2-2-2',
    phases: [
      { name: 'Subida', seconds: 2, cue: 'Eleve o calcanhar na amplitude máxima' },
      { name: 'Pausa', seconds: 2, cue: 'Segure no topo sem balançar' },
      { name: 'Descida', seconds: 2, cue: 'Alongue totalmente sem quicar no fundo' },
    ],
  },
};

function CadenceBar({ pattern }: { pattern: Exercise['animationPattern'] }) {
  const spec = CADENCE_BY_PATTERN[pattern];
  const totalSeconds = spec.phases.reduce((acc, p) => acc + p.seconds, 0);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const id = window.setInterval(() => {
      setTick((prev) => (prev + 1) % totalSeconds);
    }, 1000);
    return () => window.clearInterval(id);
  }, [totalSeconds]);

  // Determina qual fase está ativa no segundo atual
  let acc = 0;
  let activeIdx = 0;
  let secondInPhase = 1;
  for (let i = 0; i < spec.phases.length; i++) {
    const end = acc + spec.phases[i].seconds;
    if (tick < end) {
      activeIdx = i;
      secondInPhase = tick - acc + 1;
      break;
    }
    acc = end;
  }

  const activePhase = spec.phases[activeIdx];

  return (
    <div
      className="border-t border-[#272b33] bg-[#16181C] px-3.5 py-3 text-[#f7f8f7]"
      aria-live="polite"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#35C8D8]">
          <Gauge className="h-3.5 w-3.5" aria-hidden="true" />
          {spec.tempoLabel} · {activePhase.name} ({secondInPhase}/{activePhase.seconds}s)
        </span>
        <span className="text-xs text-[#c9cfd8]">{activePhase.cue}</span>
      </div>
      <div className="mt-2.5 grid grid-cols-3 gap-1.5">
        {spec.phases.map((phase, idx) => {
          const isCurrent = idx === activeIdx;
          return (
            <div
              key={phase.name}
              className={`rounded-md px-2 py-1.5 text-center text-[11px] transition-colors ${
                isCurrent
                  ? 'bg-[#35C8D8] font-semibold text-[#16181C]'
                  : 'bg-[#232831] text-[#9ea6b2]'
              }`}
            >
              {phase.name} · {phase.seconds}s
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function ExerciseMediaPlayer({
  exercise,
  compact = false,
  large = false,
}: {
  exercise: Exercise;
  compact?: boolean;
  /** Treino em foco: mídia maior (largura total) com toque para tela cheia. */
  large?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [showCadence, setShowCadence] = useState(false);
  const [slow, setSlow] = useState(false);
  const [nativeFs, setNativeFs] = useState(false);
  const [overlay, setOverlay] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    setFailed(false);
    setLoaded(false);
    setShowCadence(false);
    setSlow(false);
    setOverlay(false);
  }, [exercise.id, exercise.mediaUrl]);

  // Velocidade só existe para vídeo (GIF/WebP animado não tem playbackRate)
  useEffect(() => {
    if (videoRef.current) videoRef.current.playbackRate = slow ? 0.5 : 1;
  }, [slow]);

  useEffect(() => {
    const onChange = () => setNativeFs(document.fullscreenElement === rootRef.current);
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  useEffect(() => {
    if (!overlay) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOverlay(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [overlay]);

  const expanded = nativeFs || overlay;

  const toggleExpand = useCallback(async () => {
    if (nativeFs) {
      try {
        await document.exitFullscreen();
      } catch {
        /* ignora */
      }
      return;
    }
    if (overlay) {
      setOverlay(false);
      return;
    }
    const el = rootRef.current;
    if (el && typeof el.requestFullscreen === 'function') {
      try {
        await el.requestFullscreen();
        return;
      } catch {
        /* cai no overlay */
      }
    }
    setOverlay(true);
  }, [nativeFs, overlay]);

  const hasMedia = Boolean(exercise.mediaUrl) && !failed;
  const isVideo = hasMedia && exercise.mediaType === 'video';
  const webpSource =
    exercise.mediaUrl &&
    exercise.mediaUrl.startsWith('/exercises/') &&
    exercise.mediaUrl.endsWith('.gif')
      ? exercise.mediaUrl.replace(/\.gif$/, '.webp')
      : null;

  const heightClass = expanded
    ? 'min-h-0 flex-1'
    : compact
      ? 'h-40'
      : large
        ? 'h-72 sm:h-96'
        : 'h-60 sm:h-72';

  return (
    <div
      ref={rootRef}
      className={`overflow-hidden border border-[#dce1de] bg-white ${
        expanded ? 'flex flex-col bg-[#16181C]' : 'rounded-2xl shadow-[var(--shadow-card)]'
      } ${overlay ? 'fixed inset-0 z-50 rounded-none' : ''} ${nativeFs ? 'h-screen w-screen' : ''}`}
    >
      <div className={`relative flex items-center justify-center bg-white ${heightClass}`}>
        {isVideo ? (
          <video
            ref={videoRef}
            src={exercise.mediaUrl}
            autoPlay
            loop
            muted
            playsInline
            onLoadedMetadata={(e) => {
              e.currentTarget.playbackRate = slow ? 0.5 : 1;
            }}
            onError={() => setFailed(true)}
            className="h-full w-full bg-[#16181C] object-contain"
          />
        ) : hasMedia && exercise.mediaUrl ? (
          <>
            {!loaded && (
              <div className="absolute inset-0 flex items-center justify-center bg-[#f7f8f7]">
                <div className="h-36 w-36 animate-pulse rounded-xl bg-[#e4e8e6]" />
              </div>
            )}
            <picture className="flex h-full w-full items-center justify-center p-2">
              {webpSource && <source srcSet={webpSource} type="image/webp" />}
              <img
                src={exercise.mediaUrl}
                alt={`Animação de execução: ${exercise.namePt}`}
                onLoad={() => setLoaded(true)}
                onError={() => setFailed(true)}
                className={`max-h-full object-contain transition-opacity duration-200 ${
                  large || expanded ? 'w-full' : 'max-w-[300px]'
                } ${loaded ? 'opacity-100' : 'opacity-0'}`}
              />
            </picture>
          </>
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-[#f7f8f7] px-4 text-center text-[#4a5058]">
            <ImageOff className="h-6 w-6 text-[#646c75]" aria-hidden="true" />
            <p className="text-xs font-medium text-[#16181C]">
              Animação indisponível no momento
            </p>
            <p className="text-[11px] text-[#4a5058]">
              Siga o passo a passo abaixo ou ative o guia de cadência.
            </p>
          </div>
        )}

        {/* Toque na mídia abre/fecha a tela cheia */}
        {!compact && hasMedia && (
          <button
            type="button"
            onClick={toggleExpand}
            aria-label={expanded ? 'Fechar tela cheia' : 'Ampliar animação em tela cheia'}
            className="absolute inset-0 z-0 cursor-zoom-in bg-transparent"
          />
        )}

        {!compact && hasMedia && (
          <span className="pointer-events-none absolute right-2 top-2 z-10 inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#16181C]/90 text-[#35C8D8]">
            {expanded ? (
              <Minimize2 className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Maximize2 className="h-4 w-4" aria-hidden="true" />
            )}
          </span>
        )}

        {isVideo && !compact && (
          <div
            role="group"
            aria-label="Velocidade da animação"
            className="absolute left-2 top-2 z-10 inline-flex overflow-hidden rounded-lg bg-[#16181C]/90 text-[11px] font-medium"
          >
            {[
              { label: 'Lento', value: true },
              { label: 'Normal', value: false },
            ].map((opt) => (
              <button
                key={opt.label}
                type="button"
                aria-pressed={slow === opt.value}
                onClick={() => setSlow(opt.value)}
                className={`min-h-8 px-3 transition-colors ${
                  slow === opt.value ? 'bg-[#35C8D8] text-[#16181C]' : 'text-[#35C8D8]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        )}

        {!compact && (
          <div className="pointer-events-none absolute inset-x-2 bottom-2 z-10 flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1 rounded-lg bg-[#16181C]/90 px-2 py-1 text-[11px] text-[#f7f8f7]">
              <Film className="h-3 w-3 text-[#35C8D8]" aria-hidden="true" />
              {exercise.isCustomUpload
                ? 'Mídia do Personal'
                : webpSource
                  ? 'Animação HD (offline)'
                  : exercise.mediaUrl?.includes('supabase.co/storage')
                    ? 'Supabase Storage'
                    : 'Animação do exercício'}
            </span>

            <button
              type="button"
              onClick={() => setShowCadence((prev) => !prev)}
              aria-pressed={showCadence}
              className={`pointer-events-auto inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-medium transition-colors ${
                showCadence
                  ? 'bg-[#35C8D8] text-[#16181C]'
                  : 'bg-[#16181C]/90 text-[#35C8D8] hover:bg-[#16181C]'
              }`}
            >
              <Gauge className="h-3 w-3" aria-hidden="true" />
              {showCadence ? 'Ocultar cadência' : 'Ver cadência'}
            </button>
          </div>
        )}
      </div>

      {/* Guia de cadência acoplado SEM trocar a animação do exercício */}
      {!compact && showCadence && <CadenceBar pattern={exercise.animationPattern} />}
    </div>
  );
}
