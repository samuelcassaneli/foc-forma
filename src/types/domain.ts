export type UserRole = 'personal' | 'aluno' | 'admin';

export type ActivityEventType =
  | 'cadastro'
  | 'login'
  | 'convite'
  | 'pagamento'
  | 'erro'
  | 'onboarding'
  | 'solicitacao'
  | 'sistema';

export type Sex = 'M' | 'F';

export type StudentStatus = 'ativo' | 'pausado';

export type InviteStatus = 'pendente' | 'ativo';

export type ServiceMode = 'presencial' | 'online' | 'hibrido';

export type TrainingRequestStatus = 'pendente' | 'aprovada' | 'recusada';

export type AssessmentProtocol = 'pollock_3' | 'pollock_7';

export type PhotoAngle = 'frente' | 'lateral' | 'costas';

export type MediaType = 'gif' | 'video' | 'svg_fallback';

export type MuscleGroup =
  | 'Peito'
  | 'Costas'
  | 'Pernas'
  | 'Glúteos'
  | 'Ombros'
  | 'Bíceps'
  | 'Tríceps'
  | 'Abdômen'
  | 'Panturrilha'
  | 'Mobilidade';

export interface UserProfile {
  id: string;
  role: UserRole;
  fullName: string;
  email: string;
  phone?: string;
  cref?: string;
  /** Personal: CPF já registrado em profile_sensitive (o número nunca vem ao cliente). */
  cpfRegistered?: boolean;
  createdAt?: string;
  studentRecordId?: string; // quando role === 'aluno', vincula ao registro em students
  /** Conta dupla: ficha de aluno vinculada a esta conta de personal/admin (students.user_id). */
  ownStudentRecordId?: string;
  /** Conta dupla: personal responsável pela ficha acima (igual ao id = aluno de si mesmo). */
  ownStudentTrainerId?: string;
  /** Conta dupla em modo aluno: papel real da conta no banco (role aqui vira 'aluno' só na tela). */
  accountRole?: UserRole;
  /** Conta dupla em modo aluno: a ficha é dele mesmo (sem cobrança nem consultoria consigo). */
  selfCoached?: boolean;
  /** Aluno: nascimento e sexo informados por ele mesmo no onboarding (vazio = não informado). */
  birthDate?: string;
  sex?: Sex;
  publicSlug?: string;
  bio?: string;
  specialties?: string[];
  city?: string;
  neighborhood?: string;
  latitude?: number | null;
  longitude?: number | null;
  instagram?: string;
  publicProfileEnabled?: boolean;
  discoverableInDirectory?: boolean;
  serviceMode?: ServiceMode;
  monthlyPriceCents?: number | null;
  avatarUrl?: string;
  pixKey?: string;
  pixReceiverName?: string;
  plansSummary?: string;
  serviceLocation?: string;
  trainerOnboardingCompleted?: boolean;
}

export interface LinkedTrainerSummary {
  id: string;
  fullName: string;
  cref?: string;
  city?: string;
  avatarUrl?: string;
  specialties: string[];
  serviceLocation?: string;
}

export interface StudentOnboardingData {
  // Opcionais desde a simplificação (11/dez): vazio = o aluno não informou (nada presumido)
  experienceLevel?: 'Iniciante' | 'Intermediário' | 'Avançado';
  availableDays: string[]; // Ex.: ['Seg', 'Qua', 'Sex']
  preferredTime?: 'Manhã' | 'Tarde' | 'Noite' | 'Flexível';
  trainingLocation?: 'Academia' | 'Em casa' | 'Condomínio' | 'Híbrido';
  weightKg?: number;
  heightCm?: number;
  injuries: string;
  medications: string;
  medicalRestrictions: string;
  parqCleared: boolean;
  notes?: string;
}

