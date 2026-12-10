-- ============================================================================
-- FOC Forma — Migração 021: fecha o atalho de personal sem CPF aberto na 020
-- ============================================================================
-- Revisão de segurança da 020: a criação do próprio perfil de personal sem CPF valia para
-- QUALQUER conta sem perfil — inclusive uma criada agora direto pela API sem metadados, que
-- assim viraria personal sem CPF e poderia abrir o teste grátis. Agora só contas criadas antes
-- da exigência de CPF (09/dez/2026) usam esse caminho; as demais seguem exigindo CPF.
-- O checkout (create-mp-subscription) também passou a exigir CPF registrado. Idempotente.
-- ============================================================================

create or replace function public.guard_trainer_profile_identity()
returns trigger
language plpgsql
security definer
set search_path = public, auth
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
    -- Perfil de personal criado pelo cliente sem CPF registrado: só para conta ANTIGA (criada
    -- antes da 009 entrar no ar), que nunca passou pelo provisionamento com CPF. Conta nova
    -- criada pela API sem metadados não vira personal sem CPF (evita teste grátis sem CPF).
    if not exists (select 1 from public.profile_sensitive ps where ps.user_id = new.id)
       and not public.is_owner_exempt()
       and not exists (
         select 1 from auth.users u
         where u.id = new.id and u.created_at < timestamptz '2026-12-10 00:00:00+00'
       ) then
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
