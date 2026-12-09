-- ============================================================================
-- FOC Forma — Migração 004: Prioridade Média (PersonalFit+)
-- 1) Modelos de treino reutilizáveis (workout_templates)
-- 2) Feed social privado da turma e grupos de desafios (community_posts / challenges)
-- 3) Treino em casa / Lives (home_sessions)
-- 4) Perfil público do personal para captação sem preços públicos (profiles)
-- Executar no SQL Editor do Supabase (projeto sfeqenjhqnktidqnacvg).
-- ============================================================================

-- 1. Modelos de treino reutilizáveis do Personal
create table if not exists public.workout_templates (
  id uuid primary key default gen_random_uuid(),
  trainer_id uuid not null references public.profiles (id) on delete cascade,
  title text not null,
  objective text,
  category text not null default 'Geral',
  days_json jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_templates_trainer on public.workout_templates (trainer_id, created_at desc);
alter table public.workout_templates enable row level security;

create policy "templates_trainer_all" on public.workout_templates
  for all using (trainer_id = auth.uid())
  with check (trainer_id = auth.uid());

grant select, insert, update, delete on public.workout_templates to authenticated;

-- Função auxiliar para identificar o personal do usuário atual (seja ele o próprio personal ou um aluno dele)
create or replace function public.current_trainer_scope()
returns uuid
language sql
stable
security definer
as $$
  select coalesce(
    (select id from public.profiles where id = auth.uid() and role = 'personal' limit 1),
    (select trainer_id from public.students where user_id = auth.uid() limit 1)
  );
$$;

-- 2. Feed social privado da turma do personal
create table if not exists public.community_posts (
  id uuid primary key default gen_random_uuid(),
  trainer_id uuid not null references public.profiles (id) on delete cascade,
  author_id uuid not null references public.profiles (id) on delete cascade,
  author_name text not null,
  author_role text not null check (author_role in ('personal', 'aluno')),
  category text not null default 'treino' check (category in ('treino', 'conquista', 'aviso', 'desafio')),
  content text not null,
  cheers_count int not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists idx_posts_trainer_date on public.community_posts (trainer_id, created_at desc);
alter table public.community_posts enable row level security;

create policy "posts_group_select" on public.community_posts
  for select using (trainer_id = public.current_trainer_scope());

create policy "posts_group_insert" on public.community_posts
  for insert with check (
    trainer_id = public.current_trainer_scope()
    and author_id = auth.uid()
  );

create policy "posts_group_update_cheers" on public.community_posts
  for update using (trainer_id = public.current_trainer_scope());

create policy "posts_author_or_trainer_delete" on public.community_posts
  for delete using (author_id = auth.uid() or trainer_id = auth.uid());

grant select, insert, update, delete on public.community_posts to authenticated;

-- 3. Grupos de desafios entre alunos
create table if not exists public.community_challenges (
  id uuid primary key default gen_random_uuid(),
  trainer_id uuid not null references public.profiles (id) on delete cascade,
  title text not null,
  description text not null,
  metric text not null default 'treinos' check (metric in ('treinos', 'volume_kg')),
  target_value int not null check (target_value > 0),
  starts_at date not null default current_date,
  ends_at date not null,
  created_at timestamptz not null default now()
);

create table if not exists public.challenge_participants (
  id uuid primary key default gen_random_uuid(),
  challenge_id uuid not null references public.community_challenges (id) on delete cascade,
  student_id uuid not null references public.students (id) on delete cascade,
  joined_at timestamptz not null default now(),
  unique (challenge_id, student_id)
);

alter table public.community_challenges enable row level security;
alter table public.challenge_participants enable row level security;

create policy "challenges_trainer_all" on public.community_challenges
  for all using (trainer_id = auth.uid())
  with check (trainer_id = auth.uid());

create policy "challenges_group_select" on public.community_challenges
  for select using (trainer_id = public.current_trainer_scope());

create policy "participants_group_select" on public.challenge_participants
  for select using (
    exists (
      select 1 from public.community_challenges c
      where c.id = challenge_participants.challenge_id
        and c.trainer_id = public.current_trainer_scope()
    )
  );

create policy "participants_self_or_trainer_write" on public.challenge_participants
  for all using (
    public.is_self_student(student_id) or public.is_trainer_of_student(student_id)
  )
  with check (
    public.is_self_student(student_id) or public.is_trainer_of_student(student_id)
  );

grant select, insert, update, delete on public.community_challenges to authenticated;
grant select, insert, update, delete on public.challenge_participants to authenticated;

-- 4. Treino em casa / Lives
create table if not exists public.home_sessions (
  id uuid primary key default gen_random_uuid(),
  trainer_id uuid not null references public.profiles (id) on delete cascade,
  title text not null,
  description text not null,
  session_type text not null default 'gravado' check (session_type in ('gravado', 'live')),
  duration_minutes int not null default 30,
  level text not null default 'Todos os níveis',
  equipment text not null default 'Peso corporal',
  video_url text,
  scheduled_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_home_sessions_trainer on public.home_sessions (trainer_id, created_at desc);
alter table public.home_sessions enable row level security;

create policy "home_sessions_trainer_all" on public.home_sessions
  for all using (trainer_id = auth.uid())
  with check (trainer_id = auth.uid());

create policy "home_sessions_group_select" on public.home_sessions
  for select using (trainer_id = public.current_trainer_scope());

grant select, insert, update, delete on public.home_sessions to authenticated;

-- 5. Perfil Público do Personal para captação (sem preços públicos)
alter table public.profiles
  add column if not exists public_slug text unique,
  add column if not exists bio text,
  add column if not exists specialties text[] default '{}',
  add column if not exists city text,
  add column if not exists instagram text,
  add column if not exists public_profile_enabled boolean not null default false;

-- Consulta pública restrita somente a perfis explicitamente habilitados pelo personal
create or replace function public.get_public_trainer_profile(p_slug text)
returns table (
  id uuid,
  full_name text,
  cref text,
  bio text,
  specialties text[],
  city text,
  instagram text,
  phone text,
  public_slug text
)
language sql
stable
security definer
set search_path = public
as $$
  select
    p.id,
    p.full_name,
    p.cref,
    p.bio,
    coalesce(p.specialties, '{}'::text[]),
    p.city,
    p.instagram,
    p.phone,
    p.public_slug
  from public.profiles p
  where lower(p.public_slug) = lower(p_slug)
    and p.role = 'personal'
    and p.public_profile_enabled = true
  limit 1;
$$;

grant execute on function public.get_public_trainer_profile(text) to anon, authenticated;
