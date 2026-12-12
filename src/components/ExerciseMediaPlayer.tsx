import { Collapse } from './Motion';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Film, Gauge, ImageOff, Maximize2, Minimize2 } from 'lucide-react';
import type { Exercise } from '../types/domain';
import { ICON_STROKE } from './ui';
import { isVideoMedia, webpFor } from './exercises/exerciseMedia';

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
      className="border-t border-line bg-surface-subtle px-3.5 py-3 text-ink"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-ink">
          <Gauge className="h-3.5 w-3.5" aria-hidden="true" />
          {spec.tempoLabel} · {activePhase.name} ({secondInPhase}/{activePhase.seconds}s)
        </span>
        <span className="text-xs text-ink-secondary">{activePhase.cue}</span>
      </div>
      <div className="mt-2.5 grid grid-cols-3 gap-1.5">
        {spec.phases.map((phase, idx) => {
          const isCurrent = idx === activeIdx;
          return (
            <div
              key={phase.name}
              className={`rounded-control px-2 py-1.5 text-center text-[11px] transition-colors ${
                isCurrent
                  ? 'bg-brand-ink font-semibold text-white'
                  : 'bg-surface text-ink-secondary border border-line'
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
  fill = false,
}: {
  exercise: Exercise;
  compact?: boolean;
  /** Treino em foco: mídia maior (largura total) com toque para tela cheia. */
  large?: boolean;
  /** Ocupa a área disponível no visualizador de tela inteira. */
  fill?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);
  const [inView, setInView] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [showCadence, setShowCadence] = useState(false);
  const [paused, setPaused] = useState(false);
  const [slow, setSlow] = useState(false);
  const [nativeFs, setNativeFs] = useState(false);
  const [overlay, setOverlay] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    setFailed(false);
    setVideoFailed(false);
    setLoaded(false);
    setShowCadence(false);
    setSlow(false);
    setPaused(false);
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

  const mediaUrl = videoFailed ? exercise.fallbackMediaUrl : exercise.mediaUrl;
  const hasMedia = Boolean(mediaUrl) && !failed;
  const isVideo = hasMedia && !videoFailed && isVideoMedia(exercise);
  const webpSource = webpFor(mediaUrl);
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  const slowNetwork = connection?.saveData || /(^|-)2g$/.test(connection?.effectiveType ?? '');

  useEffect(() => {
    if (!rootRef.current || typeof IntersectionObserver === 'undefined') { setInView(true); return; }
    const observer = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), { rootMargin: '0px' });
    observer.observe(rootRef.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const sync = () => {
      if (inView && !document.hidden && !paused) void video.play()?.catch(() => {});
      else video.pause();
    };
    sync();
    document.addEventListener('visibilitychange', sync);
    return () => document.removeEventListener('visibilitychange', sync);
  }, [inView, exercise.mediaUrl, videoFailed, paused]);

  const heightClass = expanded || fill
    ? 'min-h-0 flex-1'
    : compact
      ? 'h-40'
      : large
        ? 'h-72 sm:h-96'
        : 'h-60 sm:h-72';

  return (
    <div
      ref={rootRef}
      className={`overflow-hidden border border-line bg-surface ${
        expanded || fill ? 'flex h-full flex-col bg-ink' : 'rounded-card shadow-card'
      } ${overlay ? 'fixed inset-0 z-50 rounded-none' : ''} ${nativeFs ? 'h-screen w-screen' : ''}`}
    >
      <div className={`relative flex items-center justify-center bg-surface ${heightClass}`}>
        {isVideo ? (
          <video
            ref={videoRef}
            src={inView ? mediaUrl : undefined}
            poster={exercise.posterUrl}
            autoPlay={inView && !paused}
            preload={slowNetwork ? "none" : "metadata"}
            aria-label={`Vídeo de execução: ${exercise.namePt}`}
            loop
            muted
            playsInline
            onLoadedMetadata={(e) => {
              e.currentTarget.playbackRate = slow ? 0.5 : 1;
            }}
            onError={() => { setVideoFailed(true); setLoaded(false); }}
            className="h-full w-full bg-ink object-contain"
          />
        ) : hasMedia && mediaUrl ? (
          <>
            {!loaded && (
              <div className="absolute inset-0 flex items-center justify-center bg-surface-subtle">
                <div className="foc-skeleton h-36 w-36" />
              </div>
            )}
            <picture className="flex h-full w-full items-center justify-center p-2">
              {webpSource && <source srcSet={webpSource} type="image/webp" />}
              <img
                src={mediaUrl}
                alt={`Animação de execução: ${exercise.namePt}`}
                onLoad={() => setLoaded(true)}
                onError={() => setFailed(true)}
                className={`max-h-full object-contain transition-opacity duration-[var(--motion-enter)] ${
                  large || expanded ? 'w-full' : 'max-w-[300px]'
                } ${loaded ? 'opacity-100' : 'opacity-0'}`}
              />
            </picture>
          </>
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-surface-subtle px-4 text-center text-ink-secondary">
            <ImageOff className="h-6 w-6 text-ink-muted" strokeWidth={ICON_STROKE} aria-hidden="true" />
            <p className="text-xs font-medium text-ink">
              Animação indisponível no momento
            </p>
            <p className="text-xs text-ink-secondary">
              Siga o passo a passo abaixo ou ative o guia de cadência.
            </p>
          </div>
        )}

        {isVideo && <button type="button" onClick={() => setPaused(value => !value)} aria-label={paused ? 'Reproduzir vídeo' : 'Pausar vídeo'} className="absolute left-2 top-2 z-10 min-h-11 rounded-control bg-ink/80 px-3 text-sm font-semibold text-white">{paused ? 'Reproduzir' : 'Pausar'}</button>}
        {/* Toque na mídia abre/fecha a tela cheia */}
        {!compact && !fill && hasMedia && (
          <button
            type="button"
            onClick={toggleExpand}
            aria-label={expanded ? 'Fechar tela cheia' : 'Ampliar animação em tela cheia'}
            className="absolute inset-0 z-0 cursor-zoom-in bg-transparent"
          />
        )}

        {!compact && !fill && hasMedia && (
          <span className="pointer-events-none absolute right-2 top-2 z-10 inline-flex h-8 w-8 items-center justify-center rounded-control bg-ink/80 text-canvas">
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
            className="absolute left-2 bottom-2 z-10 inline-flex overflow-hidden rounded-control bg-ink/80 text-xs font-medium"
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
                className={`min-h-11 px-3 transition-colors ${
                  slow === opt.value ? 'bg-brand text-ink' : 'text-canvas'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        )}

        {!compact && (
          <div className="pointer-events-none absolute inset-x-2 bottom-2 z-10 flex items-center justify-between gap-2">
            <span className={`${isVideo ? "invisible" : ""} inline-flex items-center gap-1 rounded-control bg-ink/80 px-2 py-1 text-xs text-canvas`}>
              <Film className="h-3 w-3 text-brand" aria-hidden="true" />
              {exercise.isCustomUpload
                ? 'Mídia do Personal'
                : webpSource
                  ? 'Animação HD (offline)'
                  : isVideo
                    ? 'Vídeo do exercício'
                    : 'Animação do exercício'}
            </span>

            <button
              type="button"
              onClick={() => setShowCadence((prev) => !prev)}
              aria-pressed={showCadence}
              className={`pointer-events-auto inline-flex min-h-11 items-center gap-1 rounded-control px-2.5 py-1 text-xs font-medium transition-colors ${
                showCadence
                  ? 'bg-brand text-ink'
                  : 'bg-ink/80 text-canvas hover:bg-ink'
              }`}
            >
              <Gauge className="h-3 w-3" aria-hidden="true" />
              {showCadence ? 'Ocultar cadência' : 'Ver cadência'}
            </button>
          </div>
        )}
      </div>

      {/* Guia de cadência acoplado SEM trocar a animação do exercício */}
      <Collapse open={Boolean(!compact && showCadence)}>{!compact && showCadence && (<CadenceBar pattern={exercise.animationPattern} />)}</Collapse>
    </div>
  );
}
