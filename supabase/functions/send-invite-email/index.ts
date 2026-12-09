// FOC Forma — Edge Function: send-invite-email
// Envia o e-mail de convite do aluno (somente personal autenticado e dono do aluno).
// Body (enviado por dataService.sendStudentActivationEmail):
//   { email: string, fullName?: string, inviteUrl?: string, inviteToken?: string, studentId?: string }
// O link do e-mail é SEMPRE montado no servidor a partir do invite_token do banco
// (o inviteUrl do cliente só é usado para extrair o token; nunca é enviado como veio).
// Respostas:
//   200 { sent: true, id? }
//   200 { sent: false, reason: 'email_not_configured' }  (Resend não configurado; ver nota no relatório)
//   401 { sent: false, reason: 'nao_autenticado' } | 403 { sent: false, reason: 'somente_personal' }
//   404 { sent: false, reason: 'aluno_nao_encontrado' } | 400 { sent: false, reason: 'dados_invalidos' }
//   502 { sent: false, reason: 'falha_envio' }
import { json, preflight } from '../_shared/cors.ts';
import { appUrl } from '../_shared/env.ts';
import { getAdminClient, getAuthedProfile, logActivity } from '../_shared/supabase.ts';
import { emailLayout, escapeHtml, isEmailConfigured, sendEmail } from '../_shared/email.ts';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const TOKEN_RE = /^[A-Za-z0-9_-]{8,128}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface StudentRow {
  id: string;
  full_name: string;
  email: string;
  invite_token: string | null;
  invite_status: string | null;
  user_id: string | null;
}

function extractToken(body: { inviteToken?: unknown; inviteUrl?: unknown }): string | null {
  if (typeof body.inviteToken === 'string' && TOKEN_RE.test(body.inviteToken.trim())) {
    return body.inviteToken.trim();
  }
  if (typeof body.inviteUrl === 'string') {
    const match = body.inviteUrl.match(/\/convite\/([A-Za-z0-9_-]{8,128})(?:[/?#]|$)/);
    if (match) return match[1];
  }
  return null;
}

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== 'POST') return json({ sent: false, reason: 'metodo_nao_permitido' }, 405);

  try {
    const authed = await getAuthedProfile(req);
    if (!authed) return json({ sent: false, reason: 'nao_autenticado' }, 401);
    if (authed.profile.role !== 'personal') return json({ sent: false, reason: 'somente_personal' }, 403);

    const body = (await req.json().catch(() => ({}))) as {
      email?: unknown;
      fullName?: unknown;
      inviteUrl?: unknown;
      inviteToken?: unknown;
      studentId?: unknown;
    };
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const studentId = typeof body.studentId === 'string' && UUID_RE.test(body.studentId) ? body.studentId : null;
    const token = extractToken(body);
    if (!studentId && !token && !EMAIL_RE.test(email)) {
      return json({ sent: false, reason: 'dados_invalidos' }, 400);
    }

    if (!isEmailConfigured()) {
      // 200 (e não 503) para o frontend conseguir ler `reason` via supabase.functions.invoke.
      return json({ sent: false, reason: 'email_not_configured' });
    }

    // Confere que o aluno pertence a ESTE personal (service role + filtro explícito por trainer_id).
    const admin = getAdminClient();
    let query = admin
      .from('students')
      .select('id, full_name, email, invite_token, invite_status, user_id')
      .eq('trainer_id', authed.user.id);
    if (studentId) query = query.eq('id', studentId);
    else if (token) query = query.eq('invite_token', token);
    else query = query.ilike('email', email.replace(/[\\%_]/g, (c) => `\\${c}`));
    const { data, error } = await query.limit(1).maybeSingle();
    if (error) throw new Error(`erro_busca_aluno: ${error.message}`);
    const student = data as StudentRow | null;
    if (!student) return json({ sent: false, reason: 'aluno_nao_encontrado' }, 404);

    const to = student.email.trim().toLowerCase();
    if (!EMAIL_RE.test(to)) return json({ sent: false, reason: 'dados_invalidos' }, 400);

    const alreadyActive = student.invite_status === 'ativo' || Boolean(student.user_id);
    const link = !alreadyActive && student.invite_token
      ? appUrl(`/convite/${encodeURIComponent(student.invite_token)}`)
      : appUrl('/entrar');

    const trainerName = escapeHtml(authed.profile.full_name || 'Seu personal');
    const firstName = escapeHtml((student.full_name || '').split(' ')[0] || 'Aluno');

    const html = alreadyActive
      ? emailLayout({
        title: 'Seus treinos estão no FOC Forma',
        preheader: `${trainerName} atualizou seu acompanhamento`,
        paragraphs: [
          `Olá, ${firstName}.`,
          `${trainerName} atualizou seu acompanhamento no FOC Forma. Entre com seu e-mail e senha para ver treinos, avaliações e sua evolução.`,
        ],
        ctaLabel: 'Entrar no FOC Forma',
        ctaUrl: link,
      })
      : emailLayout({
        title: `${trainerName} convidou você para o FOC Forma`,
        preheader: `Você foi convidado para acompanhar seus treinos`,
        paragraphs: [
          `Olá, ${firstName}.`,
          `${trainerName} vai acompanhar seus treinos pelo FOC Forma. Pelo app você vê o treino do dia com a animação de cada exercício, registra suas cargas e acompanha sua evolução.`,
          'Toque no botão abaixo para criar sua senha e concluir o cadastro. O convite é pessoal: não compartilhe este link.',
        ],
        ctaLabel: 'Aceitar convite',
        ctaUrl: link,
        footnote: 'Se você não conhece este personal, ignore este e-mail.',
      });

    const subject = alreadyActive
      ? 'Acesse seus treinos no FOC Forma'
      : `${authed.profile.full_name || 'Seu personal'} convidou você para o FOC Forma`;

    const result = await sendEmail(to, subject, html);
    if (!result.sent) {
      console.error('[send-invite-email] falha no envio', result.error ?? 'erro');
      return json({ sent: false, reason: 'falha_envio' }, 502);
    }

    await logActivity(authed.user.id, 'convite', 'E-mail de convite enviado ao aluno', {
      student_id: student.id,
      tipo: alreadyActive ? 'acesso' : 'convite',
    });

    return json({ sent: true, id: result.id ?? null });
  } catch (err) {
    console.error('[send-invite-email] erro', err instanceof Error ? err.message : 'erro');
    return json({ sent: false, reason: 'erro_interno' }, 500);
  }
});
