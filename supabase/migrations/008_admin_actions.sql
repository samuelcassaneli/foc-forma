-- ============================================================================
-- FOC Forma — Migração 008: Ações do Dono/Admin no /admin + logs confiáveis
--
-- SEGURANÇA:
--   - Toda ação de escrita do painel passa por RPC SECURITY DEFINER que valida
--     public.is_admin() ANTES de qualquer coisa. Sem admin => erro 42501.
--   - EXECUTE revogado de PUBLIC/anon; concedido só a authenticated (a checagem
--     interna é a autoridade — personal/aluno logado recebe 42501).
--   - O admin não consegue rebaixar nem excluir a si mesmo (evita ficar sem dono),
--     nem excluir outro admin pelo painel.
--   - Toda ação gera registro em activity_logs (event_type 'sistema').
--   - Leitura continua pelas políticas *_admin_select_all da migração 006.
-- Requer: 006 e 007 aplicadas.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Helper interno: exige admin
-- ----------------------------------------------------------------------------
create or replace function public.assert_admin()
returns void
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Acesso negado: ação exclusiva do administrador.'
      using errcode = '42501';
  end if;
end;
$$;

revoke execute on function public.assert_admin() from public, anon;
grant execute on function public.assert_admin() to authenticated;

-- Registro de auditoria das ações do admin (sem depender do cliente)
create or replace function public.admin_audit(p_action text, p_details jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text;
  v_name text;
begin
  select p.email, p.full_name into v_email, v_name from public.profiles p where p.id = auth.uid();
  insert into public.activity_logs (user_id, user_email, user_name, user_role, event_type, action, details)
  values (auth.uid(), v_email, v_name, 'admin', 'sistema', p_action, coalesce(p_details, '{}'::jsonb));
end;
$$;

revoke execute on function public.admin_audit(text, jsonb) from public, anon, authenticated;

-- ----------------------------------------------------------------------------
-- 2. Editar usuário: papel e (para aluno) status ativo/pausado
-- ----------------------------------------------------------------------------
create or replace function public.admin_update_user(
  p_user_id uuid,
  p_role text default null,
  p_student_status text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_old_role text;
begin
  perform public.assert_admin();

  select role into v_old_role from public.profiles where id = p_user_id;
  if v_old_role is null then
    raise exception 'Usuário não encontrado.' using errcode = 'P0002';
  end if;

  if p_role is not null and p_role <> v_old_role then
    if p_role not in ('personal', 'aluno', 'admin') then
      raise exception 'Papel inválido: %', p_role using errcode = '22023';
    end if;
    if p_user_id = auth.uid() then
      raise exception 'Você não pode alterar o próprio papel de administrador.' using errcode = '42501';
    end if;
    -- Mesma regra da exclusão: outro admin não é rebaixado pelo painel (evitaria
    -- "rebaixar e depois excluir"). Remoção de admin só pelo SQL Editor (service_role).
    if v_old_role = 'admin' then
      raise exception 'Não é permitido alterar o papel de outro administrador pelo painel.' using errcode = '42501';
    end if;
    update public.profiles set role = p_role, updated_at = now() where id = p_user_id;
  end if;

  if p_student_status is not null then
    if p_student_status not in ('ativo', 'pausado') then
      raise exception 'Status de aluno inválido: %', p_student_status using errcode = '22023';
    end if;
    update public.students set status = p_student_status where user_id = p_user_id;
  end if;

  perform public.admin_audit(
    'Admin editou usuário',
    jsonb_build_object(
      'target_user_id', p_user_id,
      'old_role', v_old_role,
      'new_role', coalesce(p_role, v_old_role),
      'student_status', p_student_status
    )
  );
end;
$$;

-- Status de aluno convidado ainda sem conta (registro em students, sem user_id)
create or replace function public.admin_update_student_record(
  p_student_id uuid,
  p_status text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.assert_admin();
  if p_status not in ('ativo', 'pausado') then
    raise exception 'Status de aluno inválido: %', p_status using errcode = '22023';
  end if;
  update public.students set status = p_status where id = p_student_id;
  if not found then
    raise exception 'Aluno não encontrado.' using errcode = 'P0002';
  end if;
  perform public.admin_audit(
    'Admin alterou status do aluno',
    jsonb_build_object('student_id', p_student_id, 'status', p_status)
  );
end;
$$;

-- ----------------------------------------------------------------------------
-- 3. Assinatura do personal: editar status/período e excluir
-- ----------------------------------------------------------------------------
create or replace function public.admin_update_subscription(
  p_trainer_id uuid,
  p_status text,
  p_period_end timestamptz default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role text;
  v_old_status text;
begin
  perform public.assert_admin();

  if p_status not in ('pendente', 'trial', 'ativo', 'em_carencia', 'inadimplente', 'cancelado', 'cortesia') then
    raise exception 'Status de assinatura inválido: %', p_status using errcode = '22023';
  end if;

  select role into v_role from public.profiles where id = p_trainer_id;
  if v_role is distinct from 'personal' then
    raise exception 'Assinatura só se aplica a personal trainer.' using errcode = '22023';
  end if;

  -- 'ativo' sem prazo daria acesso ilimitado: exige data de fim futura
  if p_status = 'ativo' and (p_period_end is null or p_period_end <= now()) then
    raise exception 'Para status ativo informe a data de fim do período (futura).' using errcode = '22023';
  end if;

  select status into v_old_status from public.trainer_subscriptions where trainer_id = p_trainer_id;

  insert into public.trainer_subscriptions (
    trainer_id, status, current_period_end, trial_ends_at, grace_period_ends_at, plan_code,
    monthly_amount_cents, provider
  )
  values (
    p_trainer_id,
    p_status,
    case when p_status = 'ativo' then p_period_end else null end,
    case when p_status = 'trial' then coalesce(p_period_end, now() + interval '7 days') else null end,
    case when p_status = 'em_carencia' then coalesce(p_period_end, now() + interval '7 days') else null end,
    case when p_status = 'cortesia' then 'cortesia_admin' else 'personal_ilimitado' end,
    case when p_status = 'cortesia' then 0 else 3990 end,
    'manual'
  )
  on conflict (trainer_id) do update
  set status = excluded.status,
      current_period_end = case
        when excluded.status = 'ativo' then p_period_end
        else public.trainer_subscriptions.current_period_end
      end,
      trial_ends_at = case
        when excluded.status = 'trial' then excluded.trial_ends_at
        else public.trainer_subscriptions.trial_ends_at
      end,
      grace_period_ends_at = case
        when excluded.status = 'em_carencia' then excluded.grace_period_ends_at
        else public.trainer_subscriptions.grace_period_ends_at
      end,
      updated_at = now();

  perform public.admin_audit(
    'Admin alterou assinatura',
    jsonb_build_object(
      'trainer_id', p_trainer_id,
      'old_status', v_old_status,
      'new_status', p_status,
      'period_end', p_period_end
    )
  );
end;
$$;

create or replace function public.admin_delete_subscription(p_trainer_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.assert_admin();
  delete from public.trainer_subscriptions where trainer_id = p_trainer_id;
  if not found then
    raise exception 'Assinatura não encontrada.' using errcode = 'P0002';
  end if;
  perform public.admin_audit(
    'Admin excluiu assinatura',
    jsonb_build_object('trainer_id', p_trainer_id)
  );
end;
$$;

-- ----------------------------------------------------------------------------
-- 4. Excluir usuário (conta do Auth + perfil e dados em cascata)
-- ----------------------------------------------------------------------------
create or replace function public.admin_delete_user(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_role text;
  v_email text;
begin
  perform public.assert_admin();

  if p_user_id = auth.uid() then
    raise exception 'Você não pode excluir a própria conta de administrador.' using errcode = '42501';
  end if;

  select p.role, p.email into v_role, v_email from public.profiles p where p.id = p_user_id;
  if v_role = 'admin' then
    raise exception 'Não é permitido excluir outro administrador pelo painel.' using errcode = '42501';
  end if;
  if v_role is null and not exists (select 1 from auth.users u where u.id = p_user_id) then
    raise exception 'Usuário não encontrado.' using errcode = 'P0002';
  end if;

  -- Registra antes (o log mantém e-mail mesmo após a exclusão; user_id vira null por FK)
  perform public.admin_audit(
    'Admin excluiu usuário',
    jsonb_build_object('target_user_id', p_user_id, 'target_email', v_email, 'target_role', v_role)
  );

  delete from auth.users where id = p_user_id;
end;
$$;

-- Excluir registro de aluno convidado que ainda não criou conta
create or replace function public.admin_delete_student_record(p_student_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text;
begin
  perform public.assert_admin();
  select email into v_email from public.students where id = p_student_id;
  delete from public.students where id = p_student_id;
  if not found then
    raise exception 'Aluno não encontrado.' using errcode = 'P0002';
  end if;
  perform public.admin_audit(
    'Admin excluiu registro de aluno',
    jsonb_build_object('student_id', p_student_id, 'email', v_email)
  );
end;
$$;

-- Permissões: nunca anon; authenticated chama, mas a função recusa quem não é admin
do $$
declare
  v_fn text;
begin
  foreach v_fn in array array[
    'public.admin_update_user(uuid, text, text)',
    'public.admin_update_student_record(uuid, text)',
    'public.admin_update_subscription(uuid, text, timestamptz)',
    'public.admin_delete_subscription(uuid)',
    'public.admin_delete_user(uuid)',
    'public.admin_delete_student_record(uuid)'
  ]
  loop
    execute format('revoke execute on function %s from public, anon', v_fn);
    execute format('grant execute on function %s to authenticated', v_fn);
  end loop;
end $$;

-- ----------------------------------------------------------------------------
-- 5. Logs confiáveis no servidor (não dependem do cliente)
-- ----------------------------------------------------------------------------
-- Cadastro: todo novo perfil gera log (o cliente não tem sessão antes de confirmar o e-mail)
create or replace function public.log_profile_signup()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.activity_logs (user_id, user_email, user_name, user_role, event_type, action, details)
  values (
    new.id, new.email, new.full_name, new.role, 'cadastro',
    case new.role
      when 'aluno' then 'Cadastro de aluno'
      when 'personal' then 'Cadastro de personal'
      else 'Cadastro de usuário'
    end,
    '{}'::jsonb
  );
  return new;
end;
$$;

drop trigger if exists trg_log_profile_signup on public.profiles;
create trigger trg_log_profile_signup
  after insert on public.profiles
  for each row
  execute function public.log_profile_signup();

-- Convite: aluno criado/re-convidado pelo personal gera log
create or replace function public.log_student_invite()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text;
  v_name text;
begin
  if new.invite_token is null then
    return new;
  end if;
  if tg_op = 'UPDATE' and new.invite_token is not distinct from old.invite_token
     and new.invite_status is not distinct from old.invite_status then
    return new;
  end if;
  select p.email, p.full_name into v_email, v_name from public.profiles p where p.id = new.trainer_id;
  insert into public.activity_logs (user_id, user_email, user_name, user_role, event_type, action, details)
  values (
    new.trainer_id, v_email, v_name, 'personal', 'convite',
    case
      when tg_op = 'INSERT' then 'Convite criado para aluno'
      when new.invite_status = 'ativo' then 'Convite aceito pelo aluno'
      else 'Convite atualizado'
    end,
    jsonb_build_object('student_id', new.id, 'student_email', new.email, 'invite_status', new.invite_status)
  );
  return new;
end;
$$;

drop trigger if exists trg_log_student_invite on public.students;
create trigger trg_log_student_invite
  after insert or update of invite_token, invite_status on public.students
  for each row
  execute function public.log_student_invite();

-- Índice para o rastreio por usuário no /admin
create index if not exists idx_activity_logs_email on public.activity_logs (lower(user_email), created_at desc);

-- ----------------------------------------------------------------------------
-- 6. log_activity_event endurecido: 'sistema' só para admin, exige sessão, limita tamanho
-- ----------------------------------------------------------------------------
create or replace function public.log_activity_event(
  p_event_type text,
  p_action text,
  p_details jsonb default '{}'::jsonb
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_email text;
  v_name text;
  v_role text;
  v_id uuid;
begin
  if p_event_type not in (
    'cadastro', 'login', 'convite', 'pagamento', 'erro', 'onboarding', 'solicitacao', 'sistema'
  ) then
    raise exception 'Tipo de evento inválido: %', p_event_type;
  end if;

  -- 'sistema' é reservado à auditoria do admin/servidor; anônimo não registra nada
  if v_uid is null or (p_event_type = 'sistema' and not public.is_admin()) then
    raise exception 'Registro de evento não permitido.' using errcode = '42501';
  end if;

  -- Limita tamanho para evitar abuso do log
  if length(coalesce(p_action, '')) > 300 or length(coalesce(p_details::text, '')) > 4000 then
    raise exception 'Evento muito grande.' using errcode = '22001';
  end if;

  if v_uid is not null then
    select p.email, p.full_name, p.role
      into v_email, v_name, v_role
    from public.profiles p
    where p.id = v_uid;

    if v_email is null then
      select u.email into v_email from auth.users u where u.id = v_uid;
    end if;
  end if;

  insert into public.activity_logs (
    user_id,
    user_email,
    user_name,
    user_role,
    event_type,
    action,
    details
  )
  values (
    v_uid,
    v_email,
    coalesce(v_name, 'Sistema'),
    coalesce(v_role, 'anon'),
    p_event_type,
    left(trim(p_action), 180),
    coalesce(p_details, '{}'::jsonb)
  )
  returning id into v_id;

  return v_id;
end;
$$;

grant execute on function public.log_activity_event(text, text, jsonb) to authenticated;

revoke execute on function public.log_activity_event(text, text, jsonb) from public, anon;