export interface Student {
  id: string;
  trainerId: string;
  userId?: string;
  fullName: string;
  email: string;
  phone: string;
  /** Vazio = ainda não informado pelo aluno (nunca preenchido com valor inventado). */
  birthDate?: string; // YYYY-MM-DD
  sex?: Sex;
  status: StudentStatus;
  planName: string; // Ex.: "Presencial 3x/semana", "Consultoria Híbrida"
  frequencyPerWeek: number | null;
  goal: string;
  nextAssessmentDue: string; // YYYY-MM-DD
  notes?: string;
  inviteToken?: string;
  inviteStatus?: InviteStatus;
  invitedAt?: string;
  onboardingCompleted?: boolean;
  onboardingCompletedAt?: string;
  onboardingData?: StudentOnboardingData;
  lgpdHealthConsent: boolean;
  lgpdHealthConsentAt?: string;
  lgpdPhotoConsent: boolean;
  lgpdPhotoConsentAt?: string;
  createdAt: string;
}

export interface StudentInviteInfo {
  studentId: string;
  studentName: string;
  studentEmail: string;
  goal: string;
  planName: string;
  inviteStatus: InviteStatus;
  trainerId: string;
  trainerName: string;
  trainerCref?: string;
  trainerCity?: string;
  trainerSpecialties: string[];
}

export interface TrainingRequest {
  id: string;
  trainerId: string;
  requesterName: string;
  requesterEmail: string;
  requesterPhone: string;
  goal: string;
  availability?: string;
  message?: string;
  status: TrainingRequestStatus;
  studentId?: string;
  createdAt: string;
  reviewedAt?: string;
}

export interface TrainerReview {
  id: string;
  studentName: string;
  rating: number;
  comment?: string;
  createdAt: string;
}

export type TrainerSubscriptionStatus =
  | 'pendente'
  | 'sem_assinatura'
  | 'trial'
  | 'ativo'
  | 'em_carencia'
  | 'inadimplente'
  | 'cancelado'
  | 'cortesia';

/** Estado de acesso do personal (PCI-safe: apenas marca/últimos 4/validade do cartão, nunca o número). */
export interface TrainerSubscriptionAccess {
  isExempt: boolean;
  hasAccess: boolean;
  status: TrainerSubscriptionStatus;
  planCode: string;
  monthlyAmountCents: number;
  trialEndsAt?: string;
  currentPeriodEnd?: string;
  nextBillingDate?: string;
  gracePeriodEndsAt?: string;
  lastPaymentFailureReason?: string;
  retryAttempts?: number;
  provider?: string;
  managePaymentUrl?: string;
  cardBrand?: string;
  cardLast4?: string;
  cardExpMonth?: number;
  cardExpYear?: number;
  /** Sem rede e sem status em cache: acesso liberado sem confirmação (servidor ainda exige). */
  offlineUnknown?: boolean;
}

export interface TrainerSubscription {
  id: string;
  trainerId: string;
  planCode: string;
  status: TrainerSubscriptionStatus;
  monthlyAmountCents: number;
  trialEndsAt?: string;
  currentPeriodStart?: string;
  currentPeriodEnd?: string;
  gracePeriodEndsAt?: string;
  nextBillingDate?: string;
  cardLast4?: string;
  provider?: string;
  createdAt: string;
}

export type TrainerInvoiceStatus = 'aprovado' | 'pendente' | 'falhou' | 'estornado';

export interface TrainerInvoice {
  id: string;
  trainerId: string;
  amountCents: number;
  status: TrainerInvoiceStatus;
  paymentMethod?: string;
  cardBrand?: string;
  cardLast4?: string;
  failureReason?: string;
  paidAt?: string;
  billingPeriodStart?: string;
  billingPeriodEnd?: string;
  createdAt: string;
}

export interface ActivityLog {
  id: string;
  userId?: string;
  userEmail?: string;
  userName?: string;
  userRole?: string;
  eventType: ActivityEventType;
  action: string;
  details: Record<string, unknown>;
  createdAt: string;
}

export interface AdminOverviewPayload {
  profiles: UserProfile[];
  students: Student[];
  payments: StudentPayment[];
  subscriptions: TrainerSubscription[];
  invoices: TrainerInvoice[];
  logs: ActivityLog[];
  missingTables: string[];
}

