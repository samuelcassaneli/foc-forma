import {
  createDemoAssessments,
  DEMO_CHECKINS,
  DEMO_EXERCISES,
  DEMO_LGPD_CONSENTS,
  DEMO_STUDENTS,
  DEMO_TRAINER_ID,
  DEMO_USERS,
  DEMO_WORKOUT_PLANS,
} from '../data/demoSeed';
import { calculateAge, calculateBodyComposition } from '../domain/assessment';
import { getSupabaseClient, isSupabaseConfigured } from '../lib/supabase';
import type {
  AssessmentPhoto,
  Exercise,
  LgpdConsentRecord,
  PhotoAngle,
  PhysicalAssessment,
  Student,
  UserProfile,
  UserRole,
  WorkoutCheckin,
  WorkoutPlan,
} from '../types/domain';

const STORAGE_KEY = 'foc_forma_store_v1';
const SESSION_KEY = 'foc_forma_session_v1';

interface LocalStoreState {
  users: Array<UserProfile & { password?: string }>;
  students: Student[];
  exercises: Exercise[];
  workoutPlans: WorkoutPlan[];
  checkins: WorkoutCheckin[];
  assessments: PhysicalAssessment[];
  lgpdConsents: LgpdConsentRecord[];
}

function createInitialState(): LocalStoreState {
  return {
    users: DEMO_USERS.map((u) => ({ ...u, password: u.passwordHint })),
    students: structuredClone(DEMO_STUDENTS),
    exercises: structuredClone(DEMO_EXERCISES),
    workoutPlans: structuredClone(DEMO_WORKOUT_PLANS),
    checkins: structuredClone(DEMO_CHECKINS),
    assessments: createDemoAssessments(),
    lgpdConsents: structuredClone(DEMO_LGPD_CONSENTS),
  };
}

function loadStore(): LocalStoreState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const initial = createInitialState();
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(initial));
      return initial;
    }
    return JSON.parse(raw) as LocalStoreState;
  } catch {
    return createInitialState();
  }
}

function saveStore(state: LocalStoreState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // fallback silencioso se quota excedida
  }
}

function generateId(prefix: string): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
}

export function resetDemoStore(): void {
  const initial = createInitialState();
  saveStore(initial);
}

/**
 * Camada unificada de dados (Auth + CRUD + RLS local espelhando Postgres RLS).
 * - Quando VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY estiverem configuradas,
 *   utiliza Supabase Auth + Postgres + Storage.
 * - Enquanto não estiverem configuradas, opera no Modo Demo Local com isolamento
 *   estrito por perfil (personal vê apenas seus alunos; aluno vê apenas seus dados).
 */
