export type UserRole = 'personal' | 'aluno';

export type Sex = 'M' | 'F';

export type StudentStatus = 'ativo' | 'pausado';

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
  studentRecordId?: string; // quando role === 'aluno', vincula ao registro em students
  publicSlug?: string;
  bio?: string;
  specialties?: string[];
  city?: string;
  instagram?: string;
  publicProfileEnabled?: boolean;
}

export interface Student {
  id: string;
  trainerId: string;
  userId?: string;
  fullName: string;
  email: string;
  phone: string;
  birthDate: string; // YYYY-MM-DD
  sex: Sex;
  status: StudentStatus;
  planName: string; // Ex.: "Presencial 3x/semana", "Consultoria Híbrida" (sem valores monetários públicos)
  frequencyPerWeek: number;
  goal: string;
  nextAssessmentDue: string; // YYYY-MM-DD
  notes?: string;
  lgpdHealthConsent: boolean;
  lgpdHealthConsentAt?: string;
  lgpdPhotoConsent: boolean;
  lgpdPhotoConsentAt?: string;
  createdAt: string;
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
  instagram?: string;
  phone?: string;
  publicSlug: string;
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
