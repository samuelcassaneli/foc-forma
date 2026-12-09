-- ============================================================================
-- FOC Forma — Migração 003: Prioridade Alta (PersonalFit+)
-- 1) Check-in detalhado com duração e séries concluídas + Supabase Realtime
-- 2) Gestão de pagamentos do personal + pagamento do aluno dentro do app (RLS)
-- Executar no SQL Editor do projeto Supabase (sfeqenjhqnktidqnacvg).
-- ============================================================================

-- 1. Novas colunas em workout_checkins para registro detalhado de sessão
alter table public.workout_checkins
  add column if not exists sets_completed int,
  add column if not exists duration_seconds int default 0;

-- Ativa publicação Realtime em workout_checkins para o personal ver em tempo real
do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'workout_checkins'
  ) then
    alter publication supabase_realtime add table public.workout_checkins;
  end if;
end $$;

-- 2. Gestão de pagamentos (somente área autenticada; nunca público)
create table if not exists public.student_payments (
  id uuid primary key default gen_random_uuid(),
  trainer_id uuid not null references public.profiles (id) on delete cascade,
  student_id uuid not null references public.students (id) on delete cascade,
  reference_month text not null, -- YYYY-MM
  description text not null,
  amount_cents int not null check (amount_cents >= 0),
  due_date date not null,
  status text not null default 'pendente' check (status in ('pago', 'pendente', 'atrasado', 'aguardando_confirmacao')),
  paid_at timestamptz,
  payment_method text check (payment_method in ('pix', 'cartao', 'dinheiro', 'transferencia')),
  pix_key text,
  checkout_url text,
  receipt_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_payments_trainer_due on public.student_payments (trainer_id, due_date desc);
create index if not exists idx_payments_student_due on public.student_payments (student_id, due_date desc);

alter table public.student_payments enable row level security;

-- Personal gerencia todas as cobranças dos seus próprios alunos
create policy "payments_trainer_all" on public.student_payments
  for all using (trainer_id = auth.uid() and public.is_trainer_of_student(student_id))
  with check (trainer_id = auth.uid() and public.is_trainer_of_student(student_id));

-- Aluno vê somente suas próprias cobranças
create policy "payments_student_select" on public.student_payments
  for select using (public.is_self_student(student_id));

-- Aluno pode informar pagamento realizado (muda para aguardando_confirmacao + nota/método)
create policy "payments_student_notify_paid" on public.student_payments
  for update using (public.is_self_student(student_id))
  with check (
    public.is_self_student(student_id)
    and status in ('aguardando_confirmacao', 'pendente', 'atrasado')
  );

grant select, insert, update, delete on public.student_payments to authenticated;
