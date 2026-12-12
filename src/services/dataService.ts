import { buildPixPayload, normalizePixKey } from '../domain/pix';
import { BASE_EXERCISES_CATALOG, withCatalogVideo } from '../data/exercisesCatalog';
import { calculateAge, calculateBmi, calculateBodyComposition } from '../domain/assessment';
import {
  AUTH_LINK_ERROR,
  isSupabaseConfigured,
  RECOVERY_LINK_DETECTED,
  requireSupabaseClient,
} from '../lib/supabase';
import { appAbsoluteUrl, safeReturnPath } from '../lib/appBase';
import { isOwnerExempt } from '../lib/ownerBypass';
import { BILLING_CONFIG } from '../lib/billingConfig';
import {
  BIRTH_DATE_INVALID_MESSAGE,
  BIRTH_DATE_INVALID_TRAINER_MESSAGE,
  isPlausibleBirthDate,
} from '../domain/birthDate';
import {
  cleanCpf,
  CPF_CONSENT_MESSAGE,
  CPF_DUPLICATE_MESSAGE,
  CPF_INVALID_MESSAGE,
  isValidCpf,
} from '../domain/cpf';
import { CREF_FORMAT_ERROR, normalizeCref } from '../domain/cref';
import { isTurnstileEnabled } from '../lib/turnstile';
import {
  cacheGet,
  cacheSet,
  CHECKIN_QUEUE_KEY,
  clearOfflineCache,
  isBrowserOnline,
  isNetworkError,
  OfflineError,
  readStoredAuthUser,
} from '../lib/offlineStore';
import type {
  WorkoutFeedbackReview,
  ActivityEventType,
  ActivityLog,
  CourtesyGrant,
  AdminOverviewPayload,
  AssessmentPhoto,
  BodyCompositionResult,
  CommunityChallenge,
  CommunityPost,
  Consultoria,
  ConsultoriaModo,
  Exercise,
  HomeSession,
  InviteStatus,
  LinkedTrainerSummary,
  PaymentMethod,
  PaymentStatus,
  PhotoAngle,
  PhysicalAssessment,
  PublicTrainerProfile,
  ServiceMode,
  Sex,
  Student,
  StudentInviteInfo,
  StudentOnboardingData,
  StudentPayment,
  TrainerReview,
  TrainerSubscription,
  TrainerInvoice,
  TrainerInvoiceStatus,
  TrainerSubscriptionAccess,
  TrainerSubscriptionStatus,
  TrainingRequest,
  UserProfile,
  UserRole,
  WorkoutCheckin,
  WorkoutDay,
  WorkoutPlan,
  WorkoutTemplate,
} from '../types/domain';
import { addDaysToIsoDate, todayIsoLocal } from '../lib/dates';
import { mapConsultoriaError } from '../domain/consultoria';

function generateInviteToken(): string {
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function mapTrainerInvoiceRow(row: Record<string, any>): TrainerInvoice {
  return {
    id: row.id,
    trainerId: row.trainer_id,
    amountCents: Number(row.amount_cents ?? 0),
    status: row.status as TrainerInvoiceStatus,
    paymentMethod: row.payment_method ?? undefined,
    cardBrand: row.card_brand ?? undefined,
    cardLast4: row.card_last4 ?? undefined,
    failureReason: row.failure_reason ?? undefined,
    paidAt: row.paid_at ?? undefined,
    billingPeriodStart: row.billing_period_start ?? undefined,
    billingPeriodEnd: row.billing_period_end ?? undefined,
    createdAt: row.created_at,
  };
}

function mapStudentRow(row: Record<string, any>): Student {
  const inviteStatus: InviteStatus =
    row.invite_status === 'ativo' || row.invite_status === 'pendente'
      ? row.invite_status
      : row.user_id
        ? 'ativo'
        : 'pendente';
  return {
    id: row.id,
    trainerId: row.trainer_id,
    userId: row.user_id ?? undefined,
    fullName: row.full_name,
    email: row.email ?? '',
    phone: row.phone ?? '',
    birthDate: row.birth_date ?? undefined,
    sex: row.sex ?? undefined,
    status: row.status,
    planName: row.plan_name,
    frequencyPerWeek: row.frequency_per_week,
    goal: row.goal,
    nextAssessmentDue: row.next_assessment_due ?? '',
    notes: row.notes ?? undefined,
    inviteToken: row.invite_token ?? undefined,
    inviteStatus,
    invitedAt: row.invited_at ?? row.created_at,
    onboardingCompleted: Boolean(row.onboarding_completed),
    onboardingCompletedAt: row.onboarding_completed_at ?? undefined,
    onboardingData: (row.onboarding_data as StudentOnboardingData | null) ?? undefined,
    lgpdHealthConsent: Boolean(row.lgpd_health_consent),
    lgpdHealthConsentAt: row.lgpd_health_consent_at ?? undefined,
    lgpdPhotoConsent: Boolean(row.lgpd_photo_consent),
    lgpdPhotoConsentAt: row.lgpd_photo_consent_at ?? undefined,
    createdAt: row.created_at,
  };
}

function mapConsultoriaRow(row: Record<string, any>): Consultoria {
  return {
    id: row.id,
    personalId: row.personal_id,
    alunoId: row.aluno_id,
    alunoNome: row.aluno_nome,
    alunoEmail: row.aluno_email,
    personalNome: row.personal_nome,
    dataHora: row.data_hora,
    duracaoMin: Number(row.duracao_min ?? 30),
    modo: row.modo,
    status: row.status,
    linkReuniao: row.link_reuniao ?? undefined,
    local: row.local ?? undefined,
    objetivo: row.objetivo,
    respostaPersonal: row.resposta_personal ?? undefined,
    horarioSugerido: row.horario_sugerido ?? undefined,
    motivoCancelamento: row.motivo_cancelamento ?? undefined,
    canceladoPor: row.cancelado_por ?? undefined,
    anotacoesPersonal: row.anotacoes_personal ?? undefined,
    criadoPor: row.criado_por,
    realizadaEm: row.realizada_em ?? undefined,
    createdAt: row.created_at,
  };
}

export const STUDENT_BIRTH_SEX_MISSING_MESSAGE =
  'Falta a data de nascimento ou o sexo do aluno (ou a data está incorreta). O próprio aluno informa no onboarding dele; a avaliação usa esses dados no cálculo.';

/** Nascimento e sexo informados de verdade (nada de valor padrão). */
function assertBirthSex(birthDate: string | undefined, sex: Sex | undefined | ''): void {
  if (!birthDate) {
    throw new Error('Informe sua data de nascimento.');
  }
  // Nada de nascimento = hoje (seletor de data abre em hoje), futuro ou idade absurda
  if (!isPlausibleBirthDate(birthDate)) {
    throw new Error(BIRTH_DATE_INVALID_MESSAGE);
  }
  if (sex !== 'M' && sex !== 'F') throw new Error('Informe o sexo biológico.');
}

/** Composição gravada na avaliação (quando nascimento/sexo atuais não são conhecidos). */
function storedComposition(
  row: Record<string, any>,
  skinfolds: Record<string, number | undefined>
): BodyCompositionResult {
  const { bmi, classification } = calculateBmi(Number(row.weight_kg), Number(row.height_cm));
  return {
    bmi: row.bmi !== null && row.bmi !== undefined ? Number(row.bmi) : bmi,
    bmiClassification: classification,
    bodyDensity: 0,
    bodyFatPercent: Number(row.body_fat_percent ?? 0),
    bodyFatClassification: '',
    fatMassKg: Number(row.fat_mass_kg ?? 0),
    leanMassKg: Number(row.lean_mass_kg ?? 0),
    waistHipRatio:
      row.waist_hip_ratio !== null && row.waist_hip_ratio !== undefined
        ? Number(row.waist_hip_ratio)
        : undefined,
    skinfoldSumMm: Object.values(skinfolds).reduce<number>((a, v) => a + (v ?? 0), 0),
  };
}

/** Privacidade: coordenadas do personal são arredondadas (~1 km) — o local exato nunca é guardado. */
function roundCoord(value: number | null | undefined): number | null {
  if (value === null || value === undefined || !Number.isFinite(value)) return null;
  return Math.round(value * 100) / 100;
}

function mapPublicTrainerRow(row: Record<string, any>): PublicTrainerProfile {
  return {
    id: row.id,
    fullName: row.full_name,
    cref: row.cref ?? undefined,
    bio: row.bio ?? undefined,
    specialties: row.specialties ?? [],
    city: row.city ?? undefined,
    neighborhood: row.neighborhood ?? undefined,
    latitude: row.latitude !== null && row.latitude !== undefined ? Number(row.latitude) : null,
    longitude: row.longitude !== null && row.longitude !== undefined ? Number(row.longitude) : null,
    instagram: row.instagram ?? undefined,
    phone: row.phone ?? undefined,
    publicSlug: row.public_slug,
    serviceMode: (row.service_mode as ServiceMode) || 'hibrido',
    monthlyPriceCents:
      row.monthly_price_cents !== null && row.monthly_price_cents !== undefined
        ? Number(row.monthly_price_cents)
        : null,
    discoverableInDirectory: Boolean(row.discoverable_in_directory),
    avatarUrl: row.avatar_url ?? undefined,
    plansSummary: row.plans_summary ?? undefined,
    serviceLocation: row.service_location ?? undefined,
    ratingAvg: Number(row.rating_avg ?? 0),
    ratingCount: Number(row.rating_count ?? 0),
  };
}

/**
 * Camada de dados exclusivamente integrada ao Supabase (Auth + Postgres + RLS + Storage).
 */
export interface NotificationPreferences {
  pushEnabled: boolean;
  treinoFinalizado: boolean;
  lembreteTreino: boolean;
  pagamento: boolean;
  convite: boolean;
}

export const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferences = {
  pushEnabled: true,
  treinoFinalizado: true,
  lembreteTreino: true,
  pagamento: true,
  convite: true,
};

/**
 * Conta dupla (personal em modo aluno): o RLS de personal enxerga todos os alunos dele, então as
 * leituras do modo aluno filtram sempre pela própria ficha. Aluno comum e personal: sem mudança.
 */
const TRAINER_ONBOARDING_DONE_PREFIX = 'foc_trainer_onboarding_done_';

/** "Pular/Concluir configuração inicial" lembrado no aparelho, por usuário (vale offline e no Ver como). */
export function rememberTrainerOnboardingDone(userId: string): void {
  try {
    window.localStorage.setItem(`${TRAINER_ONBOARDING_DONE_PREFIX}${userId}`, '1');
  } catch {
    // sem armazenamento: o perfil no servidor continua valendo
  }
}

export function isTrainerOnboardingDoneHere(userId: string): boolean {
  try {
    return window.localStorage.getItem(`${TRAINER_ONBOARDING_DONE_PREFIX}${userId}`) === '1';
  } catch {
    return false;
  }
}

export const SELF_CHARGE_MESSAGE = 'Você não cobra de si mesmo: esta é a sua própria ficha de aluno.';
export const SELF_CONSULTORIA_MESSAGE = 'Você não agenda consultoria consigo mesmo.';
const NO_STUDENT_ID = '00000000-0000-0000-0000-000000000000';
function isDualStudentMode(actor: UserProfile): boolean {
  return actor.role === 'aluno' && Boolean(actor.accountRole);
}
function ownStudentScope(actor: UserProfile, studentId?: string): string | undefined {
  if (!isDualStudentMode(actor)) return studentId;
  return actor.studentRecordId ?? NO_STUDENT_ID;
}
/** Cache offline separado por modo (mesma conta, dados de personal x dados de aluno). */
function modeCacheKey(actor: UserProfile, key: string): string {
  return isDualStudentMode(actor) ? `aluno:${key}` : key;
}

/** Ficha de aluno da própria conta (personal treinando consigo mesmo ou com outro personal). */
export function isOwnStudentRecord(actor: UserProfile, student: { id?: string; userId?: string; email?: string }): boolean {
  if (student.userId) return student.userId === actor.id;
  if (student.id && student.id === actor.ownStudentRecordId) return true;
  // Fichas antigas podem ter o e-mail da conta sem o vínculo user_id.
  return Boolean(actor.email?.trim()) && student.email?.trim().toLowerCase() === actor.email.trim().toLowerCase();
}

/** Linha de public.profiles -> UserProfile (sessão real e modo "Ver como" do admin). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function profileRowToUser(
  profile: Record<string, any>,
  authEmail: string | null | undefined,
  studentRecordId: string | undefined,
  cpfRegistered: boolean | undefined
): UserProfile {
  return {
    id: profile.id,
    role: profile.role as UserRole,
    fullName: profile.full_name,
    cpfRegistered,
    // E-mail do Auth (confirmado), não o de profiles — base do bypass do dono no frontend
    email: (authEmail ?? profile.email ?? '').toLowerCase(),
    phone: profile.phone ?? undefined,
    cref: profile.cref ?? undefined,
    createdAt: profile.created_at ?? undefined,
    studentRecordId,
    birthDate: profile.birth_date ?? undefined,
    sex: profile.sex === 'M' || profile.sex === 'F' ? profile.sex : undefined,
    publicSlug: profile.public_slug ?? undefined,
    bio: profile.bio ?? undefined,
    specialties: profile.specialties ?? undefined,
    city: profile.city ?? undefined,
    neighborhood: profile.neighborhood ?? undefined,
    latitude: profile.latitude ?? null,
    longitude: profile.longitude ?? null,
    instagram: profile.instagram ?? undefined,
    publicProfileEnabled: Boolean(profile.public_profile_enabled),
    discoverableInDirectory: Boolean(profile.discoverable_in_directory),
    serviceMode: (profile.service_mode as ServiceMode | null) ?? 'hibrido',
    monthlyPriceCents:
      profile.monthly_price_cents !== null && profile.monthly_price_cents !== undefined
        ? Number(profile.monthly_price_cents)
        : null,
    avatarUrl: profile.avatar_url ?? undefined,
    pixKey: profile.pix_key ?? undefined,
    pixReceiverName: profile.pix_receiver_name ?? undefined,
    plansSummary: profile.plans_summary ?? undefined,
    serviceLocation: profile.service_location ?? undefined,
    trainerOnboardingCompleted:
      Boolean(profile.trainer_onboarding_completed) ||
      (typeof window !== 'undefined' &&
        window.localStorage.getItem(`foc_trainer_onboarding_done_${profile.id}`) === '1'),
  };
}

const SUBSCRIPTION_CACHE_MAX_AGE_MS = 48 * 60 * 60 * 1000;
// Fila de check-ins offline (pode ter observações do aluno): não fica no aparelho além de 7 dias
const CHECKIN_QUEUE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
export const EMAIL_NOT_CONFIRMED_MESSAGE =
  'Confirme seu e-mail antes de entrar. Abra o link que enviamos para a sua caixa de entrada.';
const SIGNUP_BLOCKED_MESSAGE =
  'Não foi possível criar a conta com estes dados. Se você já tem conta, entre ou use "Esqueci minha senha" na tela de entrar.';
const ACCOUNT_EXISTS_MESSAGE =
  'Essa conta já existe. Entre com sua senha ou use "Esqueci minha senha" na tela de entrar.';

interface PendingCheckin {
  input: Omit<WorkoutCheckin, 'id' | 'createdAt'>;
  checkin: WorkoutCheckin;
  /** Recusado pelo servidor (dado/permissão): fica guardado para o aluno reenviar ou descartar. */
  error?: string;
}
let flushingCheckins = false;
let viewAsReadOnly = false;

