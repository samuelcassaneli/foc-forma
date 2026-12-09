-- FOC Forma — Migração 005: Fluxo de Convite Exclusivo, Diretório de Personais,
-- Caixa de Solicitações, Avaliações de Personais e Onboarding Completo do Aluno.
-- Execute no SQL Editor do projeto Supabase (sfeqenjhqnktidqnacvg) após a 004.

-- 1. Extensão da tabela students para convites únicos e onboarding estruturado
alter table public.students
  add column if not exists invite_token text unique default encode(gen_random_bytes(16), 'hex'),
  add column if not exists invite_status text not null default 'pendente'
    check (invite_status in ('pendente', 'ativo')),
  add column if not exists invited_at timestamptz not null default now(),
  add column if not exists onboarding_completed boolean not null default false,
  add column if not exists onboarding_completed_at timestamptz,
  add column if not exists onboarding_data jsonb;

-- Alunos que já tinham user_id vinculado passam a invite_status = 'ativo'
update public.students
set invite_status = 'ativo'
where user_id is not null and invite_status = 'pendente';

-- Garante token único para registros antigos sem invite_token
update public.students
set invite_token = encode(gen_random_bytes(16), 'hex')
where invite_token is null;

create index if not exists idx_students_invite_token on public.students (invite_token);
create index if not exists idx_students_trainer_invite_status on public.students (trainer_id, invite_status);

-- Permite ao aluno autenticado atualizar seus próprios dados de onboarding e perfil de aluno
do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'students' and policyname = 'students_self_update'
  ) then
    create policy "students_self_update" on public.students
      for update using (user_id = auth.uid())
      with check (user_id = auth.uid());
  end if;
end $$;

-- 2. RPC pública segura para leitura de convite por token único (sem expor outros registros)
create or replace function public.get_student_invite(p_token text)
returns table (
  student_id uuid,
  student_name text,
  student_email text,
  goal text,
  plan_name text,
  invite_status text,
  trainer_id uuid,
  trainer_name text,
  trainer_cref text,
  trainer_city text,
  trainer_specialties text[]
)
language sql
stable
security definer
set search_path = public
as $$
  select
    s.id as student_id,
    s.full_name as student_name,
    s.email as student_email,
    s.goal,
    s.plan_name,
    s.invite_status,
    p.id as trainer_id,
    p.full_name as trainer_name,
    p.cref as trainer_cref,
    p.city as trainer_city,
    coalesce(p.specialties, '{}'::text[]) as trainer_specialties
  from public.students s
  join public.profiles p on p.id = s.trainer_id
  where s.invite_token = p_token
  limit 1;
$$;

grant execute on function public.get_student_invite(text) to anon, authenticated;