export interface Exercise {
  id: string;
  trainerId?: string | null;
  exercisedbId?: string;
  namePt: string;
  nameEn?: string;
  muscleGroup: MuscleGroup;
  secondaryMuscles: string[];
  equipment: string;
  mediaUrl?: string;
  mediaType: MediaType;
  posterUrl?: string;
  fallbackMediaUrl?: string;
  isCustomUpload: boolean;
  attribution?: string;
  stepsPt: string[];
  commonMistakesPt: string[];
  /** Padrão biomecânico usado pelo fallback animado SVG offline */
  animationPattern:
    | 'press'
    | 'squat'
    | 'hinge'
    | 'pull'
    | 'curl'
    | 'extension'
    | 'core'
    | 'calf';
}

export interface WorkoutExerciseItem {
  id: string;
  exerciseId: string;
  sortOrder: number;
  sets: number;
  reps: string;
  loadKg: number;
  restSeconds: number;
  notes?: string;
}

export interface WorkoutDay {
  alternativeForCode?: string;
  id: string;
  code: string; // 'A', 'B', 'C'
  name: string;
  weekdayHint: string;
  sortOrder: number;
  exercises: WorkoutExerciseItem[];
}

export interface WorkoutPlan {
  id: string;
  trainerId: string;
  studentId: string;
  title: string;
  objective: string;
  active: boolean;
  startsAt: string;
  endsAt?: string;
  days: WorkoutDay[];
}

export interface WorkoutCheckin {
  id: string;
  studentId: string;
  workoutDayId: string;
  workoutExerciseId: string;
  exerciseId: string;
  performedDate: string; // YYYY-MM-DD
  completed: boolean;
  actualLoadKg: number;
  actualReps: string;
  setsCompleted?: number;
  durationSeconds?: number;
  rpe?: number;
  studentNote?: string;
  createdAt: string;
}

export type PaymentStatus =
  | 'pago'
  | 'pendente'
  | 'atrasado'
  | 'aguardando_confirmacao';

export type PaymentMethod = 'pix' | 'cartao' | 'dinheiro' | 'transferencia';

export interface StudentPayment {
  id: string;
  trainerId: string;
  studentId: string;
  referenceMonth: string; // YYYY-MM
  description: string;
  amountCents: number;
  dueDate: string; // YYYY-MM-DD
  status: PaymentStatus;
  paidAt?: string;
  paymentMethod?: PaymentMethod;
  pixKey?: string;
  pixReceiverName?: string;
  pixCity?: string;
  bankQrMode?: 'system' | 'bank';
  bankQrPath?: string;
  bankQrPayload?: string;
  checkoutUrl?: string;
  receiptNote?: string;
  createdAt: string;
}

export interface WorkoutTemplate {
  id: string;
  trainerId: string;
  title: string;
  objective: string;
  category: string;
  days: WorkoutDay[];
  createdAt: string;
}

export interface CommunityPost {
  id: string;
  trainerId: string;
  authorId: string;
  authorName: string;
  authorRole: UserRole;
  category: 'treino' | 'conquista' | 'aviso' | 'desafio';
  content: string;
  cheersCount: number;
  createdAt: string;
}

export interface CommunityChallenge {
  id: string;
  trainerId: string;
  title: string;
  description: string;
  metric: 'treinos' | 'volume_kg';
  targetValue: number;
  startsAt: string;
  endsAt: string;
  participantStudentIds: string[];
  createdAt: string;
}

export interface HomeSession {
  id: string;
  trainerId: string;
  title: string;
  description: string;
  sessionType: 'gravado' | 'live';
  durationMinutes: number;
  level: string;
  equipment: string;
  videoUrl?: string;
  scheduledAt?: string;
  createdAt: string;
}

