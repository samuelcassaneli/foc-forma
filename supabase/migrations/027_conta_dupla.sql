-- ============================================================================
-- FOC Forma — Migração 027: conta dupla (personal também é aluno na mesma conta)
-- ============================================================================
-- Decisão do Samuel (11/dez/2026): o personal pode ser aluno dele mesmo (ou de outro personal)
-- com a mesma conta/e-mail. profiles.role NÃO muda (continua 'personal'); o "modo aluno" é só
-- contexto de tela. O RLS por dono já cobre os dois lados (trainer_id = auth.uid() e
-- user_id = auth.uid()); aqui só:
--   1. Auto-vínculo: a guarda de students.user_id (026) aceita user_id = auth.uid() apenas quando
--      o e-mail da ficha é o e-mail confirmado da própria conta (antes aceitava qualquer e-mail).
--   2. Consultoria: personal/admin com ficha de aluno pode pedir consultoria (como aluno);
--      ninguém agenda consultoria consigo mesmo (CONSULTORIA_CONSIGO).
--   3. Sem cobrança para si mesmo: student_payments recusa a própria ficha (AUTO_COBRANCA).
--   4. Correção pontual: fichas em que o personal cadastrou o próprio e-mail (convite pendente)
--      passam a ativas e vinculadas a ele. Nada é apagado.
-- Idempotente.
-- ============================================================================

-- 1) Guarda do vínculo: auto-vínculo só com o próprio e-mail confirmado ------------------------
create or replace function public.guard_student_user_link()
returns trigger
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  if new.user_id is null then
    return new;
  end if;
  if tg_op = 'UPDATE' and old.user_id is not distinct from new.user_id then
    return new;
  end if;
  if auth.uid() is null or public.is_admin() then
    return new;
  end if;
  if auth.uid() = new.user_id
     and lower(coalesce(new.email, '')) =
         lower(coalesce((select u.email from auth.users u where u.id = auth.uid()), '')) then
    return new;
  end if;
  raise exception 'VINCULO_SO_COM_ACEITE: o aluno precisa aceitar o convite.' using errcode = '42501';
end;
$$;
revoke all on function public.guard_student_user_link() from public, anon, authenticated;

-- 2a) Aluno (ou personal/admin com ficha de aluno) pede consultoria; nunca consigo mesmo --------
create or replace function public.solicitar_consultoria(
  p_personal_id uuid,
  p_data_hora timestamptz,
  p_modo text,
  p_objetivo text,
  p_duracao_min int default 30
)
returns uuid
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_uid uuid := auth.uid();
  v_aluno public.profiles%rowtype;
  v_personal public.profiles%rowtype;
  v_id uuid;
