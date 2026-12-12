import { useState } from 'react';
import { Dumbbell, Play } from 'lucide-react';
import type { Exercise } from '../../types/domain';
import { ICON_STROKE } from '../ui';
import { isVideoMedia, webpFor } from './exerciseMedia';

/** Miniatura da mídia real: 1º quadro do vídeo, imagem/GIF/WebP ou placeholder elegante. */
export function ExerciseThumb({ exercise }: { exercise: Exercise }) {
  const [failed, setFailed] = useState(false);
  const url = exercise.mediaUrl;
  const hasMedia = Boolean(url) && !failed;
  const video = hasMedia && isVideoMedia(exercise);
  const webp = webpFor(url);

  return (
    <div className="relative aspect-[4/3] w-full overflow-hidden bg-surface-subtle">
      {video && exercise.posterUrl ? (
        <img src={exercise.posterUrl} alt="" loading="lazy" onError={() => setFailed(true)} className="h-full w-full object-contain" />
      ) : video ? (
        <video
          src={`${url}#t=0.1`}
          muted
          playsInline
          preload="metadata"
          aria-hidden="true"
          tabIndex={-1}
          onError={() => setFailed(true)}
          className="h-full w-full object-cover"
        />
      ) : hasMedia && url ? (
        <picture>
          {webp && <source srcSet={webp} type="image/webp" />}
          <img
            src={url}
            alt=""
            loading="lazy"
            onError={() => setFailed(true)}
            className="h-full w-full object-contain p-2"
          />
        </picture>
      ) : (
        <div
          data-testid="exercise-thumb-placeholder"
          className="flex h-full w-full flex-col items-center justify-center gap-1.5 text-ink-muted"
        >
          <Dumbbell className="h-6 w-6" strokeWidth={ICON_STROKE} aria-hidden="true" />
          <span className="text-xs font-medium">{exercise.muscleGroup}</span>
        </div>
      )}
      {hasMedia && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-2 right-2 inline-flex h-7 w-7 items-center justify-center rounded-full bg-ink/70 text-canvas"
        >
          <Play className="h-3.5 w-3.5 fill-current" strokeWidth={ICON_STROKE} />
        </span>
      )}
    </div>
  );
}
