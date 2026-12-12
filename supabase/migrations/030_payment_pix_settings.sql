-- Aditiva, sem backfill: não altera nenhum dado de perfil ou cobrança existente.
alter table public.profiles add column if not exists pix_receiver_name text;

-- Não expõe perfis completos ao aluno. Só dados Pix de cobranças que ele pode ler.
create or replace function public.list_payment_pix_details()
returns table(payment_id uuid, pix_key text, receiver_name text, receiver_city text)
language sql stable security definer set search_path = public
as $$
  select p.id, coalesce(nullif(trim(p.pix_key), ''), nullif(trim(t.pix_key), '')),
         coalesce(nullif(trim(t.pix_receiver_name), ''), t.full_name), t.city
  from public.student_payments p
  join public.profiles t on t.id = p.trainer_id
  join public.students s on s.id = p.student_id
  where auth.uid() is not null
    and (p.trainer_id = auth.uid() or s.user_id = auth.uid() or public.is_admin());
$$;
revoke all on function public.list_payment_pix_details() from public, anon;
grant execute on function public.list_payment_pix_details() to authenticated;