export const dataService = {
  isSupabaseReady(): boolean {
    return isSupabaseConfigured;
  },

  /**
   * Usuário logado, offline-first: a sessão vem do armazenamento local (getSession, sem rede).
   * Com rede, valida no servidor (getUser) e atualiza o perfil em cache. Sem rede ou com falha
   * de rede, mantém o usuário logado com o perfil em cache — nunca desloga porque a rede caiu.
   * Só devolve null quando não há sessão salva ou o servidor recusa a sessão.
   */
  async getSessionUser(): Promise<UserProfile | null> {
    if (!isSupabaseConfigured) return null;
    const supabase = requireSupabaseClient();

    let storedUser = readStoredAuthUser();
    try {
      const { data } = await supabase.auth.getSession();
      if (data.session?.user) storedUser = data.session.user;
    } catch {
      // renovação do token falhou sem rede: segue com a sessão salva
    }
    if (!storedUser) return null;

    const cached = cacheGet<UserProfile>(storedUser.id, 'profile');
    const offlineFallback = (): UserProfile | null => {
      if (cached) return cached;
      const meta = (storedUser?.user_metadata ?? {}) as Record<string, unknown>;
      if (meta.role !== 'aluno' && meta.role !== 'personal') return null;
      return {
        id: storedUser!.id,
        role: meta.role,
        fullName: String(meta.full_name || storedUser!.email || 'Usuário FOC Forma'),
        email: (storedUser!.email ?? '').toLowerCase(),
      };
    };

    if (!isBrowserOnline()) return offlineFallback();
    try {
      const fresh = await this.getSessionUserOnline();
      // Vínculo do aluno não carregou (falha parcial de rede): mantém o do cache
      if (fresh && fresh.role === 'aluno' && !fresh.studentRecordId && cached?.studentRecordId) {
        fresh.studentRecordId = cached.studentRecordId;
      }
      if (fresh) {
        cacheSet(fresh.id, 'profile', fresh);
        void this.flushPendingCheckins(fresh);
      }
      // Servidor recusou a sessão (revogada/expirada): remove o cache, mas preserva a fila de
      // check-ins ainda não enviados (sai no próximo login)
      if (!fresh) clearOfflineCache({ keepCheckinQueue: true });
      return fresh;
    } catch (err) {
      if (isNetworkError(err)) return offlineFallback();
      throw err;
    }
  },

  async getSessionUserOnline(): Promise<UserProfile | null> {
    const supabase = requireSupabaseClient();

    const { data, error: userError } = await supabase.auth.getUser();
    if (userError && isNetworkError(userError)) throw new OfflineError();
    // Conta excluída/banida no servidor: não sobra nada no aparelho, nem a fila offline
    const userErrorCode = (userError as { code?: string } | null)?.code ?? '';
    if (userErrorCode === 'user_not_found' || userErrorCode === 'user_banned') {
      clearOfflineCache();
      return null;
    }
    if (!data.user) return null;

    let { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', data.user.id)
      .maybeSingle();
    if (profileError && isNetworkError(profileError)) throw new OfflineError();

    // Auto-cria o perfil no primeiro login após confirmação de e-mail (respeita RLS profiles_insert_own)
    if (!profile) {
      const meta = (data.user.user_metadata ?? {}) as Record<string, string | undefined>;
      const role: UserRole = meta.role === 'aluno' ? 'aluno' : 'personal';
      const fullName =
        meta.full_name?.trim() || data.user.email?.split('@')[0] || 'Usuário FOC Forma';
      const { data: created, error: createErr } = await supabase
        .from('profiles')
        .upsert(
          {
            id: data.user.id,
            role,
            full_name: fullName,
            email: (data.user.email ?? '').toLowerCase(),
            phone: meta.phone?.trim() || null,
            cref: meta.cref?.trim() || null,
          },
          { onConflict: 'id' }
        )
        .select()
        .single();
      if (createErr || !created) return null;
      profile = created;
    }

    let studentRecordId: string | undefined;
    if (profile.role === 'aluno') {
      const { data: st } = await supabase
        .from('students')
        .select('id')
        .eq('user_id', data.user.id)
        .maybeSingle();
      studentRecordId = st?.id;

      // Se o personal já cadastrou o e-mail do aluno mas ainda sem user_id, tenta vínculo automático via RPC
      if (!studentRecordId) {
        const { data: linkedId } = await supabase.rpc('link_student_self_by_email');
        if (typeof linkedId === 'string' && linkedId) {
          studentRecordId = linkedId;
        }
      }
    }

    // Conta dupla: personal/admin que também é aluno (ficha com students.user_id = a conta)
    let ownStudent: { id: string; trainer_id: string } | null = null;
    if (profile.role !== 'aluno') {
      const { data: own } = await supabase
        .from('students')
        .select('id, trainer_id')
        .eq('user_id', data.user.id)
        .maybeSingle();
      ownStudent = own ?? null;
    }

    // CPF do personal (migração 009): só se sabe SE existe; o número nunca sai do banco aqui
    let cpfRegistered: boolean | undefined;
    if (profile.role === 'personal') {
      const { data: sens, error: sensErr } = await supabase
        .from('profile_sensitive')
        .select('user_id')
        .eq('user_id', data.user.id)
        .maybeSingle();
      // Fail-closed: erro ao consultar conta como sem CPF (o onboarding pede o CPF)
      cpfRegistered = sensErr ? false : Boolean(sens);
    }

    const sessionUser = profileRowToUser(profile, data.user.email, studentRecordId, cpfRegistered);
    if (ownStudent) {
      sessionUser.ownStudentRecordId = ownStudent.id;
      sessionUser.ownStudentTrainerId = ownStudent.trainer_id;
    }
    return sessionUser;
  },

  async signIn(email: string, password: string): Promise<UserProfile> {
    const cleanEmail = email.trim().toLowerCase();
    const supabase = requireSupabaseClient();
    const { error } = await supabase.auth.signInWithPassword({
      email: cleanEmail,
      password,
    });
    if (error) {
      const code = (error as { code?: string }).code ?? '';
      if (code === 'email_not_confirmed' || /email not confirmed/i.test(error.message)) {
        throw new Error(EMAIL_NOT_CONFIRMED_MESSAGE);
      }
      if (isNetworkError(error)) {
        throw new Error('Sem conexão com a internet. Conecte-se para entrar pela primeira vez.');
      }
      if (error.status === 429 || /rate limit|too many/i.test(error.message)) {
        throw new Error('Muitas tentativas. Aguarde alguns minutos e tente de novo.');
      }
      throw new Error('E-mail ou senha inválidos. Verifique suas credenciais.');
    }
    const user = await this.getSessionUser();
    if (!user) throw new Error('Perfil não encontrado para este usuário.');
    void this.logActivity('login', 'Login realizado', { role: user.role });
    return user;
  },

  /**
   * Reenvia o e-mail de confirmação. O link abre /app/personal/ativar, que leva o personal ao
   * pagamento e redireciona aluno/admin para a área certa. Resposta igual com ou sem conta.
   */
  async resendConfirmationEmail(email: string): Promise<void> {
    const clean = email.trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(clean)) throw new Error('Informe um e-mail válido.');
    const supabase = requireSupabaseClient();
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email: clean,
      options: { emailRedirectTo: appAbsoluteUrl('/personal/ativar') },
    });
    if (error && (error.status === 429 || /rate limit|too many|seconds/i.test(error.message))) {
      throw new Error('Aguarde alguns minutos antes de pedir outro e-mail de confirmação.');
    }
  },

  async signUpPersonal(input: {
    fullName: string;
    email: string;
    password: string;
    cref: string;
    phone?: string;
    cpf: string;
    cpfConsent: boolean;
    captchaToken?: string;
  }): Promise<{ user: UserProfile | null; emailConfirmationRequired: boolean }> {
    const cpf = cleanCpf(input.cpf);
    if (!isValidCpf(cpf)) {
      throw new Error(CPF_INVALID_MESSAGE);
    }
    if (!input.cpfConsent) {
      throw new Error(CPF_CONSENT_MESSAGE);
    }
    // Só formato: não comprova que o CREF é real (os CREFs não têm API pública de consulta)
    const cref = normalizeCref(input.cref);
    if (!cref) throw new Error(CREF_FORMAT_ERROR);
    if (isTurnstileEnabled() && !input.captchaToken) {
      throw new Error('Conclua a verificação anti-robô antes de criar a conta.');
    }

    const cleanEmail = input.email.trim().toLowerCase();
    const supabase = requireSupabaseClient();
    // Pós-confirmação do e-mail: /app/personal/ativar já abre o checkout do Mercado Pago
    const redirectUrl =
      typeof window !== 'undefined' ? appAbsoluteUrl('/personal/ativar') : undefined;

    const { data, error } = await supabase.auth.signUp({
      email: cleanEmail,
      password: input.password,
      options: {
        emailRedirectTo: redirectUrl,
        captchaToken: input.captchaToken,
        data: {
          role: 'personal',
          full_name: input.fullName.trim(),
          phone: input.phone?.trim() || null,
          cref,
          cpf,
          cpf_consent: true,
        },
      },
    });
    if (error || !data.user) {
      if (error?.message?.toLowerCase().includes('email rate limit')) {
        throw new Error(
          'Limite temporário de envio de e-mails atingido no servidor de autenticação. Aguarde alguns minutos ou configure um SMTP próprio no Supabase.'
        );
      }
      throw this.mapSignupError(error?.message, 'Não foi possível criar sua conta.');
    }
    this.assertNotRepeatedSignup(data.user);

    if (!data.session) {
      return { user: null, emailConfirmationRequired: true };
    }

    const { error: profErr } = await supabase.from('profiles').upsert(
      {
        id: data.user.id,
        role: 'personal',
        full_name: input.fullName.trim(),
        email: cleanEmail,
        phone: input.phone?.trim() || null,
        cref,
      },
      { onConflict: 'id' }
    );
    if (profErr) {
      void this.logActivity('erro', 'Falha ao salvar perfil no cadastro de personal', {
        motivo: profErr.message.slice(0, 200),
      });
      throw new Error(
        profErr.message.includes('CREF_INVALIDO')
          ? CREF_FORMAT_ERROR
          : 'Sua conta foi criada, mas não conseguimos salvar o perfil. Entre de novo para concluir.'
      );
    }

    return {
      user: {
        id: data.user.id,
        role: 'personal',
        fullName: input.fullName.trim(),
        email: cleanEmail,
        phone: input.phone?.trim(),
        cref,
        cpfRegistered: true,
      },
      emailConfirmationRequired: false,
    };
  },

  /**
   * Personal antigo (sem CPF) registra o CPF no onboarding. 1 CPF = 1 conta; o banco limita
   * tentativas para impedir enumeração de CPFs (RPC register_my_cpf, migração 009).
   */
  async registerMyCpf(actor: UserProfile, rawCpf: string, consent: boolean): Promise<void> {
    if (actor.role !== 'personal') {
      throw new Error('Apenas o personal trainer registra CPF por aqui.');
    }
    const cpf = cleanCpf(rawCpf);
    if (!isValidCpf(cpf)) {
      throw new Error(CPF_INVALID_MESSAGE);
    }
    if (!consent) {
      throw new Error(CPF_CONSENT_MESSAGE);
    }
    const supabase = requireSupabaseClient();
    const { data, error } = await supabase.rpc('register_my_cpf', {
      p_cpf: cpf,
      p_consent: true,
    });
    if (error) {
      if (/register_my_cpf/i.test(error.message)) {
        throw new Error(
          'Migração pendente no Supabase. Execute supabase/migrations/009_trainer_identity_cpf_cref.sql no SQL Editor.'
        );
      }
      throw new Error(error.message);
    }
    const messages: Record<string, string> = {
      invalido: CPF_INVALID_MESSAGE,
      consentimento: CPF_CONSENT_MESSAGE,
      duplicado: CPF_DUPLICATE_MESSAGE,
      limite: 'Muitas tentativas de CPF. Aguarde 24 horas ou fale com o suporte.',
      nao_permitido: 'Apenas o personal trainer registra CPF por aqui.',
    };
    if (data === 'ok' || data === 'ja_registrado') return;
    throw new Error(messages[String(data)] ?? 'Não foi possível registrar o CPF.');
  },

  /** Gera um novo link de convite (o anterior deixa de valer; o prazo de 30 dias recomeça). */
  async renewStudentInvite(actor: UserProfile, studentId: string): Promise<string> {
    if (actor.role !== 'personal') throw new Error('Apenas o personal renova convites.');
    const token = generateInviteToken();
    const supabase = requireSupabaseClient();
    const { data, error } = await supabase
      .from('students')
      .update({ invite_token: token, invited_at: new Date().toISOString() })
      .eq('id', studentId)
      .eq('trainer_id', actor.id)
      .is('user_id', null)
      .select('id')
      .maybeSingle();
    if (error || !data) throw new Error('Não foi possível gerar um novo convite.');
    return token;
  },

  /** Convites pendentes para o e-mail (confirmado) do aluno logado — o vínculo exige aceite. */
  async listMyPendingInvites(
    actor: UserProfile
  ): Promise<
    Array<{ studentId: string; inviteToken: string; trainerName: string; trainerCity?: string }>
  > {
    if (actor.role !== 'aluno') return [];
    const supabase = requireSupabaseClient();
    const { data, error } = await supabase.rpc('list_my_pending_invites');
    if (error) return [];
    return ((data ?? []) as Array<Record<string, string | null>>).map((r) => ({
      studentId: String(r.student_id),
      inviteToken: String(r.invite_token),
      trainerName: String(r.trainer_name ?? 'Personal'),
      trainerCity: r.trainer_city ?? undefined,
    }));
  },

  /** Aluno logado aceita o convite de um personal (vínculo explícito). */
  async acceptMyInvite(actor: UserProfile, inviteToken: string): Promise<string> {
    if (actor.role !== 'aluno') throw new Error('Apenas o aluno aceita convites.');
    const supabase = requireSupabaseClient();
    const { data, error } = await supabase.rpc('accept_student_invite', { p_token: inviteToken });
    if (error || !data) {
      throw new Error('Este convite não está mais disponível. Peça um novo ao seu personal.');
    }
    return String(data);
  },

  async getStudentInvite(token: string): Promise<StudentInviteInfo | null> {
    const cleanToken = token.trim();
    if (!cleanToken) return null;
    const supabase = requireSupabaseClient();
    const { data, error } = await supabase.rpc('get_student_invite', {
      p_token: cleanToken,
    });
    if (error) {
      if (/function .*get_student_invite.* does not exist/i.test(error.message)) {
        throw new Error(
          'Migração de convites pendente no Supabase. Execute supabase/migrations/005_invites_discovery_onboarding.sql no SQL Editor.'
        );
      }
      return null;
    }
    const row = Array.isArray(data) ? data[0] : data;
    if (!row) return null;
    return {
      studentId: row.student_id,
      studentName: row.student_name,
      studentEmail: row.student_email ?? '',
      goal: row.goal,
      planName: row.plan_name,
      inviteStatus: row.invite_status === 'ativo' ? 'ativo' : 'pendente',
      trainerId: row.trainer_id,
      trainerName: row.trainer_name,
      trainerCref: row.trainer_cref ?? undefined,
      trainerCity: row.trainer_city ?? undefined,
      trainerSpecialties: row.trainer_specialties ?? [],
    };
  },

  /**
   * Cadastro repetido: com confirmação de e-mail ligada, o Supabase Auth responde 200 (sem erro e
   * sem novo e-mail) quando o e-mail já tem conta, devolvendo o usuário com identities vazio.
   * Nesse caso não dizemos "Conta criada".
   */
  assertNotRepeatedSignup(user: { identities?: unknown[] | null } | null | undefined): void {
    if (user && Array.isArray(user.identities) && user.identities.length === 0) {
      throw new Error(ACCOUNT_EXISTS_MESSAGE);
    }
  },

  /** Traduz erros do trigger anti-duplicidade/CPF do banco para mensagens claras em pt-BR. */
  mapSignupError(message: string | undefined, fallback: string): Error {
    const msg = message || '';
    const lower = msg.toLowerCase();
    if (msg.includes('CPF_DUPLICADO')) {
      return new Error(CPF_DUPLICATE_MESSAGE);
    }
    if (msg.includes('CPF_INVALIDO')) {
      return new Error(CPF_INVALID_MESSAGE);
    }
    if (msg.includes('CREF_INVALIDO')) {
      return new Error(CREF_FORMAT_ERROR);
    }
    if (msg.includes('CPF_CONSENTIMENTO')) {
      return new Error(CPF_CONSENT_MESSAGE);
    }
    if (lower.includes('captcha')) {
      return new Error('Verificação anti-robô não concluída. Resolva o desafio e tente de novo.');
    }
    if (lower.includes('rate limit') || lower.includes('too many')) {
      return new Error(
        'Muitas tentativas de cadastro deste local. Aguarde alguns minutos e tente novamente.'
      );
    }
    // O Auth devolve mensagem genérica quando um trigger do banco recusa o cadastro (ex.: CPF já
    // usado). Mantemos genérica para não confirmar a terceiros que um CPF tem conta.
    // O Supabase Auth esconde o motivo da trigger e devolve só "Database error saving new user".
    // Sem evidência do motivo (M15), a mensagem é neutra — não afirma "CPF duplicado" (o que
    // também evita confirmar a terceiros que um CPF tem conta). O erro real vai para o log.
    if (lower.includes('database error saving new user')) {
      void this.logActivity('erro', 'Cadastro recusado pelo banco', { motivo: msg.slice(0, 200) });
      return new Error(SIGNUP_BLOCKED_MESSAGE);
    }
    if (lower.includes('already registered')) {
      return new Error(
        'Este e-mail já possui conta. Entre com sua senha ou use "Esqueci minha senha" na tela de entrar para recuperar o acesso.'
      );
    }
    // Nunca mostra erro técnico do banco ao usuário
    if (!msg || lower.includes('database error') || lower.includes('sqlstate')) {
      return new Error(fallback);
    }
    return new Error(msg);
  },

  /**
   * Cadastro GRATUITO do aluno: nome, e-mail, senha e CPF obrigatório (validado no frontend e no banco),
   * consentimento LGPD explícito, CAPTCHA (Turnstile) e confirmação de e-mail obrigatória.
   */
  async signUpStudentFree(input: {
    fullName: string;
    email: string;
    password: string;
    cpf: string;
    cpfConsent: boolean;
    captchaToken?: string;
    /** Perfil público de onde o aluno veio (volta para lá depois de confirmar e entrar). */
    returnTo?: string;
  }): Promise<{ user: UserProfile | null; emailConfirmationRequired: boolean }> {
    const cpf = cleanCpf(input.cpf);
    if (!isValidCpf(cpf)) {
      throw new Error(CPF_INVALID_MESSAGE);
    }
    if (!input.cpfConsent) {
      throw new Error(CPF_CONSENT_MESSAGE);
    }
    if (isTurnstileEnabled() && !input.captchaToken) {
      throw new Error('Conclua a verificação anti-robô antes de criar a conta.');
    }

    const cleanEmail = input.email.trim().toLowerCase();
    const supabase = requireSupabaseClient();
    const { data, error } = await supabase.auth.signUp({
      email: cleanEmail,
      password: input.password,
      options: {
        // F3: a tela de entrar avisa "E-mail confirmado" (e devolve ao perfil público, se veio de lá)
        emailRedirectTo: appAbsoluteUrl(
          `/entrar?confirmado=1${
            safeReturnPath(input.returnTo)
              ? `&voltar=${encodeURIComponent(safeReturnPath(input.returnTo)!)}`
              : ''
          }`
        ),
        captchaToken: input.captchaToken,
        data: {
          role: 'aluno',
          full_name: input.fullName.trim(),
          cpf,
          cpf_consent: true,
        },
      },
    });
    if (error || !data.user) {
      throw this.mapSignupError(error?.message, 'Não foi possível criar sua conta de aluno.');
    }
    this.assertNotRepeatedSignup(data.user);
    void this.logActivity('cadastro', 'Cadastro gratuito de aluno iniciado', {});

    // Confirmação de e-mail obrigatória: sem sessão até o aluno clicar no link.
    if (!data.session) {
      return { user: null, emailConfirmationRequired: true };
    }
    const profile = await this.getSessionUser();
    return { user: profile, emailConfirmationRequired: false };
  },

  async sendPasswordReset(email: string): Promise<void> {
    const clean = email.trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(clean)) {
      throw new Error('Informe um e-mail válido.');
    }
    const supabase = requireSupabaseClient();
    // Link único do Supabase Auth, com expiração, que abre /app/redefinir-senha
    const { error } = await supabase.auth.resetPasswordForEmail(clean, {
      redirectTo: appAbsoluteUrl('/redefinir-senha'),
    });
    if (!error) return;
    const lower = error.message.toLowerCase();
    if (lower.includes('rate limit') || lower.includes('too many') || error.status === 429) {
      throw new Error(
        'Muitas solicitações de recuperação. Aguarde alguns minutos e tente novamente.'
      );
    }
    // Não revela se o e-mail existe; só erros operacionais chegam aqui
    throw new Error('Não foi possível enviar o e-mail agora. Tente novamente em instantes.');
  },

  /** Traduz erros de troca de senha do Supabase Auth. */
  mapPasswordError(message: string | undefined): Error {
    const lower = (message || '').toLowerCase();
    if (lower.includes('should be different') || lower.includes('same_password')) {
      return new Error('A nova senha precisa ser diferente da atual.');
    }
    if (lower.includes('weak') || lower.includes('at least') || lower.includes('characters')) {
      return new Error('Senha fraca. Use pelo menos 8 caracteres, misturando letras e números.');
    }
    if (lower.includes('session') || lower.includes('jwt') || lower.includes('not authenticated')) {
      return new Error('Sua sessão expirou. Peça um novo link ou entre novamente.');
    }
    return new Error('Não foi possível alterar a senha. Tente novamente.');
  },

  /** Regras mínimas de senha nova (o Supabase Auth valida de novo no servidor). */
  validateNewPassword(next: string, confirm: string): void {
    if (next.length < 8) throw new Error('A nova senha precisa ter pelo menos 8 caracteres.');
    if (next !== confirm) throw new Error('A confirmação não confere com a nova senha.');
  },

  async updateMyPassword(newPassword: string): Promise<void> {
    const supabase = requireSupabaseClient();
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) throw this.mapPasswordError(error.message);
  },

  /**
   * Alterar senha logado (personal, aluno e admin): confirma a senha atual antes de trocar,
   * para que uma sessão esquecida aberta não permita trocar a senha de outra pessoa.
   */
  async changeMyPassword(
    actor: UserProfile,
    currentPassword: string,
    newPassword: string,
    confirmPassword: string
  ): Promise<void> {
    if (!currentPassword) throw new Error('Informe a senha atual.');
    this.validateNewPassword(newPassword, confirmPassword);
    if (newPassword === currentPassword) {
      throw new Error('A nova senha precisa ser diferente da atual.');
    }
    const supabase = requireSupabaseClient();
    const { error: reauthError } = await supabase.auth.signInWithPassword({
      email: actor.email,
      password: currentPassword,
    });
    if (reauthError) throw new Error('Senha atual incorreta.');
    await this.updateMyPassword(newPassword);
    // Encerra as sessões nos outros aparelhos (este continua logado)
    await supabase.auth.signOut({ scope: 'others' }).catch(() => undefined);
    void this.logActivity('login', 'Senha alterada pelo próprio usuário', {});
  },

  /**
   * Página /app/redefinir-senha: espera o Supabase Auth validar o link de recuperação (evento
   * PASSWORD_RECOVERY, lido do endereço pelo detectSessionInUrl). Link expirado/usado = 'invalido'.
   */
  async waitForPasswordRecovery(timeoutMs = 15000): Promise<'ok' | 'invalido'> {
    if (AUTH_LINK_ERROR) return 'invalido';
    const supabase = requireSupabaseClient();
    return new Promise((resolve) => {
      let settled = false;
      const finish = (result: 'ok' | 'invalido') => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        data.subscription.unsubscribe();
        resolve(result);
      };
      const { data } = supabase.auth.onAuthStateChange((event) => {
        if (event === 'PASSWORD_RECOVERY') finish('ok');
      });
      // Rede lenta: no tempo limite, confere a sessão uma última vez antes de dizer "inválido"
      const timer = window.setTimeout(() => {
        void supabase.auth
          .getSession()
          .then(({ data: sess }) =>
            finish(sess.session && RECOVERY_LINK_DETECTED ? 'ok' : 'invalido')
          )
          .catch(() => finish('invalido'));
      }, timeoutMs);
      // O evento pode ter disparado antes desta chamada: sessão aberta por um link de recuperação
      void supabase.auth.getSession().then(({ data: sess }) => {
        if (sess.session && RECOVERY_LINK_DETECTED) finish('ok');
      });
    });
  },

  /** Conclui a recuperação: grava a senha nova e encerra as sessões (entra de novo com ela). */
  async completePasswordRecovery(newPassword: string, confirmPassword: string): Promise<void> {
    this.validateNewPassword(newPassword, confirmPassword);
    await this.updateMyPassword(newPassword);
    void this.logActivity('login', 'Senha redefinida pelo link de recuperação', {});
    clearOfflineCache();
    const supabase = requireSupabaseClient();
    await supabase.auth.signOut({ scope: 'global' });
  },

  async acceptStudentInviteSignUp(input: {
    inviteToken: string;
    /** Só quando o convite não tem e-mail (aluno cadastrado só com nome + WhatsApp). */
    email?: string;
    password: string;
    cpf: string;
    cpfConsent: boolean;
    captchaToken?: string;
  }): Promise<{ user: UserProfile | null; emailConfirmationRequired: boolean }> {
    const invite = await this.getStudentInvite(input.inviteToken);
    if (!invite) {
      throw new Error(
        'Convite inválido ou expirado. Peça ao seu personal trainer um novo link de convite.'
      );
    }

    const cpf = cleanCpf(input.cpf);
    if (!isValidCpf(cpf)) {
      throw new Error(CPF_INVALID_MESSAGE);
    }
    if (!input.cpfConsent) {
      throw new Error(CPF_CONSENT_MESSAGE);
    }
    if (isTurnstileEnabled() && !input.captchaToken) {
      throw new Error('Conclua a verificação anti-robô antes de criar o acesso.');
    }

    const cleanEmail = (invite.studentEmail || input.email || '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      throw new Error('Informe um e-mail válido para criar seu acesso.');
    }
    const supabase = requireSupabaseClient();
    const redirectUrl =
      typeof window !== 'undefined' ? appAbsoluteUrl(`/convite/${input.inviteToken}`) : undefined;

    const { data, error } = await supabase.auth.signUp({
      email: cleanEmail,
      password: input.password,
      options: {
        emailRedirectTo: redirectUrl,
        captchaToken: input.captchaToken,
        data: {
          role: 'aluno',
          full_name: invite.studentName,
          invite_token: input.inviteToken,
          cpf,
          cpf_consent: true,
        },
      },
    });
    if (error || !data.user) {
      throw this.mapSignupError(error?.message, 'Não foi possível criar seu acesso pelo convite.');
    }
    this.assertNotRepeatedSignup(data.user);

    if (!data.session) {
      return { user: null, emailConfirmationRequired: true };
    }

    // M8: confere o aceite — convite inválido, usado ou de outro e-mail não segue para o app
    const { data: acceptedId, error: acceptError } = await supabase.rpc('accept_student_invite', {
      p_token: input.inviteToken,
    });
    if (acceptError || !acceptedId) {
      throw new Error(
        'Sua conta foi criada, mas o convite não pôde ser aceito (já usado, expirado ou de outro e-mail). Peça um novo convite ao seu personal.'
      );
    }
    const profile = await this.getSessionUser();
    return { user: profile, emailConfirmationRequired: false };
  },

  async acceptStudentInviteExistingSession(inviteToken: string): Promise<string | null> {
    const supabase = requireSupabaseClient();
    const { data, error } = await supabase.rpc('accept_student_invite', {
      p_token: inviteToken.trim(),
    });
    if (error) return null;
    return typeof data === 'string' ? data : null;
  },

  /**
   * Envia o e-mail de convite pela Edge Function `send-invite-email` (somente personal autenticado).
   * Não usamos mais OTP/magic link do Auth, pois ele criaria contas de aluno sem CPF.
   */
  async sendStudentActivationEmail(
    email: string,
    fullName: string,
    inviteToken?: string
  ): Promise<void> {
    const supabase = requireSupabaseClient();
    const { data, error } = await supabase.functions.invoke('send-invite-email', {
      body: {
        email: email.trim().toLowerCase(),
        fullName: fullName.trim(),
        inviteUrl: inviteToken
          ? appAbsoluteUrl(`/convite/${inviteToken}`)
          : appAbsoluteUrl('/entrar'),
      },
    });
    if (error || data?.sent === false) {
      throw new Error(
        data?.reason === 'email_not_configured'
          ? 'Envio de e-mail ainda não configurado no servidor. Use o link ou o QR Code do convite para enviar pelo WhatsApp.'
          : 'Não foi possível enviar o e-mail agora. Use o link ou o QR Code do convite para enviar pelo WhatsApp.'
      );
    }
  },

  async signOut(): Promise<void> {
    if (!isSupabaseConfigured) return;
    const supabase = requireSupabaseClient();
    // Logout explícito: tenta enviar a fila antes; depois nada fica no aparelho
    const current = readStoredAuthUser();
    if (current && isBrowserOnline()) {
      const actorStub = { id: current.id, role: 'aluno', fullName: '', email: '' } as UserProfile;
      await this.flushPendingCheckins(actorStub).catch(() => 0);
    }
    clearOfflineCache();
    await supabase.auth.signOut();
  },

  /** Evento SIGNED_OUT do Supabase Auth: limpa o cache offline e avisa a UI. */
  onSignedOut(callback: () => void): () => void {
    if (!isSupabaseConfigured) return () => {};
    const supabase = requireSupabaseClient();
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') {
        clearOfflineCache({ keepCheckinQueue: true });
        callback();
      }
    });
    return () => data.subscription.unsubscribe();
  },

  // --------------------------------------------------------------------------
  // OFFLINE-FIRST: leitura com cache local + fila de check-ins sem rede
  // --------------------------------------------------------------------------
  /** Lê do servidor e guarda em cache; sem rede (ou falha de rede) devolve o último cache. */
  async offlineRead<T>(userId: string, key: string, fetcher: () => Promise<T>): Promise<T> {
    // "Ver como" do admin: nunca grava dados de outro usuário no aparelho
    if (viewAsReadOnly) return fetcher();
    if (!isBrowserOnline()) {
      const cached = cacheGet<T>(userId, key);
      if (cached !== null) return cached;
      throw new OfflineError();
    }
    try {
      const value = await fetcher();
      cacheSet(userId, key, value);
      return value;
    } catch (err) {
      if (isNetworkError(err)) {
        const cached = cacheGet<T>(userId, key);
        if (cached !== null) return cached;
      }
      throw err;
    }
  },

  getPendingCheckins(actor: UserProfile): WorkoutCheckin[] {
    return (
      cacheGet<PendingCheckin[]>(actor.id, CHECKIN_QUEUE_KEY, CHECKIN_QUEUE_MAX_AGE_MS) ?? []
    ).map((q) => q.checkin);
  },

  /** Guarda o check-in feito sem rede (1 por aluno/exercício/dia; o mais recente vale). */
  queueOfflineCheckin(
    actor: UserProfile,
    input: Omit<WorkoutCheckin, 'id' | 'createdAt'>
  ): WorkoutCheckin {
    const checkin: WorkoutCheckin = {
      ...input,
      id: `offline-${input.studentId}-${input.workoutExerciseId}-${input.performedDate}`,
      createdAt: new Date().toISOString(),
    };
    const queue = (
      cacheGet<PendingCheckin[]>(actor.id, CHECKIN_QUEUE_KEY, CHECKIN_QUEUE_MAX_AGE_MS) ?? []
    ).filter((q) => q.checkin.id !== checkin.id);
    queue.push({ input, checkin });
    // M12: sem espaço no aparelho, avisa em vez de fingir que salvou
    if (!cacheSet(actor.id, CHECKIN_QUEUE_KEY, queue)) {
      throw new Error(
        'Sem espaço no aparelho para guardar o check-in offline. Libere espaço ou conecte-se à internet.'
      );
    }
    return checkin;
  },

  /** Envia a fila de check-ins offline quando a rede volta. Devolve quantos foram enviados. */
  /**
   * Envia a fila de check-ins offline. Falha de rede para e tenta depois; recusa do servidor
   * (dado inválido, permissão) NÃO apaga o check-in: ele fica marcado com o erro, aparece para o
   * aluno e só é reenviado quando ele pedir (`retryFailed`) ou descartado por ele.
   */
  async flushPendingCheckins(
    actor: UserProfile,
    options: { retryFailed?: boolean } = {}
  ): Promise<number> {
    if (flushingCheckins || !isBrowserOnline()) return 0;
    const queue =
      cacheGet<PendingCheckin[]>(actor.id, CHECKIN_QUEUE_KEY, CHECKIN_QUEUE_MAX_AGE_MS) ?? [];
    const toSend = queue.filter((q) => options.retryFailed || !q.error);
    if (toSend.length === 0) return 0;
    flushingCheckins = true;
    let sent = 0;
    const updateItem = (id: string, next: PendingCheckin | null) => {
      const current =
        cacheGet<PendingCheckin[]>(actor.id, CHECKIN_QUEUE_KEY, CHECKIN_QUEUE_MAX_AGE_MS) ?? [];
      const rest = current.filter((q) => q.checkin.id !== id);
      cacheSet(actor.id, CHECKIN_QUEUE_KEY, next ? [...rest, next] : rest);
    };
    try {
      for (const item of toSend) {
        try {
          await this.saveCheckinOnline(actor, item.input);
          sent += 1;
          updateItem(item.checkin.id, null);
        } catch (err) {
          if (isNetworkError(err)) break;
          updateItem(item.checkin.id, {
            ...item,
            error: err instanceof Error ? err.message : 'Não foi possível enviar.',
          });
        }
      }
    } finally {
      flushingCheckins = false;
    }
    if (sent > 0) void this.logActivity('login', 'Check-ins offline sincronizados', { sent });
    return sent;
  },

  /** Check-ins offline recusados pelo servidor (para o aluno reenviar ou descartar). */
  getFailedCheckins(actor: UserProfile): Array<{ checkin: WorkoutCheckin; error: string }> {
    return (cacheGet<PendingCheckin[]>(actor.id, CHECKIN_QUEUE_KEY, CHECKIN_QUEUE_MAX_AGE_MS) ?? [])
      .filter((q) => q.error)
      .map((q) => ({ checkin: q.checkin, error: q.error as string }));
  },

  discardFailedCheckins(actor: UserProfile): void {
    const queue =
      cacheGet<PendingCheckin[]>(actor.id, CHECKIN_QUEUE_KEY, CHECKIN_QUEUE_MAX_AGE_MS) ?? [];
    cacheSet(
      actor.id,
      CHECKIN_QUEUE_KEY,
      queue.filter((q) => !q.error)
    );
  },

  // --------------------------------------------------------------------------
  // ALUNOS (RLS no Postgres: personal vê seus alunos; aluno vê só seu registro)
  // --------------------------------------------------------------------------
  async listStudents(actor: UserProfile): Promise<Student[]> {
    return this.offlineRead(actor.id, modeCacheKey(actor, 'students'), async () => {
      const supabase = requireSupabaseClient();
      const query = supabase.from('students').select('*').order('full_name');
      const { data, error } =
        actor.role === 'personal'
          ? await query.eq('trainer_id', actor.id)
          : await query.eq('user_id', actor.id);
      if (error) throw new Error(error.message);
      return (data ?? []).map((row) => mapStudentRow(row));
    });
  },

  async getStudentById(actor: UserProfile, studentId: string): Promise<Student | null> {
    const allowed = await this.listStudents(actor);
    return allowed.find((s) => s.id === studentId) ?? null;
  },

  async createStudent(
    actor: UserProfile,
    input: Omit<
      Student,
      'id' | 'trainerId' | 'userId' | 'createdAt' | 'lgpdHealthConsent' | 'lgpdPhotoConsent'
    >
  ): Promise<Student> {
    if (actor.role !== 'personal') {
      throw new Error('Apenas o personal trainer pode cadastrar alunos.');
    }

    const supabase = requireSupabaseClient();
    const inviteToken = generateInviteToken();
    const cleanEmail = input.email.trim().toLowerCase();
    // Nascimento é opcional ("Não sei" = null); se vier, tem de ser plausível (defesa além da tela)
    if (input.birthDate && !isPlausibleBirthDate(input.birthDate)) {
      throw new Error(BIRTH_DATE_INVALID_TRAINER_MESSAGE);
    }
    // Conta dupla: o personal cadastrou o próprio e-mail — a ficha já nasce vinculada a ele
    // (sem convite pendente e sem e-mail de ativação). E-mail de terceiro segue o convite normal.
    const isSelf = Boolean(actor.email && cleanEmail) && cleanEmail === actor.email.trim().toLowerCase();
    if (!input.fullName.trim()) throw new Error('Informe o nome do aluno.');
    if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      throw new Error('E-mail inválido. Confira ou deixe em branco (dá para adicionar depois).');
    }
    const basePayload = {
      trainer_id: actor.id,
      full_name: input.fullName.trim(),
      // E-mail opcional (migração 028): sem e-mail o convite vai pelo link (WhatsApp/QR)
      email: cleanEmail || null,
      phone: input.phone.trim(),
      // Vazio fica vazio: nunca inventar nascimento/sexo (o aluno informa no onboarding)
      birth_date: input.birthDate || null,
      sex: input.sex || null,
      status: input.status,
      plan_name: input.planName.trim(),
      frequency_per_week: input.frequencyPerWeek,
      goal: input.goal.trim(),
      next_assessment_due: input.nextAssessmentDue || null,
      notes: input.notes?.trim() || null,
      is_demo: false,
    };

    let { data, error } = await supabase
      .from('students')
      .insert(
        isSelf
          ? { ...basePayload, user_id: actor.id, invite_token: null, invite_status: 'ativo' }
          : {
              ...basePayload,
              invite_token: inviteToken,
              invite_status: 'pendente',
              invited_at: new Date().toISOString(),
            }
      )
      .select()
      .single();

    if (isSelf && error?.code === '23505' && /user_id/i.test(`${error.message} ${error.details ?? ''}`)) {
      throw new Error(
        'Sua conta já está vinculada como aluno de outro personal. Uma conta tem uma ficha de aluno só.'
      );
    }
    if (!isSelf && error && /column .* does not exist/i.test(error.message)) {
      const retry = await supabase.from('students').insert(basePayload).select().single();
      data = retry.data;
      error = retry.error;
    }

    if (error?.code === '23505') {
      throw new Error('Você já tem um aluno cadastrado com este e-mail.');
    }
    if (error || !data) throw new Error('Não foi possível salvar o aluno. Tente novamente.');
    const created = mapStudentRow(data);
    if (isSelf) {
      void this.logActivity('convite', 'Personal se cadastrou como o próprio aluno', {});
      return created;
    }
    void this.logActivity('convite', `Convite criado para ${created.fullName}`, {
      studentEmail: created.email,
    });
    return created;
  },

  async removeStudent(actor: UserProfile, studentId: string): Promise<void> {
    if (actor.role !== 'personal') {
      throw new Error('Apenas o personal trainer pode desvincular alunos.');
    }
    const supabase = requireSupabaseClient();
    const { error } = await supabase
      .from('students')
      .delete()
      .eq('id', studentId)
      .eq('trainer_id', actor.id);
    if (error) throw new Error(error.message);
  },

  /** Aluno informa o próprio nascimento e sexo (perfil; vale também sem personal). */
  async updateMyBasicData(
    actor: UserProfile,
    input: { birthDate: string; sex: Sex }
  ): Promise<UserProfile> {
    if (actor.role !== 'aluno') throw new Error('Apenas o aluno informa os próprios dados.');
    assertBirthSex(input.birthDate, input.sex);
    const supabase = requireSupabaseClient();
    const { error } = await supabase
      .from('profiles')
      .update({ birth_date: input.birthDate, sex: input.sex, updated_at: new Date().toISOString() })
      .eq('id', actor.id);
    if (error) throw new Error('Não foi possível salvar seus dados. Tente novamente.');
    return { ...actor, birthDate: input.birthDate, sex: input.sex };
  },

  async completeStudentOnboarding(
    actor: UserProfile,
    studentId: string,
    input: {
      phone: string;
      birthDate: string;
      sex: Sex;
      goal: string;
      onboardingData: StudentOnboardingData;
      healthConsent: boolean;
      photoConsent: boolean;
    }
  ): Promise<Student> {
    if (actor.role !== 'aluno') {
      throw new Error('Apenas o aluno pode completar o próprio onboarding.');
    }
    if (!input.healthConsent) {
      throw new Error('O consentimento LGPD para dados de saúde é obrigatório para iniciar.');
    }
    assertBirthSex(input.birthDate, input.sex);
    const supabase = requireSupabaseClient();
    const now = new Date().toISOString();
    // Mesmo dado no perfil do aluno (vale se ele trocar de personal)
    await supabase
      .from('profiles')
      .update({ birth_date: input.birthDate, sex: input.sex })
      .eq('id', actor.id);

    const fullPayload = {
      phone: input.phone.trim(),
      birth_date: input.birthDate,
      sex: input.sex,
      goal: input.goal.trim(),
      onboarding_completed: true,
      onboarding_completed_at: now,
      onboarding_data: input.onboardingData,
      invite_status: 'ativo',
      lgpd_health_consent: true,
      lgpd_health_consent_at: now,
      lgpd_photo_consent: input.photoConsent,
      lgpd_photo_consent_at: input.photoConsent ? now : null,
    };

    let { data, error } = await supabase
      .from('students')
      .update(fullPayload)
      .eq('id', studentId)
      .eq('user_id', actor.id)
      .select()
      .single();

    if (error && /column .* does not exist/i.test(error.message)) {
      const retry = await supabase
        .from('students')
        .update({
          phone: input.phone.trim(),
          birth_date: input.birthDate,
          sex: input.sex,
          goal: input.goal.trim(),
          lgpd_health_consent: true,
          lgpd_health_consent_at: now,
          lgpd_photo_consent: input.photoConsent,
          lgpd_photo_consent_at: input.photoConsent ? now : null,
        })
        .eq('id', studentId)
        .eq('user_id', actor.id)
        .select()
        .single();
      data = retry.data;
      error = retry.error;
    }

    if (error || !data) {
      throw new Error(error?.message || 'Não foi possível concluir seu onboarding.');
    }

    await supabase.from('lgpd_consents').insert([
      {
        student_id: studentId,
        consent_type: 'health_data',
        granted: true,
        policy_version: 'v1.0-lgpd',
      },
      {
        student_id: studentId,
        consent_type: 'evolution_photos',
        granted: input.photoConsent,
        policy_version: 'v1.0-lgpd',
      },
    ]);

    return {
      ...mapStudentRow(data),
      onboardingCompleted: true,
      onboardingCompletedAt: now,
      onboardingData: input.onboardingData,
    };
  },

  async updateStudent(
    actor: UserProfile,
    studentId: string,
    patch: Partial<
      Pick<
        Student,
        | 'fullName'
        | 'email'
        | 'phone'
        | 'status'
        | 'planName'
        | 'frequencyPerWeek'
        | 'goal'
        | 'nextAssessmentDue'
        | 'notes'
      >
    >
  ): Promise<Student> {
    if (actor.role !== 'personal') {
      throw new Error('Apenas o personal trainer pode editar dados cadastrais de alunos.');
    }

    let emailValue: string | null | undefined;
    if (patch.email !== undefined) {
      const normalized = patch.email.trim().toLowerCase();
      if (normalized && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
        throw new Error('Digite um e-mail válido.');
      }
      const current = await this.getStudentById(actor, studentId);
      if (!current) throw new Error('Aluno não encontrado.');
      if (current.userId && normalized !== (current.email ?? '').trim().toLowerCase()) {
        throw new Error(
          'Este aluno já tem conta no app: o e-mail não pode ser alterado pelo personal.'
        );
      }
      emailValue = current.userId ? undefined : normalized || null;
    }

    const supabase = requireSupabaseClient();
    const { error } = await supabase
      .from('students')
      .update({
        ...(patch.fullName !== undefined ? { full_name: patch.fullName } : {}),
        ...(emailValue !== undefined ? { email: emailValue } : {}),
        ...(patch.phone !== undefined ? { phone: patch.phone } : {}),
        ...(patch.status !== undefined ? { status: patch.status } : {}),
        ...(patch.planName !== undefined ? { plan_name: patch.planName } : {}),
        ...(patch.frequencyPerWeek !== undefined
          ? { frequency_per_week: patch.frequencyPerWeek }
          : {}),
        ...(patch.goal !== undefined ? { goal: patch.goal } : {}),
        ...(patch.nextAssessmentDue !== undefined
          ? { next_assessment_due: patch.nextAssessmentDue }
          : {}),
        ...(patch.notes !== undefined ? { notes: patch.notes } : {}),
        updated_at: new Date().toISOString(),
      })
      .eq('id', studentId)
      .eq('trainer_id', actor.id);
    if (error) {
      if (error.code === '23505') throw new Error('Você já tem um aluno com este e-mail.');
      throw new Error(error.message);
    }

    const refreshed = await this.getStudentById(actor, studentId);
    if (!refreshed) throw new Error('Aluno não encontrado.');
    return refreshed;
  },

  async recordLgpdConsent(
    actor: UserProfile,
    studentId: string,
    consents: { healthConsent: boolean; photoConsent: boolean }
  ): Promise<Student> {
    const student = await this.getStudentById(actor, studentId);
    if (!student) {
      throw new Error('Acesso negado ao registro do aluno.');
    }
    const now = new Date().toISOString();
    const supabase = requireSupabaseClient();

    const { error } = await supabase
      .from('students')
      .update({
        lgpd_health_consent: consents.healthConsent,
        lgpd_health_consent_at: consents.healthConsent ? now : null,
        lgpd_photo_consent: consents.photoConsent,
        lgpd_photo_consent_at: consents.photoConsent ? now : null,
      })
      .eq('id', studentId);
    if (error) throw new Error(error.message);

    await supabase.from('lgpd_consents').insert([
      {
        student_id: studentId,
        scope: 'dados_saude',
        granted: consents.healthConsent,
        terms_version: '1.0',
      },
      {
        student_id: studentId,
        scope: 'fotos_evolucao',
        granted: consents.photoConsent,
        terms_version: '1.0',
      },
    ]);

    const updated = await this.getStudentById(actor, studentId);
    if (!updated) throw new Error('Aluno não encontrado.');
    return updated;
  },

  // --------------------------------------------------------------------------
  // EXERCÍCIOS (Catálogo pt-BR + Upload de GIF/vídeo próprio do Personal)
  // --------------------------------------------------------------------------
  async listExercises(actor: UserProfile): Promise<Exercise[]> {
    return (await this.offlineRead<Exercise[]>(actor.id, 'exercises', async () => {
      const supabase = requireSupabaseClient();
      let { data, error } = await supabase.from('exercises').select('*').order('name_pt');
      if (error) throw new Error(error.message);

      // O RLS deixa o admin (e conta dupla aluna de outro personal) ver catálogos de vários
      // personais; o escopo certo é: globais + o do próprio personal (ou o personal do aluno).
      let allowedTrainerIds: Set<string> | null = null;
      if (actor.role === 'personal') {
        allowedTrainerIds = new Set([actor.id]);
      } else if (actor.role === 'aluno') {
        try {
          const mine = await this.listStudents(actor);
          allowedTrainerIds = new Set(mine.map((s) => s.trainerId));
        } catch {
          allowedTrainerIds = null;
        }
      }
      if (allowedTrainerIds && data) {
        const allowed = allowedTrainerIds;
        data = data.filter((r) => !r.trainer_id || allowed.has(r.trainer_id));
      }

      // Semeia catálogo base pt-BR no primeiro acesso do personal trainer com UUIDs reais
      if ((!data || data.length === 0) && actor.role === 'personal') {
        const seedRows = BASE_EXERCISES_CATALOG.map((ex) => ({
          trainer_id: actor.id,
          exercisedb_id: ex.exercisedbId ?? null,
          name_pt: ex.namePt,
          name_en: ex.nameEn ?? null,
          muscle_group: ex.muscleGroup,
          secondary_muscles: ex.secondaryMuscles,
          equipment: ex.equipment,
          media_url: ex.mediaUrl ?? null,
          media_type: ex.mediaType,
          is_custom_upload: false,
          attribution: ex.attribution ?? null,
          steps_pt: ex.stepsPt,
          common_mistakes_pt: ex.commonMistakesPt,
        }));
        const seeded = await supabase
          .from('exercises')
          .insert(seedRows)
          .select('*')
          .order('name_pt');
        if (!seeded.error && seeded.data) {
          data = seeded.data;
        }
      }

      if (!data || data.length === 0) {
        return [];
      }

      const patternByExDb = new Map(
        BASE_EXERCISES_CATALOG.filter((e) => e.exercisedbId).map((e) => [
          e.exercisedbId!,
          e.animationPattern,
        ])
      );

      const patternByName = new Map(
        BASE_EXERCISES_CATALOG.map((e) => [e.namePt.toLowerCase(), e.animationPattern])
      );

      return data.map((row) => ({
        id: row.id,
        trainerId: row.trainer_id,
        exercisedbId: row.exercisedb_id ?? undefined,
        namePt: row.name_pt,
        nameEn: row.name_en ?? undefined,
        muscleGroup: row.muscle_group,
        secondaryMuscles: row.secondary_muscles ?? [],
        equipment: row.equipment,
        mediaUrl: row.media_url ?? undefined,
        mediaType: row.media_type,
        isCustomUpload: row.is_custom_upload,
        attribution: row.attribution ?? undefined,
        stepsPt: row.steps_pt ?? [],
        commonMistakesPt: row.common_mistakes_pt ?? [],
        animationPattern:
          (row.exercisedb_id && patternByExDb.get(row.exercisedb_id)) ||
          patternByName.get(String(row.name_pt ?? '').toLowerCase()) ||
          'press',
      }));
    })).map(withCatalogVideo);
  },

  async syncBaseExercisesCatalog(actor: UserProfile): Promise<number> {
    if (actor.role !== 'personal') {
      throw new Error('Apenas o personal trainer pode sincronizar o catálogo base.');
    }
    const supabase = requireSupabaseClient();
    const { data: existing } = await supabase
      .from('exercises')
      .select('name_pt')
      .eq('trainer_id', actor.id);

    const existingNames = new Set(
      (existing ?? []).map((r) => String(r.name_pt).trim().toLowerCase())
    );
    const missing = BASE_EXERCISES_CATALOG.filter(
      (ex) => !existingNames.has(ex.namePt.trim().toLowerCase())
    );
    if (missing.length === 0) return 0;

    const { error } = await supabase.from('exercises').insert(
      missing.map((ex) => ({
        trainer_id: actor.id,
        exercisedb_id: ex.exercisedbId ?? null,
        name_pt: ex.namePt,
        name_en: ex.nameEn ?? null,
        muscle_group: ex.muscleGroup,
        secondary_muscles: ex.secondaryMuscles,
        equipment: ex.equipment,
        media_url: ex.mediaUrl ?? null,
        media_type: ex.mediaType,
        is_custom_upload: false,
        attribution: ex.attribution ?? null,
        steps_pt: ex.stepsPt,
        common_mistakes_pt: ex.commonMistakesPt,
      }))
    );
    if (error) throw new Error(error.message);
    return missing.length;
  },

  async createCustomExercise(
    actor: UserProfile,
    input: Omit<Exercise, 'id' | 'trainerId' | 'isCustomUpload'> & {
      mediaFile?: File | null;
    }
  ): Promise<Exercise> {
    if (actor.role !== 'personal') {
      throw new Error('Apenas o personal trainer pode adicionar exercícios próprios.');
    }

    const supabase = requireSupabaseClient();
    let finalMediaUrl = input.mediaUrl;
    let finalMediaType = input.mediaType;

    if (input.mediaFile) {
      const ext = input.mediaFile.name.split('.').pop() || 'gif';
      const storagePath = `${actor.id}/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;
      const { error: uploadErr } = await supabase.storage
        .from('exercise-media')
        .upload(storagePath, input.mediaFile, { upsert: true });
      if (uploadErr) throw new Error(uploadErr.message);
      const { data: pub } = supabase.storage.from('exercise-media').getPublicUrl(storagePath);
      finalMediaUrl = pub.publicUrl;
      finalMediaType = input.mediaFile.type.startsWith('video/') ? 'video' : 'gif';
    }

    const { data, error } = await supabase
      .from('exercises')
      .insert({
        trainer_id: actor.id,
        name_pt: input.namePt.trim(),
        muscle_group: input.muscleGroup,
        secondary_muscles: input.secondaryMuscles,
        equipment: input.equipment.trim(),
        media_url: finalMediaUrl || null,
        media_type: finalMediaUrl ? finalMediaType : 'svg_fallback',
        is_custom_upload: true,
        attribution: `Conteúdo próprio — ${actor.fullName}`,
        steps_pt: input.stepsPt,
        common_mistakes_pt: input.commonMistakesPt,
      })
      .select()
      .single();
    if (error || !data) throw new Error(error?.message || 'Erro ao criar exercício.');

    return {
      id: data.id,
      trainerId: data.trainer_id,
      namePt: data.name_pt,
      muscleGroup: data.muscle_group,
      secondaryMuscles: data.secondary_muscles ?? [],
      equipment: data.equipment,
      mediaUrl: data.media_url ?? undefined,
      mediaType: data.media_type,
      isCustomUpload: true,
      attribution: data.attribution ?? undefined,
      stepsPt: data.steps_pt ?? [],
      commonMistakesPt: data.common_mistakes_pt ?? [],
      animationPattern: input.animationPattern,
    };
  },

  // --------------------------------------------------------------------------
  // FICHAS DE TREINO
  // --------------------------------------------------------------------------
  async listFeedbackReviews(actor: UserProfile): Promise<WorkoutFeedbackReview[]> {
    const students = await this.listStudents(actor);
    if (!students.length) return [];
    const { data, error } = await requireSupabaseClient().from('workout_feedback_reviews').select('*').in('student_id', students.map((s) => s.id));
    if (error) throw new Error('Não foi possível carregar as respostas. Tente novamente.');
    return (data ?? []).map((row) => ({ studentId: row.student_id, performedDate: row.performed_date,
      readSignature: row.read_signature, reply: row.reply, resolved: row.resolved, updatedAt: row.updated_at }));
  },

  async saveFeedbackReview(actor: UserProfile, review: Omit<WorkoutFeedbackReview, 'updatedAt'>): Promise<void> {
    if (actor.role !== 'personal') throw new Error('Apenas o personal pode responder.');
    const { error } = await requireSupabaseClient().rpc('review_workout_feedback', {
      p_student_id: review.studentId, p_date: review.performedDate, p_signature: review.readSignature,
      p_reply: review.reply, p_resolved: review.resolved,
    });
    if (error) throw new Error('Não foi possível salvar o feedback. Tente novamente.');
  },

  async listWorkoutPlans(actor: UserProfile, requestedStudentId?: string): Promise<WorkoutPlan[]> {
    const studentId = ownStudentScope(actor, requestedStudentId);
    return this.offlineRead(actor.id, modeCacheKey(actor, `plans:${studentId ?? 'all'}`), async () => {
      const supabase = requireSupabaseClient();
      let query = supabase
        .from('workout_plans')
        .select(
          `
          *,
          workout_days (
            *,
            workout_exercises (*)
          )
        `
        )
        .order('created_at', { ascending: false });

      if (studentId) {
        query = query.eq('student_id', studentId);
      }

      const { data, error } = await query;
      if (error) throw new Error(error.message);

      return (data ?? []).map((row) => ({
        id: row.id,
        trainerId: row.trainer_id,
        studentId: row.student_id,
        title: row.title,
        objective: row.objective ?? '',
        active: row.active,
        startsAt: row.starts_at,
        endsAt: row.ends_at ?? undefined,
        days: ((row.workout_days ?? []) as Array<Record<string, unknown>>)
          .sort((a, b) => Number(a.sort_order ?? 0) - Number(b.sort_order ?? 0))
          .map((d) => ({
            id: String(d.id),
            code: String(d.code),
            name: String(d.name),
            weekdayHint: String(d.weekday_hint ?? ''),
            alternativeForCode: d.alternative_for_code ? String(d.alternative_for_code) : undefined,
            sortOrder: Number(d.sort_order ?? 0),
            exercises: ((d.workout_exercises ?? []) as Array<Record<string, unknown>>)
              .sort((a, b) => Number(a.sort_order ?? 0) - Number(b.sort_order ?? 0))
              .map((ex) => ({
                id: String(ex.id),
                exerciseId: String(ex.exercise_id),
                sortOrder: Number(ex.sort_order ?? 0),
                sets: Number(ex.sets),
                reps: String(ex.reps),
                loadKg: Number(ex.load_kg ?? 0),
                restSeconds: Number(ex.rest_seconds ?? 60),
                notes: ex.notes ? String(ex.notes) : undefined,
              })),
          })),
      }));
    });
  },

  /** Validação da ficha antes de salvar (o banco valida de novo em save_workout_plan). */
  validateWorkoutPlan(plan: WorkoutPlan): void {
    if (!plan.title.trim()) throw new Error('Informe o título da ficha.');
    if (plan.days.length === 0) throw new Error('A ficha precisa de pelo menos uma divisão.');
    for (const day of plan.days) {
      if (day.exercises.length === 0) {
        throw new Error(`A divisão "${day.name || day.code}" precisa de pelo menos um exercício.`);
      }
      for (const ex of day.exercises) {
        if (!Number.isFinite(ex.sets) || ex.sets < 1) {
          throw new Error('Cada exercício precisa de pelo menos 1 série.');
        }
        if (!Number.isFinite(ex.loadKg) || ex.loadKg < 0) {
          throw new Error('A carga não pode ser negativa.');
        }
        if (!Number.isFinite(ex.restSeconds) || ex.restSeconds < 15) {
          throw new Error('O descanso mínimo é de 15 segundos.');
        }
      }
    }
  },

  /**
   * Salva a ficha numa única transação (RPC save_workout_plan, migração 015): atualiza no lugar,
   * preserva o histórico de check-ins e mantém só uma ficha ativa por aluno.
   */
  async saveWorkoutPlan(actor: UserProfile, plan: WorkoutPlan): Promise<WorkoutPlan> {
    if (actor.role !== 'personal') {
      throw new Error('Apenas o personal trainer pode montar ou editar fichas de treino.');
    }
    this.validateWorkoutPlan(plan);

    const supabase = requireSupabaseClient();
    const { data: planId, error } = await supabase.rpc('save_workout_plan', {
      p_plan: {
        id: plan.id || null,
        student_id: plan.studentId,
        title: plan.title.trim(),
        objective: plan.objective,
        active: plan.active,
        starts_at: plan.startsAt,
        ends_at: plan.endsAt ?? null,
        days: plan.days.map((day) => ({
          id: day.id,
          code: day.code,
          name: day.name,
          weekday_hint: day.weekdayHint || null,
          alternative_for_code: day.alternativeForCode || null,
          exercises: day.exercises.map((item) => ({
            id: item.id,
            exercise_id: item.exerciseId,
            sets: item.sets,
            reps: item.reps,
            load_kg: item.loadKg,
            rest_seconds: item.restSeconds,
            notes: item.notes || null,
          })),
        })),
      },
    });
    if (error || !planId) {
      const msg = error?.message ?? '';
      if (
        /could not find the function|save_workout_plan/i.test(msg) &&
        !/FICHA_|ASSINATURA_/.test(msg)
      ) {
        throw new Error(
          'Atualização pendente no servidor: aplique a migração 015_save_workout_plan_rpc.sql.'
        );
      }
      const coded = msg.match(/^(?:FICHA_\w+|ASSINATURA_\w+):\s*(.+)$/);
      throw new Error(coded ? coded[1] : 'Não foi possível salvar a ficha. Nada foi alterado.');
    }

    const refreshed = await this.listWorkoutPlans(actor, plan.studentId);
    const found = refreshed.find((p) => p.id === planId);
    if (!found) throw new Error('Erro ao recarregar ficha salva.');
    return found;
  },

  // --------------------------------------------------------------------------
  // CHECK-INS DE TREINO
  // --------------------------------------------------------------------------
  /** Check-ins do servidor (ou do cache offline) + check-ins feitos offline ainda na fila. */
  async listCheckins(actor: UserProfile, requestedStudentId?: string): Promise<WorkoutCheckin[]> {
    const studentId = ownStudentScope(actor, requestedStudentId);
    const base = await this.listCheckinsOnline(actor, studentId);
    const pending = this.getPendingCheckins(actor).filter(
      (c) => !studentId || c.studentId === studentId
    );
    if (pending.length === 0) return base;
    const sameSlot = (a: WorkoutCheckin, b: WorkoutCheckin) =>
      a.studentId === b.studentId &&
      a.workoutExerciseId === b.workoutExerciseId &&
      a.performedDate === b.performedDate;
    return [...pending, ...base.filter((c) => !pending.some((p) => sameSlot(p, c)))];
  },

  async listCheckinsOnline(
    actor: UserProfile,
    requestedStudentId?: string
  ): Promise<WorkoutCheckin[]> {
    const studentId = ownStudentScope(actor, requestedStudentId);
    return this.offlineRead(actor.id, modeCacheKey(actor, `checkins:${studentId ?? 'all'}`), async () => {
      const supabase = requireSupabaseClient();
      let query = supabase
        .from('workout_checkins')
        .select('*')
        .order('performed_date', { ascending: false });
      if (studentId) {
        query = query.eq('student_id', studentId);
      }
      const { data, error } = await query;
      if (error) throw new Error(error.message);
      return (data ?? []).map((row) => ({
        id: row.id,
        studentId: row.student_id,
        workoutDayId: row.workout_day_id,
        workoutExerciseId: row.workout_exercise_id,
        exerciseId: row.exercise_id,
        performedDate: row.performed_date,
        completed: row.completed,
        actualLoadKg: Number(row.actual_load_kg ?? 0),
        actualReps: row.actual_reps ?? '',
        setsCompleted: row.sets_completed ?? undefined,
        durationSeconds: row.duration_seconds ?? undefined,
        rpe: row.rpe ?? undefined,
        studentNote: row.student_note ?? undefined,
        createdAt: row.created_at,
      }));
    });
  },

  subscribeCheckinsRealtime(onChange: () => void): () => void {
    if (!isSupabaseConfigured) return () => {};
    const supabase = requireSupabaseClient();
    const channel = supabase
      .channel('foc-forma-checkins-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'workout_checkins' }, () => {
        onChange();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  },

  validateCheckin(input: Omit<WorkoutCheckin, 'id' | 'createdAt'>): void {
    if (!Number.isFinite(input.actualLoadKg) || input.actualLoadKg < 0) {
      throw new Error('A carga não pode ser negativa.');
    }
    if (input.rpe !== undefined && input.rpe !== null && (input.rpe < 1 || input.rpe > 10)) {
      throw new Error('O esforço (RPE) vai de 1 a 10.');
    }
    if (
      input.setsCompleted !== undefined &&
      input.setsCompleted !== null &&
      (!Number.isInteger(input.setsCompleted) || input.setsCompleted < 0)
    ) {
      throw new Error('Número de séries inválido.');
    }
  },

  async upsertCheckin(
    actor: UserProfile,
    input: Omit<WorkoutCheckin, 'id' | 'createdAt'>
  ): Promise<WorkoutCheckin> {
    this.validateCheckin(input);
    if (!isBrowserOnline()) return this.queueOfflineCheckin(actor, input);
    try {
      // O que está sendo salvo agora substitui o mesmo check-in pendente na fila
      const slotId = `offline-${input.studentId}-${input.workoutExerciseId}-${input.performedDate}`;
      const queue = cacheGet<PendingCheckin[]>(
        actor.id,
        CHECKIN_QUEUE_KEY,
        CHECKIN_QUEUE_MAX_AGE_MS
      );
      if (queue?.some((q) => q.checkin.id === slotId)) {
        cacheSet(
          actor.id,
          CHECKIN_QUEUE_KEY,
          queue.filter((q) => q.checkin.id !== slotId)
        );
      }
      const saved = await this.saveCheckinOnline(actor, input);
      // M13: com rede de volta, envia o resto da fila sem esperar revalidação de sessão
      void this.flushPendingCheckins(actor);
      return saved;
    } catch (err) {
      if (isNetworkError(err)) return this.queueOfflineCheckin(actor, input);
      throw err;
    }
  },

  async saveCheckinOnline(
    actor: UserProfile,
    input: Omit<WorkoutCheckin, 'id' | 'createdAt'>
  ): Promise<WorkoutCheckin> {
    const student = await this.getStudentById(actor, input.studentId);
    if (!student) throw new Error('Acesso negado para registrar check-in.');

    const supabase = requireSupabaseClient();

    const basePayload = {
      student_id: input.studentId,
      workout_day_id: input.workoutDayId,
      workout_exercise_id: input.workoutExerciseId,
      exercise_id: input.exerciseId,
      performed_date: input.performedDate,
      completed: input.completed,
      actual_load_kg: input.actualLoadKg,
      actual_reps: input.actualReps,
      rpe: input.rpe ?? null,
      student_note: input.studentNote ?? null,
    };

    const fullPayload = {
      ...basePayload,
      sets_completed: input.setsCompleted ?? null,
      duration_seconds: input.durationSeconds ?? 0,
    };

    // Upsert atômico (índice único da migração 016): duplo clique ou reenvio da fila offline
    // atualizam o mesmo check-in do dia em vez de duplicar
    const runSave = async (payload: Record<string, unknown>) =>
      supabase
        .from('workout_checkins')
        .upsert(payload, { onConflict: 'student_id,workout_exercise_id,performed_date' })
        .select()
        .single();

    let { data, error } = await runSave(fullPayload);
    // Fallback automático caso a migração 003 (sets_completed / duration_seconds) ainda não tenha sido aplicada
    if (error && /column .* does not exist/i.test(error.message)) {
      const retry = await runSave(basePayload);
      data = retry.data;
      error = retry.error;
    }

    if (error && isNetworkError(error)) throw new OfflineError();
    if (error?.code === '23514') throw new Error('Carga ou esforço inválido no check-in.');
    if (error?.code === '42501') throw new Error('Sem permissão para registrar este check-in.');
    if (error || !data) throw new Error('Não foi possível registrar o check-in. Tente de novo.');
    return {
      id: data.id,
      studentId: data.student_id,
      workoutDayId: data.workout_day_id,
      workoutExerciseId: data.workout_exercise_id,
      exerciseId: data.exercise_id,
      performedDate: data.performed_date,
      completed: data.completed,
      actualLoadKg: Number(data.actual_load_kg ?? 0),
      actualReps: data.actual_reps ?? '',
      setsCompleted: data.sets_completed ?? undefined,
      durationSeconds: data.duration_seconds ?? undefined,
      rpe: data.rpe ?? undefined,
      studentNote: data.student_note ?? undefined,
      createdAt: data.created_at,
    };
  },

  // --------------------------------------------------------------------------
  // AVALIAÇÕES FÍSICAS E FOTOS DE EVOLUÇÃO (COM GUARDA LGPD)
  // --------------------------------------------------------------------------
  async sendAssessmentEmail(assessmentId: string, pdfBase64: string): Promise<void> {
    const { data, error } = await requireSupabaseClient().functions.invoke('send-assessment-email', {
      body: { assessmentId, pdfBase64 },
    });
    if (error || !data?.sent) {
      throw new Error(data?.reason === 'email_not_configured'
        ? 'Envio de e-mail ainda não configurado no servidor.'
        : 'Não foi possível enviar o e-mail. Confira o endereço e tente novamente.');
    }
  },

  async listAssessments(
    actor: UserProfile,
    requestedStudentId?: string
  ): Promise<PhysicalAssessment[]> {
    const studentId = ownStudentScope(actor, requestedStudentId);
    const supabase = requireSupabaseClient();
    let query = supabase
      .from('assessments')
      .select('*, assessment_photos (*)')
      .order('assessed_at', { ascending: false })
      .order('created_at', { ascending: false })
      .order('id', { ascending: false });
    if (studentId) {
      query = query.eq('student_id', studentId);
    }
    const { data, error } = await query;
    if (error) throw new Error(error.message);

    const students = await this.listStudents(actor);
    const studentMap = new Map(students.map((s) => [s.id, s]));

    const results: PhysicalAssessment[] = [];
    for (const row of data ?? []) {
      const st = studentMap.get(row.student_id);
      // Só avaliações de alunos que o usuário realmente acompanha (defesa além do RLS)
      if (!st) continue;
      const circumferences = {
        chestCm: row.circ_chest_cm ?? undefined,
        waistCm: row.circ_waist_cm ?? undefined,
        abdomenCm: row.circ_abdomen_cm ?? undefined,
        hipCm: row.circ_hip_cm ?? undefined,
        rightArmCm: row.circ_right_arm_cm ?? undefined,
        leftArmCm: row.circ_left_arm_cm ?? undefined,
        rightThighCm: row.circ_right_thigh_cm ?? undefined,
        leftThighCm: row.circ_left_thigh_cm ?? undefined,
        calfCm: row.circ_calf_cm ?? undefined,
      };
      const skinfolds = {
        chestMm: row.sf_chest_mm ?? undefined,
        midaxillaryMm: row.sf_midaxillary_mm ?? undefined,
        tricepsMm: row.sf_triceps_mm ?? undefined,
        subscapularMm: row.sf_subscapular_mm ?? undefined,
        abdomenMm: row.sf_abdomen_mm ?? undefined,
        suprailiacMm: row.sf_suprailiac_mm ?? undefined,
        thighMm: row.sf_thigh_mm ?? undefined,
      };
      // Sem nascimento/sexo conhecidos não recalcula (nunca inventa idade/sexo): usa o gravado
      const composition =
        st?.birthDate && st?.sex
          ? calculateBodyComposition({
              weightKg: Number(row.weight_kg),
              heightCm: Number(row.height_cm),
              ageYears: calculateAge(st.birthDate, row.assessed_at),
              sex: st.sex,
              protocol: row.protocol,
              skinfolds,
              circumferences,
            })
          : storedComposition(row, skinfolds);

      const photos: AssessmentPhoto[] = [];
      for (const ph of (row.assessment_photos ?? []) as Array<Record<string, unknown>>) {
        const storagePath = String(ph.storage_path);
        const { data: signed } = await supabase.storage
          .from('evolution-photos')
          .createSignedUrl(storagePath, 3600);
        if (signed?.signedUrl) {
          photos.push({
            id: String(ph.id),
            assessmentId: String(ph.assessment_id),
            studentId: String(ph.student_id),
            angle: ph.angle as PhotoAngle,
            url: signed.signedUrl,
            consentVerified: Boolean(ph.consent_verified),
            takenAt: String(ph.taken_at),
          });
        }
      }

      results.push({
        id: row.id,
        trainerId: row.trainer_id,
        studentId: row.student_id,
        assessedAt: row.assessed_at,
        protocol: row.protocol,
        anamnesis: {
          goals: row.anamnesis_goals ?? '',
          injuries: row.anamnesis_injuries ?? '',
          medications: row.anamnesis_medications ?? '',
          activityLevel: row.anamnesis_activity_level ?? 'Intermediário',
          sleepHours: Number(row.anamnesis_sleep_hours ?? 7),
          parqCleared: Boolean(row.anamnesis_parq_cleared),
        },
        weightKg: Number(row.weight_kg),
        heightCm: Number(row.height_cm),
        circumferences,
        skinfolds,
        composition,
        recommendations: row.recommendations ?? '',
        photos,
        createdAt: row.created_at,
      });
    }
    return results;
  },

  async createAssessment(
    actor: UserProfile,
    input: {
      studentId: string;
      assessedAt: string;
      protocol: PhysicalAssessment['protocol'];
      anamnesis: PhysicalAssessment['anamnesis'];
      weightKg: number;
      heightCm: number;
      circumferences: PhysicalAssessment['circumferences'];
      skinfolds: PhysicalAssessment['skinfolds'];
      recommendations: string;
      photos?: Array<{ angle: PhotoAngle; file?: File }>;
    }
  ): Promise<PhysicalAssessment> {
    if (actor.role !== 'personal') {
      throw new Error('Apenas o personal trainer pode registrar avaliações físicas.');
    }
    const student = await this.getStudentById(actor, input.studentId);
    if (!student) throw new Error('Aluno não encontrado ou acesso negado.');

    if (input.photos && input.photos.length > 0 && !student.lgpdPhotoConsent) {
      throw new Error(
        'LGPD: não é permitido salvar fotos de evolução sem autorização explícita do aluno.'
      );
    }

    // Data implausível (ex.: hoje) conta como não informada: o clamp da fórmula esconderia o erro
    if (!student.birthDate || !student.sex || !isPlausibleBirthDate(student.birthDate, input.assessedAt)) {
      throw new Error(STUDENT_BIRTH_SEX_MISSING_MESSAGE);
    }
    const ageYears = calculateAge(student.birthDate, input.assessedAt);
    const composition = calculateBodyComposition({
      weightKg: input.weightKg,
      heightCm: input.heightCm,
      ageYears,
      sex: student.sex,
      protocol: input.protocol,
      skinfolds: input.skinfolds,
      circumferences: input.circumferences,
    });

    const nextIso = addDaysToIsoDate(input.assessedAt, 60);

    const supabase = requireSupabaseClient();
    const { data: inserted, error } = await supabase
      .from('assessments')
      .insert({
        trainer_id: actor.id,
        student_id: student.id,
        assessed_at: input.assessedAt,
        protocol: input.protocol,
        anamnesis_goals: input.anamnesis.goals,
        anamnesis_injuries: input.anamnesis.injuries,
        anamnesis_medications: input.anamnesis.medications,
        anamnesis_activity_level: input.anamnesis.activityLevel,
        anamnesis_sleep_hours: input.anamnesis.sleepHours,
        anamnesis_parq_cleared: input.anamnesis.parqCleared,
        weight_kg: input.weightKg,
        height_cm: input.heightCm,
        circ_chest_cm: input.circumferences.chestCm ?? null,
        circ_waist_cm: input.circumferences.waistCm ?? null,
        circ_abdomen_cm: input.circumferences.abdomenCm ?? null,
        circ_hip_cm: input.circumferences.hipCm ?? null,
        circ_right_arm_cm: input.circumferences.rightArmCm ?? null,
        circ_left_arm_cm: input.circumferences.leftArmCm ?? null,
        circ_right_thigh_cm: input.circumferences.rightThighCm ?? null,
        circ_left_thigh_cm: input.circumferences.leftThighCm ?? null,
        circ_calf_cm: input.circumferences.calfCm ?? null,
        sf_chest_mm: input.skinfolds.chestMm ?? null,
        sf_midaxillary_mm: input.skinfolds.midaxillaryMm ?? null,
        sf_triceps_mm: input.skinfolds.tricepsMm ?? null,
        sf_subscapular_mm: input.skinfolds.subscapularMm ?? null,
        sf_abdomen_mm: input.skinfolds.abdomenMm ?? null,
        sf_suprailiac_mm: input.skinfolds.suprailiacMm ?? null,
        sf_thigh_mm: input.skinfolds.thighMm ?? null,
        bmi: composition.bmi,
        body_fat_percent: composition.bodyFatPercent,
        fat_mass_kg: composition.fatMassKg,
        lean_mass_kg: composition.leanMassKg,
        waist_hip_ratio: composition.waistHipRatio ?? null,
        recommendations: input.recommendations.trim(),
      })
      .select()
      .single();
    if (error || !inserted) {
      throw new Error(error?.message || 'Erro ao registrar avaliação física.');
    }

    if (input.photos && input.photos.length > 0) {
      for (const p of input.photos) {
        if (!p.file) continue;
        const ext = p.file.name.split('.').pop() || 'jpg';
        const storagePath = `${student.id}/${inserted.id}-${p.angle}-${Date.now()}.${ext}`;
        const { error: upErr } = await supabase.storage
          .from('evolution-photos')
          .upload(storagePath, p.file, { upsert: true });
        if (upErr) throw new Error(upErr.message);

        const { error: phErr } = await supabase.from('assessment_photos').insert({
          assessment_id: inserted.id,
          student_id: student.id,
          angle: p.angle,
          storage_path: storagePath,
          consent_verified: true,
          taken_at: input.assessedAt,
        });
        if (phErr) throw new Error(phErr.message);
      }
    }

    await supabase
      .from('students')
      .update({ next_assessment_due: nextIso })
      .eq('id', student.id)
      .eq('trainer_id', actor.id);

    const refreshed = await this.listAssessments(actor, student.id);
    const created = refreshed.find((a) => a.id === inserted.id);
    if (!created) throw new Error('Erro ao recarregar avaliação salva.');
    return created;
  },

  // --------------------------------------------------------------------------
  // GESTÃO DE PAGAMENTOS (Personal gerencia; Aluno visualiza e paga no app)
  // --------------------------------------------------------------------------
  async updatePixSettings(actor: UserProfile, input: { pixKey: string; pixReceiverName: string }): Promise<void> {
    if (actor.role !== 'personal') throw new Error('Apenas o personal pode configurar o Pix.');
    const pixKey = normalizePixKey(input.pixKey);
    const name = input.pixReceiverName.trim();
    buildPixPayload({ key: pixKey, receiver: name, amountCents: 100 });
    const { data, error } = await requireSupabaseClient().from('profiles')
      .update({ pix_key: pixKey, pix_receiver_name: name }).eq('id', actor.id).select('id').single();
    if (error || !data) throw new Error(error?.message || 'Não foi possível salvar o Pix.');
  },

  async listPayments(actor: UserProfile, requestedStudentId?: string): Promise<StudentPayment[]> {
    const studentId = ownStudentScope(actor, requestedStudentId);
    const supabase = requireSupabaseClient();
    let query = supabase
      .from('student_payments')
      .select('*')
      .order('due_date', { ascending: false });

    if (actor.role === 'personal') {
      query = query.eq('trainer_id', actor.id);
    }
    if (studentId) {
      query = query.eq('student_id', studentId);
    }

    const { data, error } = await query;
    if (error) {
      if (/relation .*student_payments.* does not exist/i.test(error.message)) {
        throw new Error(
          'Tabela de pagamentos ainda não criada no Supabase. Execute supabase/migrations/003_priority_high_features.sql no SQL Editor.'
        );
      }
      throw new Error(error.message);
    }

    const { data: pixDetails, error: pixError } = (data?.length)
      ? await supabase.rpc('list_payment_pix_details') : { data: [], error: null };
    if (pixError) throw new Error(pixError.message);
    const details = new Map((pixDetails ?? []).map((p: any) => [p.payment_id, p]));
    const todayIso = todayIsoLocal();
    return (data ?? []).map((row) => {
      let status = row.status as PaymentStatus;
      if (status === 'pendente' && String(row.due_date) < todayIso) {
        status = 'atrasado';
      }
      const pix = details.get(row.id) as { pix_key?: string; receiver_name?: string; receiver_city?: string; bank_qr_mode?: 'system' | 'bank'; bank_qr_path?: string; bank_qr_payload?: string } | undefined;
      return {
        id: row.id,
        trainerId: row.trainer_id,
        studentId: row.student_id,
        referenceMonth: row.reference_month,
        description: row.description,
        amountCents: Number(row.amount_cents),
        dueDate: row.due_date,
        status,
        paidAt: row.paid_at ?? undefined,
        paymentMethod: (row.payment_method as PaymentMethod | null) ?? undefined,
        pixKey: pix?.pix_key ?? row.pix_key ?? undefined,
        pixReceiverName: pix?.receiver_name ?? undefined,
        pixCity: pix?.receiver_city ?? undefined,
        bankQrMode: pix?.bank_qr_mode,
        bankQrPath: pix?.bank_qr_path ?? undefined,
        bankQrPayload: pix?.bank_qr_payload ?? undefined,
        checkoutUrl: row.checkout_url ?? undefined,
        receiptNote: row.receipt_note ?? undefined,
        createdAt: row.created_at,
      };
    });
  },

  async createPayment(
    actor: UserProfile,
    input: {
      studentId: string;
      referenceMonth: string;
      description: string;
      amountCents: number;
      dueDate: string;
      pixKey?: string;
      checkoutUrl?: string;
    }
  ): Promise<StudentPayment> {
    if (actor.role !== 'personal') {
      throw new Error('Apenas o personal trainer pode gerar cobranças.');
    }
    if (actor.ownStudentRecordId && input.studentId === actor.ownStudentRecordId) {
      throw new Error(SELF_CHARGE_MESSAGE);
    }
    const supabase = requireSupabaseClient();
    const { data, error } = await supabase
      .from('student_payments')
      .insert({
        trainer_id: actor.id,
        student_id: input.studentId,
        reference_month: input.referenceMonth,
        description: input.description.trim(),
        amount_cents: Math.round(input.amountCents),
        due_date: input.dueDate,
        status: 'pendente',
        pix_key: input.pixKey?.trim() || null,
        checkout_url: input.checkoutUrl?.trim() || null,
      })
      .select()
      .single();
    if (error && /AUTO_COBRANCA/.test(error.message)) throw new Error(SELF_CHARGE_MESSAGE);
    if (error || !data) throw new Error(error?.message || 'Erro ao criar cobrança.');
    void this.logActivity('pagamento', `Cobrança criada: ${data.description}`, {
      amountCents: Number(data.amount_cents),
      referenceMonth: data.reference_month,
    });
    return {
      id: data.id,
      trainerId: data.trainer_id,
      studentId: data.student_id,
      referenceMonth: data.reference_month,
      description: data.description,
      amountCents: Number(data.amount_cents),
      dueDate: data.due_date,
      status: data.status as PaymentStatus,
      paidAt: data.paid_at ?? undefined,
      paymentMethod: (data.payment_method as PaymentMethod | null) ?? undefined,
      pixKey: data.pix_key ?? undefined,
      checkoutUrl: data.checkout_url ?? undefined,
      receiptNote: data.receipt_note ?? undefined,
      createdAt: data.created_at,
    };
  },

  async updatePaymentStatus(
    actor: UserProfile,
    paymentId: string,
    patch: {
      status: PaymentStatus;
      paymentMethod?: PaymentMethod;
      receiptNote?: string;
    }
  ): Promise<void> {
    if (actor.role !== 'personal') {
      throw new Error('Apenas o personal trainer pode confirmar baixas de pagamento.');
    }
    const supabase = requireSupabaseClient();
    const { error } = await supabase
      .from('student_payments')
      .update({
        status: patch.status,
        paid_at: patch.status === 'pago' ? new Date().toISOString() : null,
        ...(patch.paymentMethod ? { payment_method: patch.paymentMethod } : {}),
        ...(patch.receiptNote !== undefined ? { receipt_note: patch.receiptNote } : {}),
        updated_at: new Date().toISOString(),
      })
      .eq('id', paymentId)
      .eq('trainer_id', actor.id);
    if (error) throw new Error(error.message);
    void this.logActivity('pagamento', `Status de pagamento atualizado para ${patch.status}`, {
      paymentId,
      paymentMethod: patch.paymentMethod,
    });
  },

  async studentNotifyPayment(
    actor: UserProfile,
    paymentId: string,
    input: { paymentMethod: PaymentMethod; receiptNote?: string }
  ): Promise<void> {
    if (actor.role !== 'aluno') {
      throw new Error('Ação exclusiva do aluno.');
    }
    const supabase = requireSupabaseClient();
    const { error } = await supabase
      .from('student_payments')
      .update({
        status: 'aguardando_confirmacao',
        payment_method: input.paymentMethod,
        receipt_note: input.receiptNote?.trim() || 'Pagamento informado pelo aluno no app',
        updated_at: new Date().toISOString(),
      })
      .eq('id', paymentId);
    if (error) throw new Error(error.message);
    void this.logActivity('pagamento', 'Aluno informou pagamento no app', {
      paymentId,
      paymentMethod: input.paymentMethod,
    });
  },

  // --------------------------------------------------------------------------
  // MODELOS DE TREINO REUTILIZÁVEIS (Prioridade Média)
  // --------------------------------------------------------------------------
  async listWorkoutTemplates(actor: UserProfile): Promise<WorkoutTemplate[]> {
    if (actor.role !== 'personal') return [];
    const supabase = requireSupabaseClient();
    const { data, error } = await supabase
      .from('workout_templates')
      .select('*')
      .eq('trainer_id', actor.id)
      .order('created_at', { ascending: false });
    if (error) {
      if (/relation .*workout_templates.* does not exist/i.test(error.message)) {
        return [];
      }
      throw new Error(error.message);
    }
    return (data ?? []).map((row) => ({
      id: row.id,
      trainerId: row.trainer_id,
      title: row.title,
      objective: row.objective ?? '',
      category: row.category ?? 'Geral',
      days: (row.days_json ?? []) as WorkoutDay[],
      createdAt: row.created_at,
    }));
  },

  async saveWorkoutTemplate(
    actor: UserProfile,
    input: { title: string; objective: string; category: string; days: WorkoutDay[] }
  ): Promise<WorkoutTemplate> {
    if (actor.role !== 'personal') {
      throw new Error('Apenas o personal trainer pode salvar modelos de treino.');
    }
    const supabase = requireSupabaseClient();
    const { data, error } = await supabase
      .from('workout_templates')
      .insert({
        trainer_id: actor.id,
        title: input.title.trim(),
        objective: input.objective.trim(),
        category: input.category.trim() || 'Geral',
        days_json: input.days,
      })
      .select()
      .single();
    if (error || !data) {
      if (error && /relation .*workout_templates.* does not exist/i.test(error.message)) {
        throw new Error(
          'Execute supabase/migrations/004_priority_medium_features.sql no SQL Editor para habilitar modelos reutilizáveis.'
        );
      }
      throw new Error(error?.message || 'Erro ao salvar modelo.');
    }
    return {
      id: data.id,
      trainerId: data.trainer_id,
      title: data.title,
      objective: data.objective ?? '',
      category: data.category ?? 'Geral',
      days: (data.days_json ?? []) as WorkoutDay[],
      createdAt: data.created_at,
    };
  },

  async deleteWorkoutTemplate(actor: UserProfile, templateId: string): Promise<void> {
    if (actor.role !== 'personal') {
      throw new Error('Apenas o personal trainer pode excluir modelos de treino.');
    }
    const supabase = requireSupabaseClient();
    const { error } = await supabase
      .from('workout_templates')
      .delete()
      .eq('id', templateId)
      .eq('trainer_id', actor.id);
    if (error) throw new Error(error.message);
  },

  // --------------------------------------------------------------------------
  // COMUNIDADE: FEED SOCIAL PRIVADO E GRUPOS DE DESAFIOS (Prioridade Média)
  // --------------------------------------------------------------------------
  async listCommunityPosts(): Promise<CommunityPost[]> {
    const supabase = requireSupabaseClient();
    const { data, error } = await supabase
      .from('community_posts')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(50);
    if (error) {
      if (/relation .*community_posts.* does not exist/i.test(error.message)) {
        throw new Error(
          'Execute supabase/migrations/004_priority_medium_features.sql no SQL Editor para ativar Comunidade e Desafios.'
        );
      }
      throw new Error(error.message);
    }
    return (data ?? []).map((row) => ({
      id: row.id,
      trainerId: row.trainer_id,
      authorId: row.author_id,
      authorName: row.author_name,
      authorRole: row.author_role as UserRole,
      category: row.category,
      content: row.content,
      cheersCount: Number(row.cheers_count ?? 0),
      createdAt: row.created_at,
    }));
  },

  async createCommunityPost(
    actor: UserProfile,
    input: { category: CommunityPost['category']; content: string }
  ): Promise<CommunityPost> {
    const supabase = requireSupabaseClient();
    let trainerId = actor.id;
    if (actor.role === 'aluno') {
      const students = await this.listStudents(actor);
      if (!students[0]) {
        throw new Error(
          'Seu cadastro precisa estar vinculado a um personal para publicar na turma.'
        );
      }
      trainerId = students[0].trainerId;
    }
    const { data, error } = await supabase
      .from('community_posts')
      .insert({
        trainer_id: trainerId,
        author_id: actor.id,
        author_name: actor.fullName,
        author_role: actor.role,
        category: input.category,
        content: input.content.trim(),
      })
      .select()
      .single();
    if (error || !data) throw new Error(error?.message || 'Erro ao publicar na comunidade.');
    return {
      id: data.id,
      trainerId: data.trainer_id,
      authorId: data.author_id,
      authorName: data.author_name,
      authorRole: data.author_role as UserRole,
      category: data.category,
      content: data.content,
      cheersCount: Number(data.cheers_count ?? 0),
      createdAt: data.created_at,
    };
  },

  async cheerCommunityPost(postId: string, nextCount: number): Promise<void> {
    const supabase = requireSupabaseClient();
    const { error } = await supabase
      .from('community_posts')
      .update({ cheers_count: nextCount })
      .eq('id', postId);
    if (error) throw new Error(error.message);
  },

  async listChallenges(): Promise<CommunityChallenge[]> {
    const supabase = requireSupabaseClient();
    const { data, error } = await supabase
      .from('community_challenges')
      .select('*, challenge_participants (student_id)')
      .order('ends_at', { ascending: false });
    if (error) {
      if (/relation .*community_challenges.* does not exist/i.test(error.message)) {
        return [];
      }
      throw new Error(error.message);
    }
    return (data ?? []).map((row) => ({
      id: row.id,
      trainerId: row.trainer_id,
      title: row.title,
      description: row.description,
      metric: row.metric,
      targetValue: Number(row.target_value),
      startsAt: row.starts_at,
      endsAt: row.ends_at,
      participantStudentIds: (
        (row.challenge_participants ?? []) as Array<{ student_id: string }>
      ).map((p) => p.student_id),
      createdAt: row.created_at,
    }));
  },

  async createChallenge(
    actor: UserProfile,
    input: Omit<CommunityChallenge, 'id' | 'trainerId' | 'participantStudentIds' | 'createdAt'>
  ): Promise<CommunityChallenge> {
    if (actor.role !== 'personal') {
      throw new Error('Apenas o personal trainer pode criar desafios.');
    }
    const supabase = requireSupabaseClient();
    const { data, error } = await supabase
      .from('community_challenges')
      .insert({
        trainer_id: actor.id,
        title: input.title.trim(),
        description: input.description.trim(),
        metric: input.metric,
        target_value: input.targetValue,
        starts_at: input.startsAt,
        ends_at: input.endsAt,
      })
      .select()
      .single();
    if (error || !data) throw new Error(error?.message || 'Erro ao criar desafio.');
    return {
      id: data.id,
      trainerId: data.trainer_id,
      title: data.title,
      description: data.description,
      metric: data.metric,
      targetValue: Number(data.target_value),
      startsAt: data.starts_at,
      endsAt: data.ends_at,
      participantStudentIds: [],
      createdAt: data.created_at,
    };
  },

  async joinChallenge(challengeId: string, studentId: string): Promise<void> {
    const supabase = requireSupabaseClient();
    const { error } = await supabase
      .from('challenge_participants')
      .upsert(
        { challenge_id: challengeId, student_id: studentId },
        { onConflict: 'challenge_id,student_id' }
      );
    if (error) throw new Error(error.message);
  },

  // --------------------------------------------------------------------------
  // TREINO EM CASA / LIVES (Prioridade Média)
  // --------------------------------------------------------------------------
  async listHomeSessions(): Promise<HomeSession[]> {
    const supabase = requireSupabaseClient();
    const { data, error } = await supabase
      .from('home_sessions')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) {
      if (/relation .*home_sessions.* does not exist/i.test(error.message)) {
        throw new Error(
          'Execute supabase/migrations/004_priority_medium_features.sql no SQL Editor para ativar Treino em Casa e Lives.'
        );
      }
      throw new Error(error.message);
    }
    return (data ?? []).map((row) => ({
      id: row.id,
      trainerId: row.trainer_id,
      title: row.title,
      description: row.description,
      sessionType: row.session_type,
      durationMinutes: Number(row.duration_minutes ?? 30),
      level: row.level ?? 'Todos os níveis',
      equipment: row.equipment ?? 'Peso corporal',
      videoUrl: row.video_url ?? undefined,
      scheduledAt: row.scheduled_at ?? undefined,
      createdAt: row.created_at,
    }));
  },

  async createHomeSession(
    actor: UserProfile,
    input: Omit<HomeSession, 'id' | 'trainerId' | 'createdAt'>
  ): Promise<HomeSession> {
    if (actor.role !== 'personal') {
      throw new Error(
        'Apenas o personal trainer pode publicar sessões de treino em casa ou lives.'
      );
    }
    const supabase = requireSupabaseClient();
    const { data, error } = await supabase
      .from('home_sessions')
      .insert({
        trainer_id: actor.id,
        title: input.title.trim(),
        description: input.description.trim(),
        session_type: input.sessionType,
        duration_minutes: input.durationMinutes,
        level: input.level.trim(),
        equipment: input.equipment.trim(),
        video_url: input.videoUrl?.trim() || null,
        scheduled_at: input.scheduledAt || null,
      })
      .select()
      .single();
    if (error || !data) throw new Error(error?.message || 'Erro ao publicar sessão.');
    return {
      id: data.id,
      trainerId: data.trainer_id,
      title: data.title,
      description: data.description,
      sessionType: data.session_type,
      durationMinutes: Number(data.duration_minutes ?? 30),
      level: data.level,
      equipment: data.equipment,
      videoUrl: data.video_url ?? undefined,
      scheduledAt: data.scheduled_at ?? undefined,
      createdAt: data.created_at,
    };
  },

  async deleteHomeSession(actor: UserProfile, sessionId: string): Promise<void> {
    const supabase = requireSupabaseClient();
    const { error } = await supabase
      .from('home_sessions')
      .delete()
      .eq('id', sessionId)
      .eq('trainer_id', actor.id);
    if (error) throw new Error(error.message);
  },

  // --------------------------------------------------------------------------
  // CONSULTORIA AGENDADA (migração 024 — escrita só por RPC; RLS: só as próprias)
  // --------------------------------------------------------------------------
  async listConsultorias(actor: UserProfile): Promise<Consultoria[]> {
    const supabase = requireSupabaseClient();
    const column = actor.role === 'personal' ? 'personal_id' : 'aluno_id';
    const { data, error } = await supabase
      .from('consultorias')
      .select('*')
      .eq(column, actor.id)
      .order('data_hora', { ascending: true });
    if (error) throw new Error(mapConsultoriaError(error.message));
    return (data ?? []).map((row) => mapConsultoriaRow(row));
  },

  async consultoriaRpc(fn: string, args: Record<string, unknown>): Promise<unknown> {
    const supabase = requireSupabaseClient();
    const { data, error } = await supabase.rpc(fn, args);
    if (error) throw new Error(mapConsultoriaError(error.message));
    return data;
  },

  /** Aluno pede consultoria (perfil público ou com o próprio personal). Nasce "solicitada". */
  async solicitarConsultoria(
    actor: UserProfile,
    input: { personalId: string; dataHora: string; modo: ConsultoriaModo; objetivo: string }
  ): Promise<string> {
    if (actor.role !== 'aluno') throw new Error('Entre com uma conta de aluno para agendar.');
    if (input.personalId === actor.id) throw new Error(SELF_CONSULTORIA_MESSAGE);
    if (!input.objetivo.trim()) throw new Error('Descreva o objetivo da consultoria.');
    const id = String(
      await this.consultoriaRpc('solicitar_consultoria', {
        p_personal_id: input.personalId,
        p_data_hora: input.dataHora,
        p_modo: input.modo,
        p_objetivo: input.objetivo.trim(),
      })
    );
    void this.notifyConsultoria(id);
    return id;
  },

  /** Personal agenda direto para um aluno dele (com conta). Já nasce confirmada. */
  async agendarConsultoriaParaAluno(
    actor: UserProfile,
    input: {
      studentId: string;
      dataHora: string;
      modo: ConsultoriaModo;
      objetivo: string;
      link?: string;
      local?: string;
    }
  ): Promise<string> {
    if (actor.role !== 'personal') throw new Error('Apenas o personal agenda para um aluno.');
    if (actor.ownStudentRecordId && input.studentId === actor.ownStudentRecordId) {
      throw new Error(SELF_CONSULTORIA_MESSAGE);
    }
    const id = String(
      await this.consultoriaRpc('personal_agendar_consultoria', {
        p_student_id: input.studentId,
        p_data_hora: input.dataHora,
        p_modo: input.modo,
        p_objetivo: input.objetivo.trim(),
        p_link: input.link?.trim() || null,
        p_local: input.local?.trim() || null,
      })
    );
    void this.notifyConsultoria(id);
    return id;
  },

  async confirmarConsultoria(
    actor: UserProfile,
    id: string,
    sala: { link?: string; local?: string }
  ): Promise<void> {
    if (actor.role !== 'personal') throw new Error('Apenas o personal confirma consultorias.');
    await this.consultoriaRpc('confirmar_consultoria', {
      p_id: id,
      p_link: sala.link?.trim() || null,
      p_local: sala.local?.trim() || null,
    });
    void this.notifyConsultoria(id);
  },

  async recusarConsultoria(
    actor: UserProfile,
    id: string,
    mensagem: string,
    horarioSugerido?: string | null
  ): Promise<void> {
    if (actor.role !== 'personal') throw new Error('Apenas o personal recusa consultorias.');
    if (mensagem.trim().length < 3) {
      throw new Error('Escreva uma mensagem para o aluno (ex.: sugestão de outro horário).');
    }
    await this.consultoriaRpc('recusar_consultoria', {
      p_id: id,
      p_mensagem: mensagem.trim(),
      p_horario_sugerido: horarioSugerido || null,
    });
    void this.notifyConsultoria(id);
  },

  async cancelarConsultoria(_actor: UserProfile, id: string, motivo?: string): Promise<void> {
    await this.consultoriaRpc('cancelar_consultoria', {
      p_id: id,
      p_motivo: motivo?.trim() || null,
    });
    void this.notifyConsultoria(id);
  },

  async concluirConsultoria(actor: UserProfile, id: string, anotacoes?: string): Promise<void> {
    if (actor.role !== 'personal') throw new Error('Apenas o personal marca como realizada.');
    await this.consultoriaRpc('concluir_consultoria', {
      p_id: id,
      p_anotacoes: anotacoes?.trim() || null,
    });
  },

  /**
   * Atalho "Criar treino para este aluno": devolve o aluno do personal ligado a esta consultoria.
   * Se ainda não for aluno dele, cadastra com o convite (o vínculo só vale quando o aluno aceitar,
   * M7), e o treino já pode ser montado.
   */
  async ensureStudentForConsultoria(
    actor: UserProfile,
    c: Consultoria
  ): Promise<{ student: Student; created: boolean }> {
    if (actor.role !== 'personal') throw new Error('Apenas o personal cria treinos.');
    const students = await this.listStudents(actor);
    const email = c.alunoEmail.trim().toLowerCase();
    const existing = students.find(
      (s) => s.userId === c.alunoId || s.email.trim().toLowerCase() === email
    );
    if (existing) return { student: existing, created: false };
    const student = await this.createStudent(actor, {
      fullName: c.alunoNome,
      email,
      phone: '',
      status: 'ativo',
      planName: '',
      frequencyPerWeek: null,
      goal: c.objetivo,
      nextAssessmentDue: '',
      notes: c.anotacoesPersonal ? `Consultoria: ${c.anotacoesPersonal}` : 'Veio de uma consultoria.',
    });
    try {
      await this.sendStudentActivationEmail(student.email, student.fullName, student.inviteToken);
    } catch {
      // o convite também aparece no app do aluno (Convites pendentes)
    }
    return { student, created: true };
  },

  /** Aviso (push + e-mail) da consultoria; o servidor decide destinatário e texto pelo status. */
  async notifyConsultoria(id: string): Promise<void> {
    try {
      const supabase = requireSupabaseClient();
      await supabase.functions.invoke('consultoria-notify', { body: { consultoria_id: id } });
    } catch {
      // silencioso: aviso é um extra
    }
  },

  // --------------------------------------------------------------------------
  // PERFIL PÚBLICO, DIRETÓRIO "ENCONTRE SEU PERSONAL", AVALIAÇÕES E SOLICITAÇÕES
  // --------------------------------------------------------------------------
  async updatePublicTrainerProfile(
    actor: UserProfile,
    patch: {
      fullName: string;
      cref?: string;
      phone?: string;
      publicSlug: string;
      bio: string;
      specialties: string[];
      city: string;
      neighborhood?: string;
      latitude?: number | null;
      longitude?: number | null;
      instagram: string;
      publicProfileEnabled: boolean;
      discoverableInDirectory: boolean;
      serviceMode: ServiceMode;
      monthlyPriceCents?: number | null;
    }
  ): Promise<void> {
    if (actor.role !== 'personal') {
      throw new Error('Apenas o personal trainer pode editar o perfil público.');
    }
    const cleanSlug = patch.publicSlug
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/(^-|-$)/g, '');
    if (!cleanSlug) {
      throw new Error('Informe um identificador de link válido (ex.: samuel-personal).');
    }
    const cref = normalizeCref(patch.cref ?? '');
    if (!cref) throw new Error(CREF_FORMAT_ERROR);

    const supabase = requireSupabaseClient();
    const baseUpdate = {
      full_name: patch.fullName.trim(),
      cref,
      phone: patch.phone?.trim() || null,
      public_slug: cleanSlug,
      bio: patch.bio.trim(),
      specialties: patch.specialties,
      city: patch.city.trim(),
      instagram: patch.instagram.trim().replace(/^@/, ''),
      public_profile_enabled: patch.publicProfileEnabled,
      updated_at: new Date().toISOString(),
    };

    let { error } = await supabase
      .from('profiles')
      .update({
        ...baseUpdate,
        discoverable_in_directory: patch.publicProfileEnabled && patch.discoverableInDirectory,
        service_mode: patch.serviceMode,
        monthly_price_cents:
          patch.monthlyPriceCents !== undefined && patch.monthlyPriceCents !== null
            ? Math.max(0, Math.round(patch.monthlyPriceCents))
            : null,
        neighborhood: patch.neighborhood?.trim() || null,
        latitude: roundCoord(patch.latitude),
        longitude: roundCoord(patch.longitude),
      })
      .eq('id', actor.id);

    if (
      error &&
      /column .*(discoverable_in_directory|service_mode|monthly_price_cents|neighborhood|latitude|longitude)/i.test(
        error.message
      )
    ) {
      const retry = await supabase.from('profiles').update(baseUpdate).eq('id', actor.id);
      error = retry.error;
    }

    if (error) {
      if (/column .* does not exist/i.test(error.message)) {
        throw new Error('Execute as migrações 004, 005 e 007 (supabase/migrations) no SQL Editor.');
      }
      throw new Error(error.message);
    }
  },

  async getPublicTrainerProfile(slug: string): Promise<PublicTrainerProfile | null> {
    const supabase = requireSupabaseClient();
    const { data, error } = await supabase.rpc('get_public_trainer_profile', {
      p_slug: slug.trim().toLowerCase(),
    });
    if (error) throw new Error(error.message);
    const row = Array.isArray(data) ? data[0] : data;
    if (!row) return null;
    return mapPublicTrainerRow(row);
  },

  async listPublicTrainers(): Promise<PublicTrainerProfile[]> {
    const supabase = requireSupabaseClient();
    const { data, error } = await supabase.rpc('list_public_trainers');
    if (error) {
      if (/function .*list_public_trainers.* does not exist/i.test(error.message)) {
        return [];
      }
      throw new Error(error.message);
    }
    return (Array.isArray(data) ? data : []).map((row) => mapPublicTrainerRow(row));
  },

  async listPublicTrainerReviews(trainerId: string): Promise<TrainerReview[]> {
    const supabase = requireSupabaseClient();
    const { data, error } = await supabase.rpc('list_public_trainer_reviews', {
      p_trainer_id: trainerId,
    });
    if (error) return [];
    return (Array.isArray(data) ? data : []).map((row) => ({
      id: row.id,
      studentName: row.student_name,
      rating: Number(row.rating),
      comment: row.comment ?? undefined,
      createdAt: row.created_at,
    }));
  },

  async submitTrainerReview(
    actor: UserProfile,
    input: { trainerId: string; studentId: string; rating: number; comment?: string }
  ): Promise<void> {
    if (actor.role !== 'aluno') {
      throw new Error('Apenas alunos vinculados podem avaliar seu personal.');
    }
    const supabase = requireSupabaseClient();
    const { error } = await supabase.from('trainer_reviews').upsert(
      {
        trainer_id: input.trainerId,
        student_id: input.studentId,
        student_name: actor.fullName,
        rating: Math.min(5, Math.max(1, Math.round(input.rating))),
        comment: input.comment?.trim() || null,
      },
      { onConflict: 'trainer_id,student_id' }
    );
    if (error) throw new Error(error.message);
  },

  async submitTrainingRequest(input: {
    trainerId: string;
    requesterName: string;
    requesterEmail: string;
    requesterPhone: string;
    goal: string;
    availability?: string;
    message?: string;
  }): Promise<string> {
    const supabase = requireSupabaseClient();
    const { data, error } = await supabase.rpc('submit_training_request', {
      p_trainer_id: input.trainerId,
      p_requester_name: input.requesterName.trim(),
      p_requester_email: input.requesterEmail.trim().toLowerCase(),
      p_requester_phone: input.requesterPhone.trim(),
      p_goal: input.goal.trim(),
      p_availability: input.availability?.trim() || null,
      p_message: input.message?.trim() || null,
    });
    if (error) {
      if (/function .*submit_training_request.* does not exist/i.test(error.message)) {
        throw new Error(
          'Solicitações ainda não ativadas no banco. Execute supabase/migrations/005_invites_discovery_onboarding.sql no SQL Editor.'
        );
      }
      throw new Error(error.message);
    }
    return String(data ?? '');
  },

  async listTrainingRequests(actor: UserProfile): Promise<TrainingRequest[]> {
    if (actor.role !== 'personal') return [];
    const supabase = requireSupabaseClient();
    const { data, error } = await supabase
      .from('training_requests')
      .select('*')
      .eq('trainer_id', actor.id)
      .order('created_at', { ascending: false });
    if (error) {
      if (
        /relation .*training_requests.* does not exist/i.test(error.message) ||
        /Could not find the table .*training_requests/i.test(error.message)
      ) {
        return [];
      }
      throw new Error(error.message);
    }
    return (data ?? []).map((row) => ({
      id: row.id,
      trainerId: row.trainer_id,
      requesterName: row.requester_name,
      requesterEmail: row.requester_email,
      requesterPhone: row.requester_phone,
      goal: row.goal,
      availability: row.availability ?? undefined,
      message: row.message ?? undefined,
      status: row.status,
      studentId: row.student_id ?? undefined,
      createdAt: row.created_at,
      reviewedAt: row.reviewed_at ?? undefined,
    }));
  },

  async approveTrainingRequest(
    actor: UserProfile,
    req: TrainingRequest
  ): Promise<{ student: Student; emailSent: boolean; emailWarning?: string }> {
    if (actor.role !== 'personal') {
      throw new Error('Apenas o personal trainer pode aprovar solicitações.');
    }

    const createdStudent = await this.createStudent(actor, {
      fullName: req.requesterName,
      email: req.requesterEmail,
      phone: req.requesterPhone,
      status: 'ativo',
      planName: '',
      frequencyPerWeek: null,
      goal: req.goal,
      nextAssessmentDue: '',
      notes: [req.availability && `Disponibilidade: ${req.availability}`, req.message]
        .filter(Boolean)
        .join(' · '),
    });

    const supabase = requireSupabaseClient();
    await supabase
      .from('training_requests')
      .update({
        status: 'aprovada',
        student_id: createdStudent.id,
        reviewed_at: new Date().toISOString(),
      })
      .eq('id', req.id)
      .eq('trainer_id', actor.id);

    let emailSent = false;
    let emailWarning: string | undefined;
    try {
      await this.sendStudentActivationEmail(
        createdStudent.email,
        createdStudent.fullName,
        createdStudent.inviteToken
      );
      emailSent = true;
    } catch (err) {
      emailWarning = err instanceof Error ? err.message : undefined;
    }

    return { student: createdStudent, emailSent, emailWarning };
  },

  async rejectTrainingRequest(actor: UserProfile, requestId: string): Promise<void> {
    if (actor.role !== 'personal') {
      throw new Error('Apenas o personal trainer pode recusar solicitações.');
    }
    const supabase = requireSupabaseClient();
    const { error } = await supabase
      .from('training_requests')
      .update({
        status: 'recusada',
        reviewed_at: new Date().toISOString(),
      })
      .eq('id', requestId)
      .eq('trainer_id', actor.id);
    if (error) throw new Error(error.message);
  },

  async completeTrainerOnboarding(
    actor: UserProfile,
    input: {
      fullName: string;
      cref?: string;
      phone?: string;
      bio: string;
      avatarFile?: File | null;
      avatarUrl?: string;
      specialties: string[];
      monthlyPriceCents?: number | null;
      plansSummary?: string;
      pixKey?: string;
      serviceMode: ServiceMode;
      city: string;
      neighborhood?: string;
      latitude?: number | null;
      longitude?: number | null;
      serviceLocation?: string;
      publicSlug: string;
      publicProfileEnabled: boolean;
      discoverableInDirectory: boolean;
      /** Só para personal antigo sem CPF registrado (migração 009). */
      cpf?: string;
      cpfConsent?: boolean;
    }
  ): Promise<void> {
    if (actor.role !== 'personal') {
      throw new Error('Apenas o personal trainer pode concluir o onboarding profissional.');
    }
    const cref = normalizeCref(input.cref ?? '');
    if (!cref) throw new Error(CREF_FORMAT_ERROR);
    if (input.cpf !== undefined) {
      await this.registerMyCpf(actor, input.cpf, Boolean(input.cpfConsent));
    }
    const supabase = requireSupabaseClient();
    let finalAvatarUrl = input.avatarUrl?.trim() || null;

    if (input.avatarFile) {
      const ext = input.avatarFile.name.split('.').pop() || 'jpg';
      const path = `${actor.id}/avatar-${Date.now()}.${ext}`;
      const { error: upErr } = await supabase.storage
        .from('exercise-media')
        .upload(path, input.avatarFile, { upsert: true });
      if (!upErr) {
        const { data: pub } = supabase.storage.from('exercise-media').getPublicUrl(path);
        finalAvatarUrl = pub.publicUrl;
      }
    }

    const cleanSlug = input.publicSlug
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/(^-|-$)/g, '');

    const corePayload = {
      full_name: input.fullName.trim(),
      cref,
      phone: input.phone?.trim() || null,
      updated_at: new Date().toISOString(),
    };

    const fullPayload = {
      ...corePayload,
      bio: input.bio.trim(),
      specialties: input.specialties,
      city: input.city.trim(),
      public_slug: cleanSlug || null,
      public_profile_enabled: input.publicProfileEnabled,
      discoverable_in_directory: input.publicProfileEnabled && input.discoverableInDirectory,
      service_mode: input.serviceMode,
      monthly_price_cents:
        input.monthlyPriceCents !== undefined && input.monthlyPriceCents !== null
          ? Math.max(0, Math.round(input.monthlyPriceCents))
          : null,
      avatar_url: finalAvatarUrl,
      pix_key: input.pixKey?.trim() || null,
      plans_summary: input.plansSummary?.trim() || null,
      service_location: input.serviceLocation?.trim() || null,
      neighborhood: input.neighborhood?.trim() || null,
      latitude: roundCoord(input.latitude),
      longitude: roundCoord(input.longitude),
      trainer_onboarding_completed: true,
    };

    let { error } = await supabase.from('profiles').update(fullPayload).eq('id', actor.id);
    if (error && /column .* does not exist/i.test(error.message)) {
      const retry = await supabase.from('profiles').update(corePayload).eq('id', actor.id);
      error = retry.error;
    }
    if (error) throw new Error(error.message);

    if (typeof window !== 'undefined') {
      window.localStorage.setItem(`foc_trainer_onboarding_done_${actor.id}`, '1');
    }
    void this.logActivity('onboarding', 'Onboarding do personal concluído', {
      discoverable: input.publicProfileEnabled && input.discoverableInDirectory,
    });
  },

  async markTrainerOnboardingDone(actor: UserProfile): Promise<void> {
    rememberTrainerOnboardingDone(actor.id);
    if (!isSupabaseConfigured) return;
    const supabase = requireSupabaseClient();
    const { error } = await supabase
      .from('profiles')
      .update({ trainer_onboarding_completed: true, updated_at: new Date().toISOString() })
      .eq('id', actor.id);
    // A marca no aparelho já evita reabrir; o servidor fica para a próxima tentativa
    if (error) throw new Error('Não foi possível salvar no servidor. Tente de novo mais tarde.');
  },

  async getMyTrainerSummary(actor: UserProfile): Promise<LinkedTrainerSummary | null> {
    if (actor.role !== 'aluno') return null;
    const supabase = requireSupabaseClient();
    const { data, error } = await supabase.rpc('get_my_trainer_summary');
    if (error) return null;
    const row = Array.isArray(data) ? data[0] : data;
    if (!row) return null;
    return {
      id: row.id,
      fullName: row.full_name,
      cref: row.cref ?? undefined,
      city: row.city ?? undefined,
      avatarUrl: row.avatar_url ?? undefined,
      specialties: row.specialties ?? [],
      serviceLocation: row.service_location ?? undefined,
    };
  },

  // --------------------------------------------------------------------------
  // LOGS DE ATIVIDADE & PAINEL DO DONO/ADMIN (/admin — RLS estritamente admin)
  // --------------------------------------------------------------------------
  async logActivity(
    eventType: ActivityEventType,
    action: string,
    details: Record<string, unknown> = {}
  ): Promise<void> {
    if (!isSupabaseConfigured) return;
    try {
      const supabase = requireSupabaseClient();
      await supabase.rpc('log_activity_event', {
        p_event_type: eventType,
        p_action: action,
        p_details: details,
      });
    } catch {
      // Best-effort: nunca interrompe o fluxo principal se a migração 006 ainda não foi rodada
    }
  },

  // --------------------------------------------------------------------------
  // AÇÕES DO ADMIN (RPCs SECURITY DEFINER da migração 008 — o banco recusa não-admin)
  // --------------------------------------------------------------------------
  async adminRpc(actor: UserProfile, fn: string, args: Record<string, unknown>): Promise<void> {
    if (actor.role !== 'admin') {
      throw new Error('Acesso restrito ao administrador da plataforma.');
    }
    const supabase = requireSupabaseClient();
    const { error } = await supabase.rpc(fn, args);
    if (error) {
      if (/could not find the function|does not exist/i.test(error.message)) {
        throw new Error('Ação indisponível: aplique a migração 008_admin_actions.sql no Supabase.');
      }
      throw new Error(error.message);
    }
  },

  async adminUpdateUser(
    actor: UserProfile,
    userId: string,
    patch: { role?: UserRole; studentStatus?: 'ativo' | 'pausado' }
  ): Promise<void> {
    await this.adminRpc(actor, 'admin_update_user', {
      p_user_id: userId,
      p_role: patch.role ?? null,
      p_student_status: patch.studentStatus ?? null,
    });
  },

  async adminUpdateStudentRecord(
    actor: UserProfile,
    studentId: string,
    status: 'ativo' | 'pausado'
  ): Promise<void> {
    await this.adminRpc(actor, 'admin_update_student_record', {
      p_student_id: studentId,
      p_status: status,
    });
  },

  async adminUpdateSubscription(
    actor: UserProfile,
    trainerId: string,
    status: Exclude<TrainerSubscriptionStatus, 'sem_assinatura'>,
    periodEnd?: string | null
  ): Promise<void> {
    // Cortesia, cancelamento e inadimplência passam pela Edge Function, que cancela o
    // preapproval do Mercado Pago antes (o banco recusa o caminho direto: migração 013)
    if (status === 'cortesia' || status === 'cancelado' || status === 'inadimplente') {
      await this.adminSubscriptionAction(actor, trainerId, status);
      return;
    }
    await this.adminRpc(actor, 'admin_update_subscription', {
      p_trainer_id: trainerId,
      p_status: status,
      p_period_end: periodEnd ?? null,
    });
  },

  /**
   * Troca um personal existente para CORTESIA (plano cortesia_admin, 0 centavos). A Edge Function
   * admin-set-courtesy cancela o preapproval no Mercado Pago antes de gravar; se o MP falhar,
   * nada muda (o isento nunca fica com cobrança ativa).
   */
  async adminSetCourtesy(
    actor: UserProfile,
    trainerId: string
  ): Promise<'sem_preapproval' | 'ja_cancelado' | 'cancelado'> {
    return this.adminSubscriptionAction(actor, trainerId, 'cortesia');
  },

  /**
   * Ações do admin que tiram o personal da cobrança (cortesia, cancelar, inadimplente, excluir).
   * A Edge Function admin-set-courtesy cancela o preapproval no Mercado Pago antes de gravar;
   * se o MP falhar, nada muda.
   */
  async adminSubscriptionAction(
    actor: UserProfile,
    trainerId: string,
    action: 'cortesia' | 'cancelado' | 'inadimplente' | 'excluir'
  ): Promise<'sem_preapproval' | 'ja_cancelado' | 'cancelado'> {
    if (actor.role !== 'admin') {
      throw new Error('Acesso restrito ao administrador da plataforma.');
    }
    const supabase = requireSupabaseClient();
    const { data, error } = await supabase.functions.invoke('admin-set-courtesy', {
      body: { trainerId, action },
    });
    if (error || !data?.ok) {
      let code = data?.error as string | undefined;
      const ctx = (error as { context?: Response } | null)?.context;
      if (!code && ctx && typeof ctx.json === 'function') {
        code = await ctx
          .json()
          .then((b: { error?: string }) => b?.error)
          .catch(() => undefined);
      }
      if (code === 'mp_cancelamento_falhou') {
        throw new Error(
          'Não foi possível cancelar a assinatura no Mercado Pago. Nada foi alterado; tente de novo em instantes.'
        );
      }
      if (code === 'personal_nao_encontrado') {
        throw new Error('PERSONAL_NAO_ENCONTRADO');
      }
      throw new Error('Não foi possível alterar a assinatura agora. Tente novamente.');
    }
    return data.preapproval;
  },

  async adminListCourtesyGrants(actor: UserProfile): Promise<CourtesyGrant[]> {
    if (actor.role !== 'admin') {
      throw new Error('Acesso restrito ao administrador da plataforma.');
    }
    const supabase = requireSupabaseClient();
    const { data, error } = await supabase
      .from('courtesy_grants')
      .select('id, email, note, created_at, redeemed_at, revoked_at')
      .order('created_at', { ascending: false });
    if (error) {
      if (/courtesy_grants/i.test(error.message)) return [];
      throw new Error(error.message);
    }
    // M22: concessões pendentes de quem já tem conta (o cadastro não aplicou, ex.: havia MP)
    const pendingEmails = (data ?? [])
      .filter((row) => !row.redeemed_at && !row.revoked_at)
      .map((row) => String(row.email).toLowerCase());
    const userByEmail = new Map<string, string>();
    if (pendingEmails.length > 0) {
      const { data: profs } = await supabase
        .from('profiles')
        .select('id, email, role')
        .in('email', pendingEmails);
      for (const pr of profs ?? []) {
        if (pr.role === 'personal') userByEmail.set(String(pr.email).toLowerCase(), pr.id);
      }
    }
    return (data ?? []).map((row) => ({
      id: row.id,
      email: row.email,
      note: row.note ?? undefined,
      createdAt: row.created_at,
      redeemedAt: row.redeemed_at ?? undefined,
      revokedAt: row.revoked_at ?? undefined,
      existingUserId: userByEmail.get(String(row.email).toLowerCase()),
    }));
  },

  /** Pré-concede cortesia a um e-mail que ainda vai se cadastrar (nunca verá o Mercado Pago). */
  async adminCreateCourtesyGrant(actor: UserProfile, email: string, note?: string): Promise<void> {
    if (actor.role !== 'admin') {
      throw new Error('Acesso restrito ao administrador da plataforma.');
    }
    const supabase = requireSupabaseClient();
    const { error } = await supabase.rpc('admin_create_courtesy_grant', {
      p_email: email.trim().toLowerCase(),
      p_note: note?.trim() || null,
    });
    if (error) {
      if (/could not find the function|does not exist/i.test(error.message)) {
        throw new Error(
          'Ação indisponível: aplique a migração 011_courtesy_grants.sql no Supabase.'
        );
      }
      throw new Error(error.message.replace(/^USUARIO_EXISTENTE:\s*/, ''));
    }
  },

  /** Aplica a cortesia pendente de quem já tem conta: cancela o MP e marca a concessão. */
  async adminApplyPendingCourtesyGrant(
    actor: UserProfile,
    grantId: string,
    userId: string
  ): Promise<void> {
    await this.adminSubscriptionAction(actor, userId, 'cortesia');
    await this.adminRpc(actor, 'admin_redeem_courtesy_grant', {
      p_grant_id: grantId,
      p_user_id: userId,
    });
  },

  async adminRevokeCourtesyGrant(actor: UserProfile, grantId: string): Promise<void> {
    await this.adminRpc(actor, 'admin_revoke_courtesy_grant', { p_grant_id: grantId });
  },

  /** Exclui a assinatura cancelando antes o preapproval no Mercado Pago. */
  async adminDeleteSubscription(actor: UserProfile, trainerId: string): Promise<void> {
    await this.adminSubscriptionAction(actor, trainerId, 'excluir');
  },

  /**
   * Exclui o usuário (inclusive do Supabase Auth, pela RPC). Se for personal, cancela antes a
   * assinatura no Mercado Pago, para a cobrança não continuar depois da exclusão.
   */
  async adminDeleteUser(actor: UserProfile, userId: string, role?: UserRole): Promise<void> {
    if (actor.role !== 'admin') {
      throw new Error('Acesso restrito ao administrador da plataforma.');
    }
    if (role === 'personal') {
      try {
        await this.adminSubscriptionAction(actor, userId, 'excluir');
      } catch (err) {
        if (!(err instanceof Error && err.message === 'PERSONAL_NAO_ENCONTRADO')) throw err;
      }
    }
    await this.adminRpc(actor, 'admin_delete_user', { p_user_id: userId });
  },

  /** Contas do Supabase Auth sem perfil no app (cadastro travado/incompleto), só admin. */
  async adminListAuthOrphans(
    actor: UserProfile
  ): Promise<
    Array<{
      userId: string;
      email: string;
      createdAt: string;
      confirmed: boolean;
      signupRole: string;
    }>
  > {
    if (actor.role !== 'admin') {
      throw new Error('Acesso restrito ao administrador da plataforma.');
    }
    const supabase = requireSupabaseClient();
    const { data, error } = await supabase.rpc('admin_list_auth_orphans');
    if (error) {
      if (/could not find the function|does not exist/i.test(error.message)) return [];
      throw new Error(error.message);
    }
    return ((data ?? []) as Array<Record<string, string | null>>).map((r) => ({
      userId: String(r.user_id),
      email: String(r.email ?? ''),
      createdAt: String(r.created_at ?? ''),
      confirmed: Boolean(r.email_confirmed_at),
      signupRole: String(r.signup_role ?? ''),
    }));
  },

  async adminDeleteStudentRecord(actor: UserProfile, studentId: string): Promise<void> {
    await this.adminRpc(actor, 'admin_delete_student_record', { p_student_id: studentId });
  },

  /** Histórico COMPLETO de atividade de um usuário (RLS: somente admin lê activity_logs). */
  async listUserActivityLogs(
    actor: UserProfile,
    target: { userId?: string; email?: string }
  ): Promise<ActivityLog[]> {
    if (actor.role !== 'admin') {
      throw new Error('Acesso restrito ao administrador da plataforma.');
    }
    const supabase = requireSupabaseClient();
    let query = supabase
      .from('activity_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(1000);
    const email = target.email?.trim().toLowerCase();
    if (target.userId && email) {
      query = query.or(`user_id.eq.${target.userId},user_email.eq.${email}`);
    } else if (target.userId) {
      query = query.eq('user_id', target.userId);
    } else if (email) {
      query = query.eq('user_email', email);
    } else {
      return [];
    }
    const { data, error } = await query;
    if (error) throw new Error(error.message);
    return (data ?? []).map((row) => ({
      id: row.id,
      userId: row.user_id ?? undefined,
      userEmail: row.user_email ?? undefined,
      userName: row.user_name ?? undefined,
      userRole: row.user_role ?? undefined,
      eventType: row.event_type as ActivityEventType,
      action: row.action,
      details: (row.details as Record<string, unknown> | null) ?? {},
      createdAt: row.created_at,
    }));
  },

  async getAdminOverview(actor: UserProfile): Promise<AdminOverviewPayload> {
    if (actor.role !== 'admin') {
      throw new Error('Acesso restrito ao administrador da plataforma.');
    }
    const supabase = requireSupabaseClient();
    const missingTables: string[] = [];

    const [profRes, stRes, payRes, subRes, logRes, invRes] = await Promise.all([
      supabase.from('profiles').select('*').order('created_at', { ascending: false }),
      supabase.from('students').select('*').order('created_at', { ascending: false }),
      supabase.from('student_payments').select('*').order('due_date', { ascending: false }),
      supabase.from('trainer_subscriptions').select('*').order('created_at', { ascending: false }),
      supabase
        .from('activity_logs')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(250),
      supabase
        .from('trainer_invoices')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(500),
    ]);

    if (profRes.error) throw new Error(profRes.error.message);
    if (stRes.error) throw new Error(stRes.error.message);

    if (payRes.error) missingTables.push('student_payments (migração 003)');
    if (subRes.error) missingTables.push('trainer_subscriptions (migração 006)');
    if (logRes.error) missingTables.push('activity_logs (migração 006)');
    if (invRes.error) missingTables.push('trainer_invoices (migração 007)');

    const profiles: UserProfile[] = (profRes.data ?? []).map((row) => ({
      id: row.id,
      role: row.role as UserRole,
      fullName: row.full_name,
      email: row.email,
      phone: row.phone ?? undefined,
      cref: row.cref ?? undefined,
      createdAt: row.created_at ?? undefined,
      publicSlug: row.public_slug ?? undefined,
      bio: row.bio ?? undefined,
      specialties: row.specialties ?? undefined,
      city: row.city ?? undefined,
      instagram: row.instagram ?? undefined,
      publicProfileEnabled: Boolean(row.public_profile_enabled),
      discoverableInDirectory: Boolean(row.discoverable_in_directory),
      serviceMode: (row.service_mode as ServiceMode | null) ?? 'hibrido',
      monthlyPriceCents:
        row.monthly_price_cents !== null && row.monthly_price_cents !== undefined
          ? Number(row.monthly_price_cents)
          : null,
      avatarUrl: row.avatar_url ?? undefined,
      pixKey: row.pix_key ?? undefined,
      plansSummary: row.plans_summary ?? undefined,
      serviceLocation: row.service_location ?? undefined,
      trainerOnboardingCompleted: Boolean(row.trainer_onboarding_completed),
    }));

    const students = (stRes.data ?? []).map((row) => mapStudentRow(row));

    const todayIso = todayIsoLocal();
    const payments: StudentPayment[] = payRes.error
      ? []
      : (payRes.data ?? []).map((row) => {
          let status = row.status as PaymentStatus;
          if (status === 'pendente' && String(row.due_date) < todayIso) {
            status = 'atrasado';
          }
          return {
            id: row.id,
            trainerId: row.trainer_id,
            studentId: row.student_id,
            referenceMonth: row.reference_month,
            description: row.description,
            amountCents: Number(row.amount_cents),
            dueDate: row.due_date,
            status,
            paidAt: row.paid_at ?? undefined,
            paymentMethod: (row.payment_method as PaymentMethod | null) ?? undefined,
            pixKey: row.pix_key ?? undefined,
            checkoutUrl: row.checkout_url ?? undefined,
            receiptNote: row.receipt_note ?? undefined,
            createdAt: row.created_at,
          };
        });

    const subscriptions: TrainerSubscription[] = subRes.error
      ? []
      : (subRes.data ?? []).map((row) => ({
          id: row.id,
          trainerId: row.trainer_id,
          planCode: row.plan_code,
          status: row.status as TrainerSubscriptionStatus,
          monthlyAmountCents: Number(row.monthly_amount_cents ?? 0),
          trialEndsAt: row.trial_ends_at ?? undefined,
          currentPeriodStart: row.current_period_start ?? undefined,
          currentPeriodEnd: row.current_period_end ?? undefined,
          gracePeriodEndsAt: row.grace_period_ends_at ?? undefined,
          nextBillingDate: row.next_billing_date ?? undefined,
          cardLast4: row.card_last4 ?? undefined,
          provider: row.provider ?? undefined,
          createdAt: row.created_at,
        }));

    const invoices: TrainerInvoice[] = invRes.error
      ? []
      : (invRes.data ?? []).map((row) => mapTrainerInvoiceRow(row));

    const logs: ActivityLog[] = logRes.error
      ? []
      : (logRes.data ?? []).map((row) => ({
          id: row.id,
          userId: row.user_id ?? undefined,
          userEmail: row.user_email ?? undefined,
          userName: row.user_name ?? undefined,
          userRole: row.user_role ?? undefined,
          eventType: row.event_type as ActivityEventType,
          action: row.action,
          details: (row.details as Record<string, unknown> | null) ?? {},
          createdAt: row.created_at,
        }));

    return {
      profiles,
      students,
      payments,
      subscriptions,
      invoices,
      logs,
      missingTables,
    };
  },

  // --------------------------------------------------------------------------
  // ASSINATURA DO PERSONAL + HARD PAYWALL + BYPASS DO DONO + MERCADO PAGO
  // --------------------------------------------------------------------------
  async getMySubscriptionStatus(actor: UserProfile): Promise<TrainerSubscriptionAccess> {
    // Cache offline só com o necessário para liberar o painel (sem dados do cartão)
    const toCache = (full: TrainerSubscriptionAccess): TrainerSubscriptionAccess => ({
      ...full,
      cardBrand: undefined,
      cardLast4: undefined,
      cardExpMonth: undefined,
      cardExpYear: undefined,
      managePaymentUrl: undefined,
    });
    if (isBrowserOnline()) {
      try {
        const full = await this.getMySubscriptionStatusOnline(actor);
        if (!viewAsReadOnly) cacheSet(actor.id, 'subscription', toCache(full));
        return full;
      } catch (err) {
        if (!isNetworkError(err)) throw err;
      }
    }
    // Status da assinatura vale pouco tempo offline: ex-assinante não usa o app por semanas sem rede
    const cached = cacheGet<TrainerSubscriptionAccess>(
      actor.id,
      'subscription',
      SUBSCRIPTION_CACHE_MAX_AGE_MS
    );
    if (cached) return cached;
    throw new OfflineError();
  },

  async getMySubscriptionStatusOnline(actor: UserProfile): Promise<TrainerSubscriptionAccess> {
    return (async () => {
      // Bypass do dono no frontend (espelhado no backend por public.is_owner_exempt())
      if (isOwnerExempt(actor)) {
        return {
          isExempt: true,
          hasAccess: true,
          status: 'cortesia',
          planCode: 'owner_exempt',
          monthlyAmountCents: 0,
          provider: 'manual',
        };
      }

      if (actor.role !== 'personal') {
        return {
          isExempt: true,
          hasAccess: true,
          status: 'cortesia',
          planCode: 'student_included',
          monthlyAmountCents: 0,
        };
      }

      const supabase = requireSupabaseClient();
      const { data, error } = await supabase.rpc('get_my_subscription_status');
      // Sem rede: não cair no fallback "sem assinatura" (usa o último status em cache)
      if (error && isNetworkError(error)) throw new OfflineError();
      if (!error && data) {
        const row = Array.isArray(data) ? data[0] : data;
        if (row) {
          return {
            isExempt: Boolean(row.is_exempt),
            hasAccess: Boolean(row.has_access),
            status: (row.status as TrainerSubscriptionStatus) || 'sem_assinatura',
            planCode: row.plan_code || BILLING_CONFIG.planCode,
            monthlyAmountCents: Number(
              row.monthly_amount_cents ?? BILLING_CONFIG.monthlyPriceCents
            ),
            trialEndsAt: row.trial_ends_at ?? undefined,
            currentPeriodEnd: row.current_period_end ?? undefined,
            nextBillingDate: row.next_billing_date ?? undefined,
            gracePeriodEndsAt: row.grace_period_ends_at ?? undefined,
            lastPaymentFailureReason: row.last_payment_failure_reason ?? undefined,
            retryAttempts: Number(row.retry_attempts ?? 0),
            provider: row.provider ?? BILLING_CONFIG.provider,
            managePaymentUrl: row.manage_payment_url ?? undefined,
            cardBrand: row.card_brand ?? undefined,
            cardLast4: row.card_last4 ?? undefined,
            cardExpMonth: row.card_exp_month ?? undefined,
            cardExpYear: row.card_exp_year ?? undefined,
          };
        }
      }

      // Fallback (fail-closed): sem a RPC da migração 007, só libera assinatura ativa/cortesia vigente
      const { data: sub } = await supabase
        .from('trainer_subscriptions')
        .select('*')
        .eq('trainer_id', actor.id)
        .maybeSingle();

      if (sub && (sub.status === 'ativo' || sub.status === 'cortesia')) {
        // 'ativo' só vale com período pago vigente; prazo nulo é exclusivo da cortesia
        const periodEnd = sub.current_period_end
          ? new Date(sub.current_period_end).getTime()
          : null;
        const valid = sub.status === 'cortesia' || (periodEnd !== null && periodEnd > Date.now());
        return {
          isExempt: sub.status === 'cortesia',
          hasAccess: valid,
          status: sub.status as TrainerSubscriptionStatus,
          planCode: sub.plan_code || BILLING_CONFIG.planCode,
          monthlyAmountCents: Number(sub.monthly_amount_cents ?? BILLING_CONFIG.monthlyPriceCents),
          currentPeriodEnd: sub.current_period_end ?? undefined,
          provider: sub.provider ?? BILLING_CONFIG.provider,
        };
      }

      return {
        isExempt: false,
        hasAccess: false,
        status: (sub?.status as TrainerSubscriptionStatus) || 'sem_assinatura',
        planCode: BILLING_CONFIG.planCode,
        monthlyAmountCents: BILLING_CONFIG.monthlyPriceCents,
        provider: BILLING_CONFIG.provider,
      };
    })();
  },

  /**
   * Abre o checkout do Mercado Pago (assinatura recorrente R$ 39,90/mês + 7 dias grátis).
   * A Edge Function `create-mp-subscription` guarda o Access Token no servidor e devolve o
   * `init_point`. O app nunca vê nem armazena dados de cartão (PCI via Mercado Pago).
   */
  async startTrainerCheckout(): Promise<{
    checkoutUrl: string | null;
    alreadyActive?: boolean;
    pendingSetup?: boolean;
    message?: string;
  }> {
    const supabase = requireSupabaseClient();
    const { data, error } = await supabase.functions.invoke(BILLING_CONFIG.checkoutFunction, {
      body: { action: 'subscribe' },
    });
    if (!error && data?.alreadyActive) {
      return { checkoutUrl: null, alreadyActive: true };
    }
    if (!error && data?.url) {
      void this.logActivity('pagamento', 'Checkout Mercado Pago aberto', {});
      return { checkoutUrl: String(data.url) };
    }
    // M23: mostra o motivo real
    let code = data?.error as string | undefined;
    const ctx = (error as { context?: Response } | null)?.context;
    if (!code && ctx && typeof ctx.json === 'function') {
      code = await ctx
        .json()
        .then((b: { error?: string }) => b?.error)
        .catch(() => undefined);
    }
    const messages: Record<string, string> = {
      nao_autenticado: 'Sua sessão expirou. Entre novamente para continuar o pagamento.',
      somente_personal: 'A assinatura é só para contas de personal trainer.',
      mercadopago_erro: 'O Mercado Pago não respondeu agora. Tente novamente em alguns minutos.',
      mercadopago_nao_configurado:
        'O pagamento pelo Mercado Pago está sendo ativado. Tente novamente mais tarde ou fale com o suporte FOC Forma.',
      email_ausente: 'Sua conta está sem e-mail. Fale com o suporte FOC Forma.',
      pagador_igual_recebedor:
        'O Mercado Pago não aceita pagar com o mesmo e-mail da conta que recebe. Use outra conta de e-mail.',
      cpf_obrigatorio:
        'Registre seu CPF no painel (Configuração inicial) antes de assinar. Cada CPF pode ter uma conta.',
    };
    if (!code && !isBrowserOnline()) {
      return { checkoutUrl: null, message: 'Sem conexão com a internet. Conecte-se para pagar.' };
    }
    return {
      checkoutUrl: null,
      pendingSetup: code === 'mercadopago_nao_configurado',
      message:
        (code && messages[code]) || 'Não foi possível abrir o pagamento agora. Tente novamente.',
    };
  },

  /** Link seguro do Mercado Pago para trocar o cartão / gerenciar a assinatura. */
  async getManagePaymentUrl(access?: TrainerSubscriptionAccess | null): Promise<string> {
    if (access?.managePaymentUrl) return access.managePaymentUrl;
    try {
      const supabase = requireSupabaseClient();
      const { data, error } = await supabase.functions.invoke(BILLING_CONFIG.checkoutFunction, {
        body: { action: 'manage' },
      });
      if (!error && data?.url) return String(data.url);
    } catch {
      // usa o link padrão abaixo
    }
    return BILLING_CONFIG.managePaymentFallbackUrl;
  },

  /** Histórico de cobranças da assinatura do próprio personal (RLS: só as dele). */
  async listMyInvoices(actor: UserProfile): Promise<TrainerInvoice[]> {
    if (actor.role !== 'personal' && actor.role !== 'admin') return [];
    const supabase = requireSupabaseClient();
    const { data, error } = await supabase
      .from('trainer_invoices')
      .select('*')
      .eq('trainer_id', actor.id)
      .order('created_at', { ascending: false })
      .limit(36);
    if (error) return [];
    return (data ?? []).map((row) => mapTrainerInvoiceRow(row));
  },
  // --------------------------------------------------------------------------
  // Web Push e preferências de notificação (migração 010)
  // --------------------------------------------------------------------------

  async savePushSubscription(input: {
    endpoint: string;
    p256dh: string;
    auth: string;
    deviceType: 'android' | 'ios' | 'desktop' | 'outro';
    userAgent?: string;
  }): Promise<void> {
    const supabase = requireSupabaseClient();
    const { data: sessionData } = await supabase.auth.getUser();
    const userId = sessionData.user?.id;
    if (!userId) throw new Error('Sessão expirada. Entre novamente.');
    const { error } = await supabase.from('push_subscriptions').upsert(
      {
        user_id: userId,
        endpoint: input.endpoint,
        p256dh: input.p256dh,
        auth: input.auth,
        device_type: input.deviceType,
        user_agent: input.userAgent ?? null,
        last_used_at: new Date().toISOString(),
        failure_count: 0,
      },
      { onConflict: 'endpoint' }
    );
    if (error) throw new Error(error.message);
  },

  async removePushSubscription(endpoint: string): Promise<void> {
    const supabase = requireSupabaseClient();
    const { error } = await supabase.from('push_subscriptions').delete().eq('endpoint', endpoint);
    if (error) throw new Error(error.message);
  },

  async getNotificationPreferences(): Promise<NotificationPreferences> {
    const supabase = requireSupabaseClient();
    const { data } = await supabase.auth.getUser();
    const userId = data.user?.id;
    if (!userId) return { ...DEFAULT_NOTIFICATION_PREFERENCES };
    const { data: row } = await supabase
      .from('notification_preferences')
      .select('push_enabled, treino_finalizado, lembrete_treino, pagamento, convite')
      .eq('user_id', userId)
      .maybeSingle();
    if (!row) return { ...DEFAULT_NOTIFICATION_PREFERENCES };
    return {
      pushEnabled: row.push_enabled !== false,
      treinoFinalizado: row.treino_finalizado !== false,
      lembreteTreino: row.lembrete_treino !== false,
      pagamento: row.pagamento !== false,
      convite: row.convite !== false,
    };
  },

  async updateNotificationPreferences(prefs: NotificationPreferences): Promise<void> {
    const supabase = requireSupabaseClient();
    const { data } = await supabase.auth.getUser();
    const userId = data.user?.id;
    if (!userId) throw new Error('Sessão expirada. Entre novamente.');
    const { error } = await supabase.from('notification_preferences').upsert(
      {
        user_id: userId,
        push_enabled: prefs.pushEnabled,
        treino_finalizado: prefs.treinoFinalizado,
        lembrete_treino: prefs.lembreteTreino,
        pagamento: prefs.pagamento,
        convite: prefs.convite,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id' }
    );
    if (error) throw new Error(error.message);
  },

  /**
   * Dispara um evento de notificação no servidor (fire-and-forget).
   * O destinatário é derivado no servidor; falhas nunca interrompem o fluxo do usuário.
   */
  async notifyEvent(
    kind: 'treino_finalizado',
    payload: Record<string, unknown> = {}
  ): Promise<void> {
    try {
      const supabase = requireSupabaseClient();
      await supabase.functions.invoke('send-push-notification', {
        body: { event: kind, ...payload },
      });
    } catch {
      // silencioso: push é um extra
    }
  },

  // --------------------------------------------------------------------------
  // "VER COMO" DO ADMIN (somente leitura, sem sessão do outro usuário)
  // --------------------------------------------------------------------------
  /**
   * Perfil do personal/aluno que o admin quer ver. Lido com a sessão do PRÓPRIO admin (RLS de
   * leitura do admin); nenhuma credencial ou sessão do outro usuário é criada.
   */
  async getViewAsUser(actor: UserProfile, userId: string): Promise<UserProfile> {
    if (actor.role !== 'admin') {
      throw new Error('Acesso restrito ao administrador da plataforma.');
    }
    const supabase = requireSupabaseClient();
    const { data: profile, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!profile || (profile.role !== 'personal' && profile.role !== 'aluno')) {
      throw new Error('Usuário não encontrado para o modo Ver como.');
    }
    let studentRecordId: string | undefined;
    if (profile.role === 'aluno') {
      const { data: st } = await supabase
        .from('students')
        .select('id')
        .eq('user_id', userId)
        .maybeSingle();
      studentRecordId = st?.id;
    }
    // cpfRegistered indefinido: o modo de teste não força o onboarding de CPF
    return profileRowToUser(profile, profile.email, studentRecordId, undefined);
  },

  setViewAsReadOnly(on: boolean): void {
    viewAsReadOnly = on;
  },

  isViewAsReadOnly(): boolean {
    return viewAsReadOnly;
  },
};

// Modo "Ver como": tudo que grava é bloqueado no cliente (o banco já não deixa o admin gravar
// dados de personal/aluno pelas políticas RLS de leitura). Leituras seguem normais.
const READ_METHOD =
  /^(list|get|is|subscribe|map|offlineRead|validate|wait|setViewAsReadOnly|signOut|signIn|onSignedOut)/;
const SILENT_IN_VIEW_AS = new Set([
  'logActivity',
  'flushPendingCheckins',
  'notifyEvent',
  'notifyConsultoria',
]);
export const VIEW_AS_READ_ONLY_ERROR =
  'Modo Ver como é somente leitura: nada pode ser criado, editado ou excluído.';
const mutableService = dataService as unknown as Record<string, unknown>;
for (const key of Object.keys(mutableService)) {
  const original = mutableService[key];
  if (typeof original !== 'function' || READ_METHOD.test(key)) continue;
  mutableService[key] = function (this: unknown, ...args: unknown[]) {
    if (viewAsReadOnly) {
      if (SILENT_IN_VIEW_AS.has(key)) return Promise.resolve(undefined);
      return Promise.reject(new Error(VIEW_AS_READ_ONLY_ERROR));
    }
    return (original as (...a: unknown[]) => unknown).apply(this, args);
  };
}
