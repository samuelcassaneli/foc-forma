-- ============================================================================
-- FOC Forma — Migração 022: personal sem CPF só para contas legadas listadas
-- ============================================================================
-- Revisão de segurança da 021: trocar o corte por data (auth.users.created_at) por uma lista
-- explícita. Única conta legada em produção (sem perfil e sem CPF, criada antes da 009):
-- 7aa2b5d7-5e0b-47af-9342-68196ae208f7 (a conta de teste "+teste"). Só entra na lista se ainda
-- existir no Auth. Tabela sem acesso de cliente (RLS ligado, sem políticas). Idempotente.
-- ============================================================================

create table if not exists public.legacy_trainer_accounts (
  user_id uuid primary key references auth.users (id) on delete cascade,
  added_at timestamptz not null default now()
);

alter table public.legacy_trainer_accounts enable row level security;
revoke all on public.legacy_trainer_accounts from public, anon, authenticated;

insert into public.legacy_trainer_accounts (user_id)
select u.id from auth.users u
where u.id = '7aa2b5d7-5e0b-47af-9342-68196ae208f7'
on conflict (user_id) do nothing;

create or replace function public.guard_trainer_profile_identity()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role_changed boolean := tg_op = 'UPDATE' and old.role is distinct from new.role;
begin
  if new.role <> 'personal' then
    return new;
  end if;
  if auth.uid() is null or public.is_admin() then
    return new;
  end if;

  if tg_op = 'INSERT' then
    -- Perfil de personal criado pelo cliente sem CPF registrado: só para conta legada LISTADA
    -- em legacy_trainer_accounts. Qualquer outra conta exige CPF (evita teste grátis sem CPF).
    if not exists (select 1 from public.profile_sensitive ps where ps.user_id = new.id)
       and not public.is_owner_exempt()
       and not exists (select 1 from public.legacy_trainer_accounts l where l.user_id = new.id) then
      raise exception 'CPF_OBRIGATORIO: conta de personal exige CPF validado no cadastro.'
        using errcode = '42501';
    end if;
    -- Conta antiga: CREF só se informado; o CPF é exigido no onboarding (register_my_cpf)
    if new.cref is not null and btrim(new.cref) <> '' then
      if not public.is_valid_cref_format(new.cref) then
        raise exception 'CREF_INVALIDO: informe o CREF no formato 012345-G/UF.' using errcode = '23514';
      end if;
      new.cref := public.normalize_cref(new.cref);
    else
      new.cref := null;
    end if;
    return new;
  end if;

  if v_role_changed or new.cref is distinct from old.cref then
    if not public.is_valid_cref_format(new.cref) then
      raise exception 'CREF_INVALIDO: informe o CREF no formato 012345-G/UF.' using errcode = '23514';
    end if;
    new.cref := public.normalize_cref(new.cref);
  end if;

  if v_role_changed
     and not public.is_owner_exempt()
     and not exists (select 1 from public.profile_sensitive ps where ps.user_id = new.id) then
    raise exception 'CPF_OBRIGATORIO: conta de personal exige CPF validado no cadastro.'
      using errcode = '42501';
  end if;

  return new;
end;
$$;
