// Comparação e máscara de e-mail para o checkout do Mercado Pago (sem dependência do Deno).

/**
 * Identidade de e-mail para comparar pagador e recebedor: minúsculas, sem o sufixo +tag e,
 * no Gmail, sem pontos (o Gmail entrega a.b+x@gmail.com na mesma caixa de ab@gmail.com).
 */
export function emailIdentity(email: string | null | undefined): string {
  const clean = (email ?? '').trim().toLowerCase();
  const at = clean.lastIndexOf('@');
  if (at <= 0) return clean;
  let local = clean.slice(0, at).split('+')[0];
  let domain = clean.slice(at + 1);
  if (domain === 'googlemail.com') domain = 'gmail.com';
  if (domain === 'gmail.com') local = local.replace(/\./g, '');
  return `${local}@${domain}`;
}

export function isSameEmailIdentity(a: string | null | undefined, b: string | null | undefined): boolean {
  const x = emailIdentity(a);
  return Boolean(x) && x === emailIdentity(b);
}

/** E-mail mascarado para log (ab***@gmail.com). */
export function maskEmail(email: string | null | undefined): string {
  const clean = (email ?? '').trim();
  const at = clean.lastIndexOf('@');
  if (at <= 0) return '***';
  return `${clean.slice(0, Math.min(2, at))}***${clean.slice(at)}`;
}