-- 3. RPC autenticada para aceitar o convite único e vincular user_id ao aluno
create or replace function public.accept_student_invite(p_token text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_email text;
  v_student_id uuid;
begin
  if v_uid is null then
    raise exception 'Usuário não autenticado.';
  end if;

  select email into v_email from auth.users where id = v_uid;

  select s.id into v_student_id
  from public.students s
  where s.invite_token = p_token
    and (s.user_id is null or s.user_id = v_uid)
    and lower(s.email) = lower(coalesce(v_email, ''))
  limit 1;

  if v_student_id is null then
    return null;
  end if;

  update public.students
  set user_id = v_uid,
      invite_status = 'ativo'
  where id = v_student_id;

  return v_student_id;
end;
$$;

grant execute on function public.accept_student_invite(text) to authenticated;

-- 4. Extensão de profiles para Descoberta ("Encontre seu personal"), Onboarding do Personal e Perfil Público
alter table public.profiles
  add column if not exists discoverable_in_directory boolean not null default false,
  add column if not exists service_mode text not null default 'hibrido'
    check (service_mode in ('presencial', 'online', 'hibrido')),
  add column if not exists monthly_price_cents int check (monthly_price_cents is null or monthly_price_cents >= 0),
  add column if not exists avatar_url text,
  add column if not exists pix_key text,
  add column if not exists plans_summary text,
  add column if not exists service_location text,
  add column if not exists trainer_onboarding_completed boolean not null default false;

-- RPC autenticada para o aluno ver o resumo do personal que o convidou/acompanha (usada no onboarding do aluno)
create or replace function public.get_my_trainer_summary()
returns table (
  id uuid,
  full_name text,
  cref text,
  city text,
  avatar_url text,
  specialties text[],
  service_location text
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
    p.city,
    p.avatar_url,
    coalesce(p.specialties, '{}'::text[]),
    p.service_location
  from public.students s
  join public.profiles p on p.id = s.trainer_id
  where s.user_id = auth.uid()
  limit 1;
$$;

grant execute on function public.get_my_trainer_summary() to authenticated;

-- 5. Avaliações de alunos sobre o personal trainer (exibidas no diretório e perfil público)
create table if not exists public.trainer_reviews (
  id uuid primary key default gen_random_uuid(),
  trainer_id uuid not null references public.profiles (id) on delete cascade,
  student_id uuid not null references public.students (id) on delete cascade,
  student_name text not null,
  rating int not null check (rating between 1 and 5),
  comment text,
  created_at timestamptz not null default now(),
  unique (trainer_id, student_id)
);

create index if not exists idx_trainer_reviews_trainer on public.trainer_reviews (trainer_id, created_at desc);
alter table public.trainer_reviews enable row level security;

create policy "trainer_reviews_student_write" on public.trainer_reviews
  for all using (public.is_self_student(student_id))
  with check (public.is_self_student(student_id));

create policy "trainer_reviews_trainer_select" on public.trainer_reviews
  for select using (trainer_id = auth.uid());

grant select, insert, update, delete on public.trainer_reviews to authenticated;

-- 6. Solicitações de novos alunos ("Quero treinar com ele" -> caixa Solicitações do personal)
create table if not exists public.training_requests (
  id uuid primary key default gen_random_uuid(),
  trainer_id uuid not null references public.profiles (id) on delete cascade,
  requester_name text not null,
  requester_email text not null,
  requester_phone text not null,
  goal text not null,
  availability text,
  message text,
  status text not null default 'pendente'
    check (status in ('pendente', 'aprovada', 'recusada')),
  student_id uuid references public.students (id) on delete set null,
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);

create index if not exists idx_training_requests_trainer on public.training_requests (trainer_id, status, created_at desc);
alter table public.training_requests enable row level security;

create policy "training_requests_trainer_all" on public.training_requests
  for all using (trainer_id = auth.uid())
  with check (trainer_id = auth.uid());

grant select, insert, update, delete on public.training_requests to authenticated;

-- RPC pública para enviar solicitação ("Quero treinar com ele") sem expor SELECT a anônimos
create or replace function public.submit_training_request(
  p_trainer_id uuid,
  p_requester_name text,
  p_requester_email text,
  p_requester_phone text,
  p_goal text,
  p_availability text default null,
  p_message text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_exists boolean;
  v_id uuid;
begin
  select exists(
    select 1 from public.profiles
    where id = p_trainer_id
      and role = 'personal'
      and public_profile_enabled = true
  ) into v_exists;

  if not v_exists then
    raise exception 'Personal trainer indisponível para solicitações no momento.';
  end if;

  insert into public.training_requests (
    trainer_id,
    requester_name,
    requester_email,
    requester_phone,
    goal,
    availability,
    message,
    status
  )
  values (
    p_trainer_id,
    trim(p_requester_name),
    lower(trim(p_requester_email)),
    trim(p_requester_phone),
    trim(p_goal),
    nullif(trim(coalesce(p_availability, '')), ''),
    nullif(trim(coalesce(p_message, '')), ''),
    'pendente'
  )
  returning id into v_id;

  return v_id;
end;
$$;

grant execute on function public.submit_training_request(uuid, text, text, text, text, text, text) to anon, authenticated;

-- 7. Atualização da RPC de perfil público + RPC do diretório "Encontre seu personal"
drop function if exists public.get_public_trainer_profile(text);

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
  public_slug text,
  service_mode text,
  monthly_price_cents int,
  discoverable_in_directory boolean,
  avatar_url text,
  plans_summary text,
  service_location text,
  rating_avg numeric,
  rating_count bigint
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
    p.public_slug,
    coalesce(p.service_mode, 'hibrido'),
    p.monthly_price_cents,
    coalesce(p.discoverable_in_directory, false),
    p.avatar_url,
    p.plans_summary,
    p.service_location,
    round(coalesce(avg(r.rating), 0)::numeric, 1) as rating_avg,
    count(r.id) as rating_count
  from public.profiles p
  left join public.trainer_reviews r on r.trainer_id = p.id
  where lower(p.public_slug) = lower(p_slug)
    and p.role = 'personal'
    and p.public_profile_enabled = true
  group by p.id
  limit 1;
$$;

grant execute on function public.get_public_trainer_profile(text) to anon, authenticated;

create or replace function public.list_public_trainers()
returns table (
  id uuid,
  full_name text,
  cref text,
  bio text,
  specialties text[],
  city text,
  instagram text,
  phone text,
  public_slug text,
  service_mode text,
  monthly_price_cents int,
  discoverable_in_directory boolean,
  avatar_url text,
  plans_summary text,
  service_location text,
  rating_avg numeric,
  rating_count bigint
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
    p.public_slug,
    coalesce(p.service_mode, 'hibrido'),
    p.monthly_price_cents,
    coalesce(p.discoverable_in_directory, false),
    p.avatar_url,
    p.plans_summary,
    p.service_location,
    round(coalesce(avg(r.rating), 0)::numeric, 1) as rating_avg,
    count(r.id) as rating_count
  from public.profiles p
  left join public.trainer_reviews r on r.trainer_id = p.id
  where p.role = 'personal'
    and p.public_profile_enabled = true
    and p.discoverable_in_directory = true
    and p.public_slug is not null
  group by p.id
  order by count(r.id) desc, avg(r.rating) desc nulls last, p.full_name asc;
$$;

grant execute on function public.list_public_trainers() to anon, authenticated;

create or replace function public.list_public_trainer_reviews(p_trainer_id uuid)
returns table (
  id uuid,
  student_name text,
  rating int,
  comment text,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select r.id, r.student_name, r.rating, r.comment, r.created_at
  from public.trainer_reviews r
  join public.profiles p on p.id = r.trainer_id
  where r.trainer_id = p_trainer_id
    and p.public_profile_enabled = true
  order by r.created_at desc
  limit 20;
$$;

grant execute on function public.list_public_trainer_reviews(uuid) to anon, authenticated;