export const dataService = {
  isSupabaseReady(): boolean {
    return isSupabaseConfigured;
  },

  async getSessionUser(): Promise<UserProfile | null> {
    const supabase = getSupabaseClient();
    if (supabase) {
      const { data } = await supabase.auth.getUser();
      if (!data.user) return null;
      const { data: profile } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', data.user.id)
        .single();
      if (!profile) return null;

      let studentRecordId: string | undefined;
      if (profile.role === 'aluno') {
        const { data: st } = await supabase
          .from('students')
          .select('id')
          .eq('user_id', data.user.id)
          .maybeSingle();
        studentRecordId = st?.id;
      }

      return {
        id: profile.id,
        role: profile.role as UserRole,
        fullName: profile.full_name,
        email: profile.email,
        phone: profile.phone ?? undefined,
        cref: profile.cref ?? undefined,
        studentRecordId,
      };
    }

    try {
      const raw = window.localStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      return JSON.parse(raw) as UserProfile;
    } catch {
      return null;
    }
  },

  async signIn(email: string, password: string): Promise<UserProfile> {
    const cleanEmail = email.trim().toLowerCase();
    const supabase = getSupabaseClient();
    if (supabase) {
      const { error } = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password,
      });
      if (error) {
        throw new Error('E-mail ou senha inválidos. Verifique suas credenciais.');
      }
      const user = await this.getSessionUser();
      if (!user) throw new Error('Perfil não encontrado para este usuário.');
      return user;
    }

    const store = loadStore();
    const found = store.users.find(
      (u) => u.email.toLowerCase() === cleanEmail && (!u.password || u.password === password)
    );
    if (!found) {
      throw new Error('E-mail ou senha inválidos. No modo demo use uma das contas abaixo.');
    }
    const profile: UserProfile = {
      id: found.id,
      role: found.role,
      fullName: found.fullName,
      email: found.email,
      phone: found.phone,
      cref: found.cref,
      studentRecordId: found.studentRecordId,
      isDemo: found.isDemo,
    };
    window.localStorage.setItem(SESSION_KEY, JSON.stringify(profile));
    return profile;
  },

  async signUpPersonal(input: {
    fullName: string;
    email: string;
    password: string;
    cref?: string;
    phone?: string;
  }): Promise<UserProfile> {
    const cleanEmail = input.email.trim().toLowerCase();
    const supabase = getSupabaseClient();
    if (supabase) {
      const { data, error } = await supabase.auth.signUp({
        email: cleanEmail,
        password: input.password,
      });
      if (error || !data.user) {
        throw new Error(error?.message || 'Não foi possível criar sua conta.');
      }
      const { error: profErr } = await supabase.from('profiles').insert({
        id: data.user.id,
        role: 'personal',
        full_name: input.fullName.trim(),
        email: cleanEmail,
        phone: input.phone?.trim() || null,
        cref: input.cref?.trim() || null,
      });
      if (profErr) throw new Error(profErr.message);

      return {
        id: data.user.id,
        role: 'personal',
        fullName: input.fullName.trim(),
        email: cleanEmail,
        phone: input.phone?.trim(),
        cref: input.cref?.trim(),
      };
    }

    const store = loadStore();
    if (store.users.some((u) => u.email.toLowerCase() === cleanEmail)) {
      throw new Error('Já existe uma conta cadastrada com este e-mail.');
    }
    const created: UserProfile & { password: string } = {
      id: generateId('trainer'),
      role: 'personal',
      fullName: input.fullName.trim(),
      email: cleanEmail,
      phone: input.phone?.trim(),
      cref: input.cref?.trim(),
      isDemo: true,
      password: input.password,
    };
    store.users.push(created);
    saveStore(store);

    const { password: _p, ...profile } = created;
    void _p;
    window.localStorage.setItem(SESSION_KEY, JSON.stringify(profile));
    return profile;
  },

  async signOut(): Promise<void> {
    const supabase = getSupabaseClient();
    if (supabase) {
      await supabase.auth.signOut();
    }
    window.localStorage.removeItem(SESSION_KEY);
  },

  // --------------------------------------------------------------------------
  // ALUNOS (com isolamento estrito personal vs aluno)
  // --------------------------------------------------------------------------
  async listStudents(actor: UserProfile): Promise<Student[]> {
    const supabase = getSupabaseClient();
    if (supabase) {
      const query = supabase.from('students').select('*').order('full_name');
      const { data, error } =
        actor.role === 'personal'
          ? await query.eq('trainer_id', actor.id)
          : await query.eq('user_id', actor.id);
      if (error) throw new Error(error.message);
      return (data ?? []).map((row) => ({
        id: row.id,
        trainerId: row.trainer_id,
        userId: row.user_id ?? undefined,
        fullName: row.full_name,
        email: row.email,
        phone: row.phone ?? '',
        birthDate: row.birth_date,
        sex: row.sex,
        status: row.status,
        planName: row.plan_name,
        frequencyPerWeek: row.frequency_per_week,
        goal: row.goal,
        nextAssessmentDue: row.next_assessment_due ?? '',
        notes: row.notes ?? undefined,
        lgpdHealthConsent: row.lgpd_health_consent,
        lgpdHealthConsentAt: row.lgpd_health_consent_at ?? undefined,
        lgpdPhotoConsent: row.lgpd_photo_consent,
        lgpdPhotoConsentAt: row.lgpd_photo_consent_at ?? undefined,
        isDemo: row.is_demo,
        createdAt: row.created_at,
      }));
    }

    const store = loadStore();
    if (actor.role === 'personal') {
      return store.students.filter((s) => s.trainerId === actor.id);
    }
    return store.students.filter(
      (s) => s.userId === actor.id || s.id === actor.studentRecordId
    );
  },

  async getStudentById(actor: UserProfile, studentId: string): Promise<Student | null> {
    const allowed = await this.listStudents(actor);
    return allowed.find((s) => s.id === studentId) ?? null;
  },

  async createStudent(
    actor: UserProfile,
    input: Omit<
      Student,
      | 'id'
      | 'trainerId'
      | 'userId'
      | 'createdAt'
      | 'isDemo'
      | 'lgpdHealthConsent'
      | 'lgpdPhotoConsent'
    > & { studentPassword?: string }
  ): Promise<Student> {
    if (actor.role !== 'personal') {
      throw new Error('Apenas o personal trainer pode cadastrar alunos.');
    }

    const supabase = getSupabaseClient();
    if (supabase) {
      const { data, error } = await supabase
        .from('students')
        .insert({
          trainer_id: actor.id,
          full_name: input.fullName.trim(),
          email: input.email.trim().toLowerCase(),
          phone: input.phone.trim(),
          birth_date: input.birthDate,
          sex: input.sex,
          status: input.status,
          plan_name: input.planName.trim(),
          frequency_per_week: input.frequencyPerWeek,
          goal: input.goal.trim(),
          next_assessment_due: input.nextAssessmentDue || null,
          notes: input.notes?.trim() || null,
          is_demo: false,
        })
        .select()
        .single();
      if (error || !data) throw new Error(error?.message || 'Erro ao salvar aluno.');
      return {
        id: data.id,
        trainerId: data.trainer_id,
        fullName: data.full_name,
        email: data.email,
        phone: data.phone ?? '',
        birthDate: data.birth_date,
        sex: data.sex,
        status: data.status,
        planName: data.plan_name,
        frequencyPerWeek: data.frequency_per_week,
        goal: data.goal,
        nextAssessmentDue: data.next_assessment_due ?? '',
        notes: data.notes ?? undefined,
        lgpdHealthConsent: data.lgpd_health_consent,
        lgpdPhotoConsent: data.lgpd_photo_consent,
        isDemo: data.is_demo,
        createdAt: data.created_at,
      };
    }

    const store = loadStore();
    const cleanEmail = input.email.trim().toLowerCase();
    const studentId = generateId('student');
    const userId = generateId('user');

    const newStudent: Student = {
      id: studentId,
      trainerId: actor.id,
      userId,
      fullName: input.fullName.trim(),
      email: cleanEmail,
      phone: input.phone.trim(),
      birthDate: input.birthDate,
      sex: input.sex,
      status: input.status,
      planName: input.planName.trim(),
      frequencyPerWeek: input.frequencyPerWeek,
      goal: input.goal.trim(),
      nextAssessmentDue: input.nextAssessmentDue,
      notes: input.notes?.trim(),
      lgpdHealthConsent: false,
      lgpdPhotoConsent: false,
      isDemo: true,
      createdAt: new Date().toISOString(),
    };

    store.students.push(newStudent);
    // Cria automaticamente acesso de login para o aluno no Modo Demo Local
    store.users.push({
      id: userId,
      role: 'aluno',
      fullName: newStudent.fullName,
      email: cleanEmail,
      phone: newStudent.phone,
      studentRecordId: studentId,
      isDemo: true,
      password: input.studentPassword?.trim() || 'demo123',
    });
    saveStore(store);
    return newStudent;
  },

  async updateStudent(
    actor: UserProfile,
    studentId: string,
    patch: Partial<
      Pick<
        Student,
        | 'fullName'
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

    const supabase = getSupabaseClient();
    if (supabase) {
      const { data, error } = await supabase
        .from('students')
        .update({
          ...(patch.fullName !== undefined ? { full_name: patch.fullName } : {}),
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
        .eq('trainer_id', actor.id)
        .select()
        .single();
      if (error || !data) throw new Error(error?.message || 'Erro ao atualizar aluno.');
      const refreshed = await this.getStudentById(actor, studentId);
      if (!refreshed) throw new Error('Aluno não encontrado.');
      return refreshed;
    }

    const store = loadStore();
    const idx = store.students.findIndex(
      (s) => s.id === studentId && s.trainerId === actor.id
    );
    if (idx === -1) throw new Error('Aluno não encontrado ou acesso negado.');
    store.students[idx] = { ...store.students[idx], ...patch };
    saveStore(store);
    return store.students[idx];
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

    const supabase = getSupabaseClient();
    if (supabase) {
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
    }

    const store = loadStore();
    const idx = store.students.findIndex((s) => s.id === studentId);
    if (idx === -1) throw new Error('Aluno não encontrado.');
    store.students[idx] = {
      ...store.students[idx],
      lgpdHealthConsent: consents.healthConsent,
      lgpdHealthConsentAt: consents.healthConsent ? now : undefined,
      lgpdPhotoConsent: consents.photoConsent,
      lgpdPhotoConsentAt: consents.photoConsent ? now : undefined,
    };
    store.lgpdConsents.push(
      {
        id: generateId('lgpd'),
        studentId,
        scope: 'dados_saude',
        granted: consents.healthConsent,
        termsVersion: '1.0',
        recordedAt: now,
      },
      {
        id: generateId('lgpd'),
        studentId,
        scope: 'fotos_evolucao',
        granted: consents.photoConsent,
        termsVersion: '1.0',
        recordedAt: now,
      }
    );
    saveStore(store);
    return store.students[idx];
  },

  // --------------------------------------------------------------------------
  // EXERCÍCIOS (Catálogo pt-BR + Upload de GIF/vídeo próprio do Personal)
  // --------------------------------------------------------------------------
  async listExercises(actor: UserProfile): Promise<Exercise[]> {
    const supabase = getSupabaseClient();
    if (supabase) {
      const { data, error } = await supabase
        .from('exercises')
        .select('*')
        .order('name_pt');
      if (error) throw new Error(error.message);
      if (!data || data.length === 0) {
        return DEMO_EXERCISES;
      }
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
        animationPattern: 'press',
      }));
    }

    const store = loadStore();
    return store.exercises.filter(
      (ex) => !ex.trainerId || ex.trainerId === actor.id || actor.role === 'aluno'
    );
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

    let finalMediaUrl = input.mediaUrl;
    let finalMediaType = input.mediaType;

    const supabase = getSupabaseClient();
    if (supabase && input.mediaFile) {
      const ext = input.mediaFile.name.split('.').pop() || 'gif';
      const storagePath = `${actor.id}/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;
      const { error: uploadErr } = await supabase.storage
        .from('exercise-media')
        .upload(storagePath, input.mediaFile, { upsert: true });
      if (uploadErr) throw new Error(uploadErr.message);
      const { data: pub } = supabase.storage
        .from('exercise-media')
        .getPublicUrl(storagePath);
      finalMediaUrl = pub.publicUrl;
      finalMediaType = input.mediaFile.type.startsWith('video/') ? 'video' : 'gif';
    } else if (input.mediaFile) {
      // Modo Demo Local: converte arquivo para Data URL
      finalMediaUrl = await fileToDataUrl(input.mediaFile);
      finalMediaType = input.mediaFile.type.startsWith('video/') ? 'video' : 'gif';
    }

    if (supabase) {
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
    }

    const store = loadStore();
    const created: Exercise = {
      id: generateId('ex-custom'),
      trainerId: actor.id,
      namePt: input.namePt.trim(),
      muscleGroup: input.muscleGroup,
      secondaryMuscles: input.secondaryMuscles,
      equipment: input.equipment.trim(),
      mediaUrl: finalMediaUrl,
      mediaType: finalMediaUrl ? finalMediaType : 'svg_fallback',
      isCustomUpload: true,
      attribution: `Conteúdo próprio — ${actor.fullName}`,
      stepsPt: input.stepsPt,
      commonMistakesPt: input.commonMistakesPt,
      animationPattern: input.animationPattern,
    };
    store.exercises.unshift(created);
    saveStore(store);
    return created;
  },

  // --------------------------------------------------------------------------
  // FICHAS DE TREINO
  // --------------------------------------------------------------------------
  async listWorkoutPlans(actor: UserProfile, studentId?: string): Promise<WorkoutPlan[]> {
    const allowedStudents = await this.listStudents(actor);
    const allowedIds = new Set(allowedStudents.map((s) => s.id));
    if (studentId && !allowedIds.has(studentId)) {
      return [];
    }

    const store = loadStore();
    return store.workoutPlans.filter((p) => {
      if (!allowedIds.has(p.studentId)) return false;
      if (studentId && p.studentId !== studentId) return false;
      return true;
    });
  },

  async saveWorkoutPlan(actor: UserProfile, plan: WorkoutPlan): Promise<WorkoutPlan> {
    if (actor.role !== 'personal') {
      throw new Error('Apenas o personal trainer pode montar ou editar fichas de treino.');
    }
    const student = await this.getStudentById(actor, plan.studentId);
    if (!student) throw new Error('Aluno não pertence a este personal.');

    const store = loadStore();
    const normalized: WorkoutPlan = {
      ...plan,
      id: plan.id || generateId('plan'),
      trainerId: actor.id,
    };

    const idx = store.workoutPlans.findIndex((p) => p.id === normalized.id);
    if (idx >= 0) {
      store.workoutPlans[idx] = normalized;
    } else {
      // Desativa planos anteriores do mesmo aluno se o novo for ativo
      if (normalized.active) {
        store.workoutPlans = store.workoutPlans.map((p) =>
          p.studentId === normalized.studentId ? { ...p, active: false } : p
        );
      }
      store.workoutPlans.unshift(normalized);
    }
    saveStore(store);
    return normalized;
  },

  // --------------------------------------------------------------------------
  // CHECK-INS DE TREINO (Aluno registra; Personal acompanha)
  // --------------------------------------------------------------------------
  async listCheckins(actor: UserProfile, studentId?: string): Promise<WorkoutCheckin[]> {
    const allowedStudents = await this.listStudents(actor);
    const allowedIds = new Set(allowedStudents.map((s) => s.id));
    if (studentId && !allowedIds.has(studentId)) {
      return [];
    }
    const store = loadStore();
    return store.checkins
      .filter((c) => allowedIds.has(c.studentId) && (!studentId || c.studentId === studentId))
      .sort((a, b) => b.performedDate.localeCompare(a.performedDate));
  },

  async upsertCheckin(
    actor: UserProfile,
    input: Omit<WorkoutCheckin, 'id' | 'createdAt'>
  ): Promise<WorkoutCheckin> {
    const student = await this.getStudentById(actor, input.studentId);
    if (!student) throw new Error('Acesso negado para registrar check-in.');

    const store = loadStore();
    const existingIdx = store.checkins.findIndex(
      (c) =>
        c.studentId === input.studentId &&
        c.workoutExerciseId === input.workoutExerciseId &&
        c.performedDate === input.performedDate
    );

    const record: WorkoutCheckin = {
      ...input,
      id: existingIdx >= 0 ? store.checkins[existingIdx].id : generateId('chk'),
      createdAt: new Date().toISOString(),
    };

    if (existingIdx >= 0) {
      store.checkins[existingIdx] = record;
    } else {
      store.checkins.unshift(record);
    }
    saveStore(store);
    return record;
  },

  // --------------------------------------------------------------------------
  // AVALIAÇÕES FÍSICAS E FOTOS DE EVOLUÇÃO (COM GUARDA LGPD)
  // --------------------------------------------------------------------------
  async listAssessments(
    actor: UserProfile,
    studentId?: string
  ): Promise<PhysicalAssessment[]> {
    const allowedStudents = await this.listStudents(actor);
    const allowedIds = new Set(allowedStudents.map((s) => s.id));
    if (studentId && !allowedIds.has(studentId)) {
      return [];
    }
    const store = loadStore();
    return store.assessments
      .filter((a) => allowedIds.has(a.studentId) && (!studentId || a.studentId === studentId))
      .sort((a, b) => b.assessedAt.localeCompare(a.assessedAt));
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
      photos?: Array<{ angle: PhotoAngle; file?: File; dataUrl?: string }>;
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

    const assessmentId = generateId('ass');
    const savedPhotos: AssessmentPhoto[] = [];

    if (input.photos && input.photos.length > 0) {
      for (const p of input.photos) {
        const url = p.file ? await fileToDataUrl(p.file) : p.dataUrl;
        if (url) {
          savedPhotos.push({
            id: generateId('ph'),
            assessmentId,
            studentId: student.id,
            angle: p.angle,
            url,
            consentVerified: true,
            takenAt: input.assessedAt,
          });
        }
      }
    }

    const assessment: PhysicalAssessment = {
      id: assessmentId,
      trainerId: actor.id,
      studentId: student.id,
      assessedAt: input.assessedAt,
      protocol: input.protocol,
      anamnesis: input.anamnesis,
      weightKg: input.weightKg,
      heightCm: input.heightCm,
      circumferences: input.circumferences,
      skinfolds: input.skinfolds,
      composition,
      recommendations: input.recommendations.trim(),
      photos: savedPhotos,
      createdAt: new Date().toISOString(),
    };

    const store = loadStore();
    store.assessments.unshift(assessment);

    // Atualiza próxima avaliação sugerida (+60 dias)
    const nextDate = new Date(`${input.assessedAt}T00:00:00`);
    nextDate.setDate(nextDate.getDate() + 60);
    const nextIso = nextDate.toISOString().slice(0, 10);
    const sIdx = store.students.findIndex((s) => s.id === student.id);
    if (sIdx >= 0) {
      store.students[sIdx] = { ...store.students[sIdx], nextAssessmentDue: nextIso };
    }

    saveStore(store);
    return assessment;
  },

  async listDemoAccounts(): Promise<Array<UserProfile & { passwordHint: string }>> {
    return DEMO_USERS;
  },
};

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Falha ao ler o arquivo selecionado.'));
    reader.readAsDataURL(file);
  });
}

export { DEMO_TRAINER_ID };
