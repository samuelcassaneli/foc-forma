import type { Exercise } from '../../types/domain';

/** Vídeo real (mp4/webm) pelo tipo cadastrado ou pela extensão da URL. */
export function isVideoMedia(ex: Pick<Exercise, 'mediaUrl' | 'mediaType'>): boolean {
  if (!ex.mediaUrl) return false;
  if (ex.mediaType === 'video') return true;
  return /\.(mp4|webm|mov|m4v)(\?|#|$)/i.test(ex.mediaUrl);
}

/** WebP animado vendored ao lado do GIF (somente mídia local /exercises/). */
export function webpFor(url?: string): string | null {
  return url && url.startsWith('/exercises/') && url.endsWith('.gif')
    ? url.replace(/\.gif$/, '.webp')
    : null;
}
