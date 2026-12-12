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

function normName(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

/**
 * Remove repetidos da biblioteca (mesmo exercisedbId ou mesmo nome normalizado).
 * Prefere o do próprio personal, depois o que tem mídia. Não altera o banco.
 */
export function dedupeExercises(list: Exercise[], ownerId?: string): Exercise[] {
  const score = (e: Exercise) =>
    (ownerId && e.trainerId === ownerId ? 2 : 0) + (e.mediaUrl ? 1 : 0);
  const byKey = new Map<string, Exercise>();
  const order: string[] = [];
  const nameToKey = new Map<string, string>();
  for (const e of list) {
    const nk = normName(e.namePt);
    const key = (e.exercisedbId && `db:${e.exercisedbId}`) || nameToKey.get(nk) || `n:${nk}`;
    const existingKey = nameToKey.get(nk) ?? key;
    const k = byKey.has(key) ? key : existingKey;
    const cur = byKey.get(k);
    if (!cur) {
      byKey.set(k, e);
      order.push(k);
    } else if (score(e) > score(cur)) {
      byKey.set(k, e);
    }
    nameToKey.set(nk, k);
  }
  return order.map((k) => byKey.get(k)!);
}