begin
  if v_uid is null then
    raise exception 'NAO_AUTENTICADO' using errcode = '42501';
  end if;
  select * into v_aluno from public.profiles where id = v_uid;
  if v_aluno.id is null
     or not (
       v_aluno.role = 'aluno'
       or exists (select 1 from public.students s where s.user_id = v_uid)
     ) then
    raise exception 'SOMENTE_ALUNO: só alunos agendam consultoria.' using errcode = '42501';
  end if;
  if p_personal_id = v_uid then
    raise exception 'CONSULTORIA_CONSIGO: você não agenda consultoria consigo mesmo.' using errcode = '22023';
  end if;

  select * into v_personal from public.profiles where id = p_personal_id and role = 'personal';
  if v_personal.id is null
     or not (
       coalesce(v_personal.public_profile_enabled, false)
       or exists (select 1 from public.students s where s.trainer_id = p_personal_id and s.user_id = v_uid)
     )
     or not public.trainer_accepts_consultoria(p_personal_id) then
    raise exception 'PERSONAL_INDISPONIVEL: este personal não está recebendo agendamentos.' using errcode = '42501';
  end if;

  if p_modo is null or p_modo not in ('online', 'presencial') then
    raise exception 'MODO_INVALIDO' using errcode = '22023';
  end if;
  if p_duracao_min is null or p_duracao_min not between 15 and 180 then
    raise exception 'DURACAO_INVALIDA' using errcode = '22023';
  end if;
  if p_data_hora is null or p_data_hora < now() + interval '30 minutes'
     or p_data_hora > now() + interval '120 days' then
    raise exception 'HORARIO_INVALIDO: escolha um horário a partir de 30 minutos e até 120 dias.' using errcode = '22023';
  end if;
  if p_objetivo is null or length(btrim(p_objetivo)) not between 3 and 500 then
    raise exception 'OBJETIVO_INVALIDO: descreva seu objetivo (3 a 500 caracteres).' using errcode = '22023';
  end if;

  -- Contra abuso: até 3 pedidos em aberto com o mesmo personal e 10 por dia no total
  if (select count(*) from public.consultorias c
      where c.aluno_id = v_uid and c.personal_id = p_personal_id
        and c.status = 'solicitada' and c.data_hora > now()) >= 3
     or (select count(*) from public.consultorias c
         where c.aluno_id = v_uid and c.created_at > now() - interval '24 hours') >= 10 then
    raise exception 'LIMITE_SOLICITACOES: você já tem pedidos em aberto. Aguarde a resposta do personal.' using errcode = '54000';
  end if;

  insert into public.consultorias (
    personal_id, aluno_id, aluno_nome, aluno_email, personal_nome,
    data_hora, duracao_min, modo, status, objetivo, criado_por
  ) values (
    p_personal_id, v_uid, coalesce(nullif(btrim(v_aluno.full_name), ''), 'Aluno'),
    lower(coalesce((select u.email from auth.users u where u.id = v_uid), v_aluno.email, '')),
    coalesce(nullif(btrim(v_personal.full_name), ''), 'Personal'),
    p_data_hora, p_duracao_min, p_modo, 'solicitada', btrim(p_objetivo), 'aluno'
  )
  returning id into v_id;
  return v_id;
end;
$$;
revoke all on function public.solicitar_consultoria(uuid, timestamptz, text, text, int) from public, anon;
grant execute on function public.solicitar_consultoria(uuid, timestamptz, text, text, int) to authenticated;

-- 2b) Trava de banco para qualquer caminho (inclui personal_agendar_consultoria) ----------------
create or replace function public.guard_consultoria_consigo()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.personal_id = new.aluno_id then
    raise exception 'CONSULTORIA_CONSIGO: você não agenda consultoria consigo mesmo.' using errcode = '22023';
  end if;
  return new;
end;
$$;
revoke all on function public.guard_consultoria_consigo() from public, anon, authenticated;

drop trigger if exists trg_guard_consultoria_consigo on public.consultorias;
create trigger trg_guard_consultoria_consigo
  before insert or update of personal_id, aluno_id on public.consultorias
  for each row execute function public.guard_consultoria_consigo();

-- 3) Sem cobrança para a própria ficha ----------------------------------------------------------
create or replace function public.guard_student_payment_self()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if exists (
    select 1 from public.students s
    where s.id = new.student_id and s.user_id is not null and s.user_id = s.trainer_id
  ) then
    raise exception 'AUTO_COBRANCA: você não cobra de si mesmo.' using errcode = '22023';
  end if;
  return new;
end;
$$;
revoke all on function public.guard_student_payment_self() from public, anon, authenticated;

drop trigger if exists trg_guard_student_payment_self on public.student_payments;
create trigger trg_guard_student_payment_self
  before insert or update of student_id on public.student_payments
  for each row execute function public.guard_student_payment_self();

-- 4) Correção pontual: personal que cadastrou o próprio e-mail como aluno -----------------------
-- (caso do Marcos, 11/dez). Só onde a conta ainda não tem ficha vinculada (students.user_id UNIQUE).
update public.students s
set user_id = s.trainer_id,
    invite_status = 'ativo',
    invite_token = null
from auth.users u
where u.id = s.trainer_id
  and s.user_id is null
  and lower(s.email) = lower(u.email)
  and not exists (select 1 from public.students x where x.user_id = s.trainer_id);
