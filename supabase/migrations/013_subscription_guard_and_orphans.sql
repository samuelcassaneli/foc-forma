-- ============================================================================
-- FOC Forma — Migração 013: cobrança nunca fica viva no Mercado Pago + contas sem perfil
-- ============================================================================
-- Requer 008 (assert_admin, admin_audit) e 011. Idempotente.
--
-- A2 (auditoria): marcar a assinatura como cancelada/inadimplente, virar cortesia ou excluí-la
-- pelo cliente (inclusive pelo admin via admin_update_subscription / admin_delete_subscription /
-- exclusão do usuário em cascata) não cancelava o preapproval do Mercado Pago. Agora, se há
-- preapproval possivelmente vivo, essas mudanças só passam pela Edge Function admin-set-courtesy
-- (service role, auth.uid() nulo), que cancela no MP antes de gravar. Substitui a trava da 011.
--
-- A11 (auditoria): usuários do Auth sem linha em public.profiles (cadastro antigo travado sem
-- CPF, por exemplo) não apareciam no /admin e não podiam ser excluídos. admin_list_auth_orphans
-- os lista para o admin; a exclusão usa admin_delete_user (008), que já apaga auth.users.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1) Trava: encerrar cobrança só depois de cancelar o preapproval no MP
-- ----------------------------------------------------------------------------
create or replace function public.guard_subscription_requires_mp_cancel()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_live_status constant text[] := array['pendente', 'trial', 'ativo', 'em_carencia', 'inadimplente'];
begin
  -- Service role (Edge Functions, webhook, cron) passa: quem cancela no MP é ela
  if auth.uid() is null then
    return coalesce(new, old);
  end if;

  if old.provider_subscription_id is null or not (old.status = any (v_live_status)) then
    return coalesce(new, old);
  end if;

  if tg_op = 'DELETE' then
    raise exception 'ASSINATURA_COM_MERCADO_PAGO: cancele a assinatura pelo painel (cancela no Mercado Pago) antes de excluir.'
      using errcode = '42501';
  end if;

  if new.status is distinct from old.status
     and new.status in ('cortesia', 'cancelado', 'inadimplente') then
    raise exception 'ASSINATURA_COM_MERCADO_PAGO: use a ação do painel, que cancela a assinatura no Mercado Pago antes.'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_guard_courtesy_requires_mp_cancel on public.trainer_subscriptions;
drop trigger if exists trg_guard_subscription_requires_mp_cancel on public.trainer_subscriptions;
create trigger trg_guard_subscription_requires_mp_cancel
  before update of status or delete on public.trainer_subscriptions
  for each row
  execute function public.guard_subscription_requires_mp_cancel();

-- ----------------------------------------------------------------------------
-- 2) Contas do Auth sem perfil (somente admin)
-- ----------------------------------------------------------------------------
create or replace function public.admin_list_auth_orphans()
returns table (
  user_id uuid,
  email text,
  created_at timestamptz,
  email_confirmed_at timestamptz,
  last_sign_in_at timestamptz,
  signup_role text
)
language plpgsql
stable
security definer
set search_path = public, auth
as $$
begin
  perform public.assert_admin();
  return query
  select
    u.id,
    lower(u.email)::text,
    u.created_at,
    u.email_confirmed_at,
    u.last_sign_in_at,
    coalesce(u.raw_user_meta_data ->> 'role', '')::text
  from auth.users u
  where not exists (select 1 from public.profiles p where p.id = u.id)
  order by u.created_at desc
  limit 500;
end;
$$;

revoke execute on function public.admin_list_auth_orphans() from public, anon;
grant execute on function public.admin_list_auth_orphans() to authenticated;
