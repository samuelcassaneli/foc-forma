-- ============================================================================
-- FOC Forma — Schema Inicial + Row Level Security (RLS) + Storage
-- Banco: Supabase (Postgres 15+)
-- Executar no SQL Editor do projeto Supabase quando o Samuel criar o projeto.
-- ============================================================================

create extension if not exists "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. PERFIS DE USUÁRIO (personal | aluno)
-- ----------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  role text not null check (role in ('personal', 'aluno')),
  full_name text not null,
  email text not null unique,
  phone text,
  cref text, -- registro profissional (somente personal)
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 2. ALUNOS (vinculados ao personal e opcionalmente ao auth.users do aluno)
-- ----------------------------------------------------------------------------
create table if not exists public.students (
  id uuid primary key default gen_random_uuid(),
  trainer_id uuid not null references public.profiles (id) on delete cascade,
  user_id uuid unique references public.profiles (id) on delete set null,
  full_name text not null,
  email text not null,
  phone text,
  birth_date date not null,
  sex text not null check (sex in ('M', 'F')),
  status text not null default 'ativo' check (status in ('ativo', 'pausado')),
  plan_name text not null default 'Acompanhamento Personalizado',
  frequency_per_week int not null default 3 check (frequency_per_week between 1 and 7),
  goal text not null,
  next_assessment_due date,
  notes text,
  -- LGPD: consentimento explícito para dados de saúde e fotos de evolução
  lgpd_health_consent boolean not null default false,
  lgpd_health_consent_at timestamptz,
  lgpd_photo_consent boolean not null default false,
  lgpd_photo_consent_at timestamptz,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_students_trainer on public.students (trainer_id);
create index if not exists idx_students_user on public.students (user_id);

-- ----------------------------------------------------------------------------
-- 3. CATÁLOGO DE EXERCÍCIOS (pt-BR + ExerciseDB V1 OSS + Upload do Personal)
-- ----------------------------------------------------------------------------
create table if not exists public.exercises (
  id uuid primary key default gen_random_uuid(),
  trainer_id uuid references public.profiles (id) on delete cascade, -- NULL = catálogo global
  exercisedb_id text,
  name_pt text not null,
  name_en text,
  muscle_group text not null,
  secondary_muscles text[] not null default '{}',
  equipment text not null,
  media_url text, -- URL no Supabase Storage (vendored/próprio) ou ExerciseDB V1
  media_type text not null default 'gif' check (media_type in ('gif', 'video', 'svg_fallback')),
  is_custom_upload boolean not null default false,
  attribution text,
  steps_pt text[] not null default '{}',
  common_mistakes_pt text[] not null default '{}',
  created_at timestamptz not null default now()
);

create index if not exists idx_exercises_trainer on public.exercises (trainer_id);
create index if not exists idx_exercises_muscle on public.exercises (muscle_group);

-- ----------------------------------------------------------------------------
-- 4. FICHAS DE TREINO, DIVISÕES (A/B/C) E EXERCÍCIOS PRESCRITOS
-- ----------------------------------------------------------------------------
create table if not exists public.workout_plans (
  id uuid primary key default gen_random_uuid(),
  trainer_id uuid not null references public.profiles (id) on delete cascade,
  student_id uuid not null references public.students (id) on delete cascade,
  title text not null,
  objective text,
  active boolean not null default true,
  starts_at date not null default current_date,
  ends_at date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.workout_days (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.workout_plans (id) on delete cascade,
  code text not null, -- ex: 'A', 'B', 'C'
  name text not null, -- ex: 'Peito, Ombros e Tríceps'
  weekday_hint text,  -- ex: 'Segunda e Quinta'
  sort_order int not null default 0
);

create table if not exists public.workout_exercises (
  id uuid primary key default gen_random_uuid(),
  workout_day_id uuid not null references public.workout_days (id) on delete cascade,
  exercise_id uuid not null references public.exercises (id) on delete restrict,
  sort_order int not null default 0,
  sets int not null check (sets > 0),
  reps text not null, -- ex: '10-12' ou '45s'
  load_kg numeric(6,2),
  rest_seconds int not null default 60,
  notes text
);

-- ----------------------------------------------------------------------------
-- 5. CHECK-INS DE EXECUÇÃO DO ALUNO
-- ----------------------------------------------------------------------------
create table if not exists public.workout_checkins (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students (id) on delete cascade,
  workout_day_id uuid not null references public.workout_days (id) on delete cascade,
  workout_exercise_id uuid not null references public.workout_exercises (id) on delete cascade,
  exercise_id uuid not null references public.exercises (id) on delete restrict,
  performed_date date not null default current_date,
  completed boolean not null default true,
  actual_load_kg numeric(6,2),
  actual_reps text,
  rpe int check (rpe between 1 and 10),
  student_note text,
  created_at timestamptz not null default now()
);

create index if not exists idx_checkins_student_date on public.workout_checkins (student_id, performed_date desc);

-- ----------------------------------------------------------------------------
-- 6. AVALIAÇÃO FÍSICA COMPLETA (ANAMNESE + MEDIDAS + POLLOCK 3/7 + COMPOSIÇÃO)
-- ----------------------------------------------------------------------------
create table if not exists public.assessments (
  id uuid primary key default gen_random_uuid(),
  trainer_id uuid not null references public.profiles (id) on delete cascade,
  student_id uuid not null references public.students (id) on delete cascade,
  assessed_at date not null default current_date,
  protocol text not null check (protocol in ('pollock_3', 'pollock_7')),

  -- Anamnese resumida (dados sensíveis LGPD — mínimo necessário)
  anamnesis_goals text,
  anamnesis_injuries text,
  anamnesis_medications text,
  anamnesis_activity_level text,
  anamnesis_sleep_hours numeric(3,1),
  anamnesis_parq_cleared boolean not null default true,

  -- Antropometria básica
  weight_kg numeric(5,2) not null,
  height_cm numeric(5,1) not null,

  -- Circunferências (cm)
  circ_chest_cm numeric(5,1),
  circ_waist_cm numeric(5,1),
  circ_abdomen_cm numeric(5,1),
  circ_hip_cm numeric(5,1),
  circ_right_arm_cm numeric(5,1),
  circ_left_arm_cm numeric(5,1),
  circ_right_thigh_cm numeric(5,1),
  circ_left_thigh_cm numeric(5,1),
  circ_calf_cm numeric(5,1),

  -- Dobras cutâneas (mm) — Jackson & Pollock 3 ou 7 dobras
  sf_chest_mm numeric(5,1),
  sf_midaxillary_mm numeric(5,1),
  sf_triceps_mm numeric(5,1),
  sf_subscapular_mm numeric(5,1),
  sf_abdomen_mm numeric(5,1),
  sf_suprailiac_mm numeric(5,1),
  sf_thigh_mm numeric(5,1),

  -- Composição corporal calculada
  bmi numeric(5,2) not null,
  body_fat_percent numeric(5,2) not null,
  fat_mass_kg numeric(5,2) not null,
  lean_mass_kg numeric(5,2) not null,
  waist_hip_ratio numeric(4,2),

  recommendations text,
  created_at timestamptz not null default now()
);

create index if not exists idx_assessments_student_date on public.assessments (student_id, assessed_at desc);

-- ----------------------------------------------------------------------------
-- 7. FOTOS DE EVOLUÇÃO (SOMENTE COM CONSENTIMENTO EXPLÍCITO LGPD)
-- ----------------------------------------------------------------------------
create table if not exists public.assessment_photos (
  id uuid primary key default gen_random_uuid(),
  assessment_id uuid not null references public.assessments (id) on delete cascade,
  student_id uuid not null references public.students (id) on delete cascade,
  angle text not null check (angle in ('frente', 'lateral', 'costas')),
  storage_path text not null,
  consent_verified boolean not null default false check (consent_verified = true),
  taken_at date not null default current_date,
  created_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 8. LOG DE CONSENTIMENTO LGPD (AUDITORIA)
-- ----------------------------------------------------------------------------
create table if not exists public.lgpd_consents (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students (id) on delete cascade,
  scope text not null check (scope in ('dados_saude', 'fotos_evolucao')),
  granted boolean not null,
  terms_version text not null default '1.0',
  recorded_at timestamptz not null default now()
);

-- ============================================================================
-- FUNÇÕES AUXILIARES PARA RLS
-- ============================================================================
create or replace function public.is_trainer_of_student(p_student_id uuid)
returns boolean
language sql
stable
security definer
as $$
  select exists (
    select 1 from public.students s
    where s.id = p_student_id and s.trainer_id = auth.uid()
  );
$$;

create or replace function public.is_self_student(p_student_id uuid)
returns boolean
language sql
stable
security definer
as $$
  select exists (
    select 1 from public.students s
    where s.id = p_student_id and s.user_id = auth.uid()
  );
$$;

-- ============================================================================
-- ATIVAR ROW LEVEL SECURITY (RLS) EM TODAS AS TABELAS
-- ============================================================================
alter table public.profiles enable row level security;
alter table public.students enable row level security;
alter table public.exercises enable row level security;
alter table public.workout_plans enable row level security;
alter table public.workout_days enable row level security;
alter table public.workout_exercises enable row level security;
alter table public.workout_checkins enable row level security;
alter table public.assessments enable row level security;
alter table public.assessment_photos enable row level security;
alter table public.lgpd_consents enable row level security;

-- PROFILES: usuário vê e atualiza apenas o próprio perfil
create policy "profiles_select_own" on public.profiles
  for select using (id = auth.uid());
create policy "profiles_insert_own" on public.profiles
  for insert with check (id = auth.uid());
create policy "profiles_update_own" on public.profiles
  for update using (id = auth.uid());

-- STUDENTS: personal vê/gerencia apenas SEUS alunos; aluno vê apenas SEU próprio registro
create policy "students_trainer_all" on public.students
  for all using (trainer_id = auth.uid())
  with check (trainer_id = auth.uid());

create policy "students_self_select" on public.students
  for select using (user_id = auth.uid());

create policy "students_self_update_lgpd" on public.students
  for update using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- EXERCISES: catálogo global visível para autenticados; customizados apenas do personal e seus alunos
create policy "exercises_select_authenticated" on public.exercises
  for select using (
    trainer_id is null
    or trainer_id = auth.uid()
    or exists (
      select 1 from public.students s
      where s.user_id = auth.uid() and s.trainer_id = exercises.trainer_id
    )
  );

create policy "exercises_trainer_write" on public.exercises
  for all using (trainer_id = auth.uid())
  with check (trainer_id = auth.uid());

-- WORKOUT PLANS
create policy "plans_trainer_all" on public.workout_plans
  for all using (trainer_id = auth.uid())
  with check (trainer_id = auth.uid());

create policy "plans_student_select" on public.workout_plans
  for select using (public.is_self_student(student_id));

-- WORKOUT DAYS
create policy "days_trainer_all" on public.workout_days
  for all using (
    exists (
      select 1 from public.workout_plans p
      where p.id = workout_days.plan_id and p.trainer_id = auth.uid()
    )
  );

create policy "days_student_select" on public.workout_days
  for select using (
    exists (
      select 1 from public.workout_plans p
      where p.id = workout_days.plan_id and public.is_self_student(p.student_id)
    )
  );

-- WORKOUT EXERCISES
create policy "wex_trainer_all" on public.workout_exercises
  for all using (
    exists (
      select 1 from public.workout_days d
      join public.workout_plans p on p.id = d.plan_id
      where d.id = workout_exercises.workout_day_id and p.trainer_id = auth.uid()
    )
  );

create policy "wex_student_select" on public.workout_exercises
  for select using (
    exists (
      select 1 from public.workout_days d
      join public.workout_plans p on p.id = d.plan_id
      where d.id = workout_exercises.workout_day_id and public.is_self_student(p.student_id)
    )
  );

-- WORKOUT CHECKINS: aluno cria/lê os próprios check-ins; personal lê os de seus alunos
create policy "checkins_student_all" on public.workout_checkins
  for all using (public.is_self_student(student_id))
  with check (public.is_self_student(student_id));

create policy "checkins_trainer_select" on public.workout_checkins
  for select using (public.is_trainer_of_student(student_id));

-- ASSESSMENTS: personal cria/edita de seus alunos; aluno lê apenas as próprias
create policy "assessments_trainer_all" on public.assessments
  for all using (trainer_id = auth.uid() and public.is_trainer_of_student(student_id))
  with check (trainer_id = auth.uid() and public.is_trainer_of_student(student_id));

create policy "assessments_student_select" on public.assessments
  for select using (public.is_self_student(student_id));

-- ASSESSMENT PHOTOS: exige consent_verified = true + acesso restrito
create policy "photos_trainer_all" on public.assessment_photos
  for all using (public.is_trainer_of_student(student_id))
  with check (
    public.is_trainer_of_student(student_id)
    and exists (
      select 1 from public.students s
      where s.id = assessment_photos.student_id and s.lgpd_photo_consent = true
    )
  );

create policy "photos_student_select" on public.assessment_photos
  for select using (public.is_self_student(student_id));

-- LGPD CONSENTS
create policy "lgpd_student_insert_select" on public.lgpd_consents
  for all using (public.is_self_student(student_id))
  with check (public.is_self_student(student_id));

create policy "lgpd_trainer_select" on public.lgpd_consents
  for select using (public.is_trainer_of_student(student_id));

-- ============================================================================
-- STORAGE BUCKETS (GIFs/vídeos de exercícios e fotos privadas de evolução)
-- ============================================================================
insert into storage.buckets (id, name, public)
values ('exercise-media', 'exercise-media', true)
on conflict (id) do nothing;

insert into storage.buckets (id, name, public)
values ('evolution-photos', 'evolution-photos', false)
on conflict (id) do nothing;

-- Storage RLS: exercise-media (leitura autenticada, upload pelo personal na pasta trainer_id/)
create policy "exercise_media_read" on storage.objects
  for select using (bucket_id = 'exercise-media');

create policy "exercise_media_trainer_upload" on storage.objects
  for insert with check (
    bucket_id = 'exercise-media'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

-- Storage RLS: evolution-photos (bucket PRIVADO, acesso via signed URL apenas personal do aluno ou o próprio aluno)
create policy "evolution_photos_restricted_read" on storage.objects
  for select using (
    bucket_id = 'evolution-photos'
    and (
      public.is_trainer_of_student(((storage.foldername(name))[1])::uuid)
      or public.is_self_student(((storage.foldername(name))[1])::uuid)
    )
  );

create policy "evolution_photos_trainer_upload" on storage.objects
  for insert with check (
    bucket_id = 'evolution-photos'
    and public.is_trainer_of_student(((storage.foldername(name))[1])::uuid)
  );

-- ============================================================================
-- PRIVILÉGIOS (RLS sozinho não basta: anon/authenticated precisam do GRANT)
-- ============================================================================
grant select, insert, update, delete on public.profiles to anon, authenticated;
grant select, insert, update, delete on public.students to anon, authenticated;
grant select, insert, update, delete on public.exercises to anon, authenticated;
grant select, insert, update, delete on public.workout_plans to anon, authenticated;
grant select, insert, update, delete on public.workout_days to anon, authenticated;
grant select, insert, update, delete on public.workout_exercises to anon, authenticated;
grant select, insert, update, delete on public.workout_checkins to anon, authenticated;
grant select, insert, update, delete on public.assessments to anon, authenticated;
grant select, insert, update, delete on public.assessment_photos to anon, authenticated;
grant select, insert, update, delete on public.lgpd_consents to anon, authenticated;
