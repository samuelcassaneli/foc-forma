/**
 * Cache offline do FOC Forma (localStorage, por usuário): o essencial para o aluno treinar sem
 * rede (perfil, ficha, exercícios, check-ins, assinatura) + fila de check-ins feitos offline.
 * Limpo no logout para não deixar dados de saúde em aparelho compartilhado.
 */
const PREFIX = 'foc_offline:';
const MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

function storage(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function isBrowserOnline(): boolean {
  return typeof navigator === 'undefined' ? true : navigator.onLine !== false;
}

/** Falha de rede (sem conexão / DNS / timeout), não erro de permissão ou de dados. */
export function isNetworkError(err: unknown): boolean {
  if (!isBrowserOnline()) return true;
  if (!err) return false;
  const e = err as { name?: string; message?: string; status?: number };
  if (e.name === 'AuthRetryableFetchError') return true;
  return /failed to fetch|networkerror|network request failed|load failed|fetch failed|err_internet_disconnected|err_network/i.test(
    e.message ?? String(err)
  );
}

export class OfflineError extends Error {
  constructor() {
    super('Sem conexão com a internet.');
    this.name = 'OfflineError';
  }
}

export function cacheGet<T>(userId: string, key: string, maxAgeMs: number = MAX_AGE_MS): T | null {
  const raw = storage()?.getItem(`${PREFIX}${userId}:${key}`);
  if (!raw) return null;
  try {
    const entry = JSON.parse(raw) as { v: T; at?: number };
    // Expira em 30 dias: dado velho demais não deve ficar no aparelho
    if (!entry.at || Date.now() - entry.at > maxAgeMs) {
      storage()?.removeItem(`${PREFIX}${userId}:${key}`);
      return null;
    }
    return entry.v;
  } catch {
    return null;
  }
}

/** Grava no cache. Devolve false se não deu (cota cheia / armazenamento bloqueado). */
export function cacheSet<T>(userId: string, key: string, value: T): boolean {
  const store = storage();
  if (!store) return false;
  try {
    store.setItem(`${PREFIX}${userId}:${key}`, JSON.stringify({ v: value, at: Date.now() }));
    return true;
  } catch {
    return false;
  }
}

/** Fila de check-ins feitos sem rede (não é cache: são dados do aluno ainda não enviados). */
export const CHECKIN_QUEUE_KEY = 'checkin-queue';

/**
 * Remove o cache offline. Só o logout explícito apaga também a fila de check-ins; quando a
 * sessão cai sozinha (token revogado/expirado), a fila fica para ser enviada no próximo login.
 */
export function clearOfflineCache(options: { keepCheckinQueue?: boolean } = {}): void {
  const s = storage();
  if (!s) return;
  const keys: string[] = [];
  for (let i = 0; i < s.length; i++) {
    const k = s.key(i);
    if (!k?.startsWith(PREFIX)) continue;
    if (options.keepCheckinQueue && k.endsWith(`:${CHECKIN_QUEUE_KEY}`)) continue;
    keys.push(k);
  }
  keys.forEach((k) => s.removeItem(k));
}

/**
 * Usuário da sessão salva pelo Supabase Auth no localStorage (sb-<ref>-auth-token), lido sem
 * rede. Usado quando o access token venceu offline e o client não consegue renovar.
 */
export function readStoredAuthUser(): {
  id: string;
  email?: string;
  user_metadata?: Record<string, unknown>;
} | null {
  const s = storage();
  if (!s) return null;
  for (let i = 0; i < s.length; i++) {
    const k = s.key(i);
    if (!k || !/^sb-.+-auth-token$/.test(k)) continue;
    try {
      const parsed = JSON.parse(s.getItem(k) || 'null');
      const user = parsed?.user ?? parsed?.currentSession?.user;
      if (user?.id) return user;
    } catch {
      // ignora
    }
  }
  return null;
}
