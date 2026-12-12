import { json, preflight } from '../_shared/cors.ts';
import { getAdminClient, getAuthedProfile } from '../_shared/supabase.ts';
import { isEmailConfigured, sendEmail } from '../_shared/email.ts';
import { buildAssessmentEmail, validatePdfAttachment } from '../_shared/assessmentEmail.ts';

export async function handleAssessmentEmail(req: Request): Promise<Response> {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== 'POST') return json({ sent: false, reason: 'metodo_nao_permitido' }, 405);
  try {
    const authed = await getAuthedProfile(req);
    if (!authed) return json({ sent: false, reason: 'nao_autenticado' }, 401);
    if (authed.profile.role !== 'personal') return json({ sent: false, reason: 'somente_personal' }, 403);
    // Bound actual streamed bytes, not merely the untrusted Content-Length header.
    const reader = req.body?.getReader();
    if (!reader) return json({ sent: false, reason: 'dados_invalidos' }, 400);
    const chunks: Uint8Array[] = []; let size = 0;
    while (true) {
      const { done, value } = await reader.read(); if (done) break;
      size += value.length;
      if (size > 2_810_000) { await reader.cancel(); return json({ sent: false, reason: 'pdf_muito_grande' }, 413); }
      chunks.push(value);
    }
    const bytes = new Uint8Array(size); let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
    let body;
    try { body = JSON.parse(new TextDecoder().decode(bytes)); } catch { return json({ sent: false, reason: 'dados_invalidos' }, 400); }
    if (!body || typeof body.assessmentId !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(body.assessmentId)) return json({ sent: false, reason: 'dados_invalidos' }, 400);
    let attachment;
    try { attachment = validatePdfAttachment(body.pdfBase64); } catch { return json({ sent: false, reason: 'pdf_invalido' }, 400); }
    const admin = getAdminClient();
    const { data: current, error: assessmentError } = await admin.from('assessments').select('*')
      .eq('id', body.assessmentId).eq('trainer_id', authed.user.id).maybeSingle();
    if (assessmentError) throw assessmentError;
    if (!current) return json({ sent: false, reason: 'avaliacao_nao_encontrada' }, 404);
    const { data: student, error: studentError } = await admin.from('students')
      .select('id, full_name, email, user_id, invite_status, invite_token')
      .eq('id', current.student_id).eq('trainer_id', authed.user.id).maybeSingle();
    if (studentError) throw studentError;
    if (!student) return json({ sent: false, reason: 'aluno_nao_encontrado' }, 404);
    const to = (student.email || '').trim().toLowerCase();
    if (to.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) return json({ sent: false, reason: 'email_invalido' }, 400);
    // Date + creation time disambiguates multiple assessments on the same day.
    const { data: history, error: historyError } = await admin.from('assessments').select('*')
      .eq('student_id', student.id).eq('trainer_id', authed.user.id)
      .lte('assessed_at', current.assessed_at).order('assessed_at', { ascending: false }).order('created_at', { ascending: false }).order('id', { ascending: false });
    if (historyError) throw historyError;
    const index = (history || []).findIndex((row: { id: string }) => row.id === current.id);
    const previous = index >= 0 ? history?.[index + 1] : undefined;
    if (!isEmailConfigured()) return json({ sent: false, reason: 'email_not_configured' });
    const html = buildAssessmentEmail(student, authed.profile.full_name || 'Seu personal', current, previous);
    const result = await sendEmail(to, 'Sua avaliação física — FOC Forma', html, attachment ? [attachment] : undefined);
    if (!result.sent) return json({ sent: false, reason: 'falha_envio' }, 502);
    return json({ sent: true, id: result.id ?? null });
  } catch {
    // Never log health data, recipient, invitation token or attachment.
    return json({ sent: false, reason: 'erro_interno' }, 500);
  }
}
Deno.serve(handleAssessmentEmail);