export interface PublicTrainerProfile {
  id: string;
  fullName: string;
  cref?: string;
  bio?: string;
  specialties: string[];
  city?: string;
  /** Bairro e coordenadas APROXIMADAS (arredondadas ~1 km) — o endereço exato nunca é exposto. */
  neighborhood?: string;
  latitude?: number | null;
  longitude?: number | null;
  instagram?: string;
  phone?: string;
  publicSlug: string;
  serviceMode: ServiceMode;
  monthlyPriceCents?: number | null;
  discoverableInDirectory?: boolean;
  avatarUrl?: string;
  plansSummary?: string;
  serviceLocation?: string;
  ratingAvg: number;
  ratingCount: number;
}

export interface Anamnesis {
  goals: string;
  injuries: string;
  medications: string;
  activityLevel: 'Sedentário' | 'Iniciante' | 'Intermediário' | 'Avançado';
  sleepHours: number;
  parqCleared: boolean;
}

export interface Circumferences {
  chestCm?: number;
  waistCm?: number;
  abdomenCm?: number;
  hipCm?: number;
  rightArmCm?: number;
  leftArmCm?: number;
  rightThighCm?: number;
  leftThighCm?: number;
  calfCm?: number;
}

export interface Skinfolds {
  chestMm?: number; // Peitoral
  midaxillaryMm?: number; // Axilar média
  tricepsMm?: number; // Tricipital
  subscapularMm?: number; // Subescapular
  abdomenMm?: number; // Abdominal
  suprailiacMm?: number; // Supra-ilíaca
  thighMm?: number; // Coxa
}

export interface BodyCompositionResult {
  bmi: number;
  bmiClassification: string;
  bodyDensity: number;
  bodyFatPercent: number;
  bodyFatClassification: string;
  fatMassKg: number;
  leanMassKg: number;
  waistHipRatio?: number;
  waistHipRisk?: string;
  skinfoldSumMm: number;
}

export interface AssessmentPhoto {
  id: string;
  assessmentId: string;
  studentId: string;
  angle: PhotoAngle;
  url: string;
  consentVerified: boolean;
  takenAt: string;
}

export interface PhysicalAssessment {
  id: string;
  trainerId: string;
  studentId: string;
  assessedAt: string; // YYYY-MM-DD
  protocol: AssessmentProtocol;
  anamnesis: Anamnesis;
  weightKg: number;
  heightCm: number;
  circumferences: Circumferences;
  skinfolds: Skinfolds;
  composition: BodyCompositionResult;
  recommendations: string;
  photos: AssessmentPhoto[];
  createdAt: string;
}

export interface LgpdConsentRecord {
  id: string;
  studentId: string;
  scope: 'dados_saude' | 'fotos_evolucao';
  granted: boolean;
  termsVersion: string;
  recordedAt: string;
}

/** Cortesia pré-concedida pelo dono a um e-mail (migração 011). */
export interface CourtesyGrant {
  id: string;
  email: string;
  note?: string;
  createdAt: string;
  redeemedAt?: string;
  revokedAt?: string;
  /** Personal que já tem conta com este e-mail (concessão ainda não aplicada). */
  existingUserId?: string;
}

export type ConsultoriaModo = 'online' | 'presencial';
export type ConsultoriaStatus = 'solicitada' | 'confirmada' | 'recusada' | 'cancelada' | 'realizada';

/** Consultoria agendada (migração 024). Link/local só existem depois da confirmação. */
export interface Consultoria {
  id: string;
  personalId: string;
  alunoId: string;
  alunoNome: string;
  alunoEmail: string;
  personalNome: string;
  dataHora: string;
  duracaoMin: number;
  modo: ConsultoriaModo;
  status: ConsultoriaStatus;
  linkReuniao?: string;
  local?: string;
  objetivo: string;
  respostaPersonal?: string;
  horarioSugerido?: string;
  motivoCancelamento?: string;
  canceladoPor?: string;
  anotacoesPersonal?: string;
  criadoPor: 'aluno' | 'personal';
  realizadaEm?: string;
  createdAt: string;
}

export interface WorkoutFeedbackReview {
  studentId: string;
  performedDate: string;
  readSignature: string;
  reply: string;
  resolved: boolean;
  updatedAt: string;
}
