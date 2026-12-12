import { env } from './env.ts';

export function isEmailConfigured(): boolean {
  return Boolean(env('RESEND_API_KEY'));
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export interface EmailLayoutInput {
  title: string;
  /** Parágrafos já escapados (podem conter <strong>). */
  paragraphs: string[];
  /** HTML confiável montado no servidor; escapar todo conteúdo do banco. */
  contentHtml?: string;
  ctaLabel?: string;
  ctaUrl?: string;
  footnote?: string;
  preheader?: string;
}

/** HTML simples, compatível com clientes de e-mail (tabelas + estilos inline), paleta FOC Smart. */
export function emailLayout(input: EmailLayoutInput): string {
  const preheader = input.preheader || input.title;
  const paragraphs = input.paragraphs
    .map(
      (p) =>
        `<p style="margin:0 0 16px 0;font-family:'Inter',Arial,sans-serif;font-size:15px;line-height:1.6;color:#16181C;">${p}</p>`
    )
    .join('');
  const cta =
    input.ctaLabel && input.ctaUrl
      ? `<table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:8px 0 24px 0;"><tr><td style="border-radius:8px;background:#16181C;">
<a href="${escapeHtml(input.ctaUrl)}" target="_blank" rel="noopener" style="display:inline-block;padding:14px 24px;font-family:'Inter',Arial,sans-serif;font-size:15px;font-weight:600;color:#f7f8f7;text-decoration:none;border-radius:8px;min-height:44px;box-sizing:border-box;line-height:1.4;">${escapeHtml(input.ctaLabel)}</a>
</td></tr></table>
<p style="margin:0 0 16px 0;font-family:'Inter',Arial,sans-serif;font-size:12px;line-height:1.5;color:#5b6068;"><strong style="color:#16181C;">Ou copie o endereço:</strong><br><span style="color:#0E7482;word-break:break-all;">${escapeHtml(input.ctaUrl)}</span></p>`
      : '';
  const footnote = input.footnote
    ? `<p style="margin:16px 0 0 0;font-family:'Inter',Arial,sans-serif;font-size:12px;line-height:1.5;color:#5b6068;">${input.footnote}</p>`
    : '';

  return `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(input.title)}</title><style>body{margin:0;padding:0;background:#f7f8f7;font-family:'Inter',Arial,sans-serif;}.preheader{display:none !important;visibility:hidden;mso-hide:all;font-size:1px;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;}</style></head>
<body style="margin:0;padding:0;background:#f7f8f7;">
<div class="preheader" style="display:none !important;visibility:hidden;mso-hide:all;font-size:1px;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;">${escapeHtml(preheader)}</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#f7f8f7;padding:24px 12px;">
<tr><td align="center">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:560px;background:#ffffff;border-radius:14px;border:1px solid #dce1de;">
<tr><td style="padding:22px 28px;border-bottom:3px solid #35C8D8;">
<span style="font-family:'Space Grotesk','Inter',Arial,sans-serif;font-size:20px;font-weight:700;color:#16181C;letter-spacing:-0.2px;">FOC Forma</span>
</td></tr>
<tr><td style="padding:28px;">
<h1 style="margin:0 0 18px 0;font-family:'Space Grotesk','Inter',Arial,sans-serif;font-size:22px;font-weight:700;line-height:1.3;color:#16181C;">${escapeHtml(input.title)}</h1>
${paragraphs}
${input.contentHtml || ''}
${cta}
${footnote}
</td></tr>
<tr><td style="padding:18px 28px;background:#16181C;border-radius:0 0 14px 14px;">
<p style="margin:0 0 8px 0;font-family:'Inter',Arial,sans-serif;font-size:12px;line-height:1.5;color:#c9cdd1;">FOC Forma · by FOC Smart</p>
<p style="margin:8px 0 0 0;font-family:'Inter',Arial,sans-serif;font-size:12px;line-height:1.5;color:#a3a9af;">Se você não esperava este e-mail, pode ignorá-lo. Nunca pedimos senha nem dados de cartão por e-mail.</p>
</td></tr>
</table>
</td></tr></table>
</body></html>`;
}

export interface SendEmailResult {
  sent: boolean;
  skipped?: boolean;
  id?: string;
  error?: string;
}

/** Envia e-mail via Resend. Se RESEND_API_KEY ausente, não envia (skipped). */
export async function sendEmail(to: string, subject: string, html: string, attachments?: Array<{ filename: string; content: string }>): Promise<SendEmailResult> {
  const apiKey = env('RESEND_API_KEY');
  if (!apiKey) return { sent: false, skipped: true };
  const from = env('BILLING_FROM_EMAIL') || 'FOC Forma <nao-responda@focsmart.com.br>';

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ from, to: [to], subject, html, ...(attachments?.length ? { attachments } : {}) }),
    });
    const data = (await res.json().catch(() => ({}))) as { id?: string; message?: string; name?: string };
    if (!res.ok) {
      return { sent: false, error: `resend_${res.status}:${data?.name ?? data?.message ?? 'erro'}` };
    }
    return { sent: true, id: data?.id };
  } catch (err) {
    return { sent: false, error: err instanceof Error ? err.message : 'erro_envio' };
  }
}
