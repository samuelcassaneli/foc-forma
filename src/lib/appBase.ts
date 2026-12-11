/**
 * Base path do PWA FOC Forma.
 *
 * Arquitetura oficial (09/dez/2026):
 * - Raiz (`focforma.focsmart.com.br/`): Landing Page de vendas e assinatura (`/assinar`).
 * - App PWA (`focforma.focsmart.com.br/app`): Aplicativo completo (login, personal, aluno, admin,
 *   convites e diretório de personais), com manifest `start_url: '/app'` e `scope: '/app'`.
 */
export const APP_BASE_PATH = '/app';

/** Constrói caminho dentro do app PWA sob `/app`. */
export function appPath(route: string): string {
  const cleanRoute = route.startsWith('/') ? route : `/${route}`;
  if (cleanRoute === APP_BASE_PATH || cleanRoute.startsWith(`${APP_BASE_PATH}/`)) {
    return cleanRoute;
  }
  return `${APP_BASE_PATH}${cleanRoute}`;
}

/** Constrói URL absoluta dentro do app PWA (`/app/...`) para convites, links e redirects. */
export function appAbsoluteUrl(route: string): string {
  const origin =
    typeof window !== 'undefined' ? window.location.origin : 'https://focforma.focsmart.com.br';
  return `${origin}${appPath(route)}`;
}

/** Destino de retorno aceito em ?voltar= : só o perfil público /app/p/<slug> (nada externo). */
export function safeReturnPath(raw: string | null | undefined): string | null {
  const value = raw ?? '';
  return /^\/app\/p\/[a-z0-9-]+$/i.test(value) ? value : null;
}
