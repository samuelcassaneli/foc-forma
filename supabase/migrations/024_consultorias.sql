-- ============================================================================
-- FOC Forma — Migração 024: consultoria agendada (foc-forma-consultoria.md)
-- ============================================================================
-- Aluno agenda (perfil público ou app), personal confirma e cola o link da sala (Meet/Zoom,
-- criado por ele) ou informa o local, os dois entram pelo app na hora marcada e o personal marca
-- como realizada (+ anotações). Sem videochamada embutida: o link é externo.
--
-- Segurança:
--   * RLS: personal só vê as dele, aluno só vê as dele, admin vê todas (somente leitura).
--   * Cliente NÃO grava direto na tabela: só pelas RPCs abaixo (SECURITY DEFINER), que conferem
--     quem chama, o status atual e as regras (assinatura ativa do personal, horário, link https).
--   * O aluno só agenda com personal com assinatura ativa (ou isento) e com perfil público ligado
--     ou que já seja o personal dele.
--   * O link/local só é gravado na confirmação (antes disso o aluno não tem o que ver).
--   * As anotações do personal ficam visíveis ao próprio aluno (são sobre ele).
-- Idempotente.
-- ============================================================================

create table if not exists public.consultorias (
  id uuid primary key default gen_random_uuid(),
  personal_id uuid not null references public.profiles (id) on delete cascade,
  aluno_id uuid not null references public.profiles (id) on delete cascade,
  -- Cópia no momento do pedido: o personal não lê o perfil do aluno pelo RLS
  aluno_nome text not null,
  aluno_email text not null,
  personal_nome text not null,
  data_hora timestamptz not null,
  duracao_min int not null default 30 check (duracao_min between 15 and 180),
  modo text not null check (modo in ('online', 'presencial')),
  status text not null default 'solicitada'
    check (status in ('solicitada', 'confirmada', 'recusada', 'cancelada', 'realizada')),
  link_reuniao text check (link_reuniao is null or (link_reuniao ~* '^https://[^[:space:]]+$' and length(link_reuniao) <= 500)),
  local text check (local is null or length(local) <= 300),
  objetivo text not null check (length(btrim(objetivo)) between 3 and 500),
  resposta_personal text check (resposta_personal is null or length(resposta_personal) <= 500),
  horario_sugerido timestamptz,
  motivo_cancelamento text check (motivo_cancelamento is null or length(motivo_cancelamento) <= 500),
  cancelado_por uuid,
  anotacoes_personal text check (anotacoes_personal is null or length(anotacoes_personal) <= 4000),
  criado_por text not null default 'aluno' check (criado_por in ('aluno', 'personal')),
  lembrete_enviado_em timestamptz,
  realizada_em timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_consultorias_personal_data on public.consultorias (personal_id, data_hora);
create index if not exists idx_consultorias_aluno_data on public.consultorias (aluno_id, data_hora);
create index if not exists idx_consultorias_lembrete on public.consultorias (data_hora)
  where status = 'confirmada' and lembrete_enviado_em is null;

alter table public.consultorias enable row level security;

drop policy if exists "consultorias_select_own" on public.consultorias;
create policy "consultorias_select_own" on public.consultorias
  for select to authenticated
  using (personal_id = auth.uid() or aluno_id = auth.uid() or public.is_admin());

-- Escrita só pelas RPCs (nenhuma policy de insert/update/delete para o cliente)
revoke all on public.consultorias from anon, authenticated;
grant select on public.consultorias to authenticated;
grant select, insert, update, delete on public.consultorias to service_role;

-- ----------------------------------------------------------------------------
-- Regras internas (sem EXECUTE para o cliente)
-- ----------------------------------------------------------------------------
-- Personal pode receber consultoria: assinatura vigente (mesmas regras do paywall) ou isento.
create or replace function public.trainer_accepts_consultoria(p_trainer uuid)
returns boolean
language sql
stable
security definer
set search_path = public, auth
as $$
  select exists (select 1 from public.profiles p where p.id = p_trainer and p.role = 'personal')
    and (
      exists (
        select 1 from auth.users u
        where u.id = p_trainer
          and u.email_confirmed_at is not null
          and lower(u.email) in ('samuel@focsmart.com.br')
      )
      or exists (
        select 1 from public.trainer_subscriptions ts
        where ts.trainer_id = p_trainer
          and (
            ts.status = 'cortesia'
            or (ts.status = 'ativo' and ts.current_period_end is not null and ts.current_period_end > now())
            or (ts.status = 'trial' and ts.trial_ends_at is not null and ts.trial_ends_at > now())
            or (ts.status = 'em_carencia' and ts.grace_period_ends_at is not null and ts.grace_period_ends_at > now())
          )
      )
    );
$$;
revoke all on function public.trainer_accepts_consultoria(uuid) from public, anon, authenticated;

-- Já existe consultoria confirmada do personal que se sobrepõe ao horário?
create or replace function public.consultoria_horario_ocupado(
  p_personal uuid, p_inicio timestamptz, p_duracao int, p_ignorar uuid
)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.consultorias c
    where c.personal_id = p_personal
      and c.status = 'confirmada'
      and (p_ignorar is null or c.id <> p_ignorar)
      and tstzrange(c.data_hora, c.data_hora + make_interval(mins => c.duracao_min))
          && tstzrange(p_inicio, p_inicio + make_interval(mins => p_duracao))
  );
$$;
revoke all on function public.consultoria_horario_ocupado(uuid, timestamptz, int, uuid) from public, anon, authenticated;

-- Valida link/local conforme o modo; devolve o par normalizado ou lança erro.
create or replace function public.consultoria_validar_sala(
  p_modo text, p_link text, p_local text, out o_link text, out o_local text
)
language plpgsql
immutable
as $$
begin
  if p_modo = 'online' then
    o_link := nullif(btrim(coalesce(p_link, '')), '');
    if o_link is null or o_link !~* '^https://[^[:space:]]+$' or length(o_link) > 500 then
      raise exception 'LINK_INVALIDO: cole o link da sala começando com https://' using errcode = '22023';
    end if;
    o_local := null;
  else
    o_local := nullif(btrim(coalesce(p_local, '')), '');
    if o_local is null or length(o_local) < 3 or length(o_local) > 300 then
      raise exception 'LOCAL_INVALIDO: informe o local da consultoria presencial.' using errcode = '22023';
    end if;
    o_link := null;
  end if;
end;
$$;
revoke all on function public.consultoria_validar_sala(text, text, text) from public, anon, authenticated;

-- ----------------------------------------------------------------------------
-- RPCs do aluno
-- ----------------------------------------------------------------------------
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
  if v_aluno.id is null or v_aluno.role <> 'aluno' then
    raise exception 'SOMENTE_ALUNO: só alunos agendam consultoria.' using errcode = '42501';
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

-- ----------------------------------------------------------------------------
-- RPCs do personal
-- ----------------------------------------------------------------------------
-- Personal agenda direto para um aluno dele (com conta): já nasce confirmada.
create or replace function public.personal_agendar_consultoria(
  p_student_id uuid,
  p_data_hora timestamptz,
  p_modo text,
  p_objetivo text,
  p_link text default null,
  p_local text default null,
  p_duracao_min int default 30
)
returns uuid
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_uid uuid := auth.uid();
  v_personal public.profiles%rowtype;
  v_student public.students%rowtype;
  v_sala record;
  v_id uuid;
begin
  select * into v_personal from public.profiles where id = v_uid;
  if v_uid is null or v_personal.id is null or v_personal.role <> 'personal' then
    raise exception 'SOMENTE_PERSONAL' using errcode = '42501';
  end if;
  if not public.has_active_trainer_subscription() then
    raise exception 'ASSINATURA_INATIVA: assine para agendar consultorias.' using errcode = '42501';
  end if;
  select * into v_student from public.students where id = p_student_id and trainer_id = v_uid;
  if v_student.id is null then
    raise exception 'ALUNO_NAO_ENCONTRADO' using errcode = '42501';
  end if;
  if v_student.user_id is null then
    raise exception 'ALUNO_SEM_CONTA: o aluno precisa aceitar o convite antes.' using errcode = '22023';
  end if;
  if p_modo is null or p_modo not in ('online', 'presencial') then
    raise exception 'MODO_INVALIDO' using errcode = '22023';
  end if;
  if p_duracao_min is null or p_duracao_min not between 15 and 180 then
    raise exception 'DURACAO_INVALIDA' using errcode = '22023';
  end if;
  if p_data_hora is null or p_data_hora < now() or p_data_hora > now() + interval '365 days' then
    raise exception 'HORARIO_INVALIDO: escolha um horário futuro.' using errcode = '22023';
  end if;
  if p_objetivo is null or length(btrim(p_objetivo)) not between 3 and 500 then
    raise exception 'OBJETIVO_INVALIDO: descreva o objetivo (3 a 500 caracteres).' using errcode = '22023';
  end if;
  select * into v_sala from public.consultoria_validar_sala(p_modo, p_link, p_local);
  if public.consultoria_horario_ocupado(v_uid, p_data_hora, p_duracao_min, null) then
    raise exception 'HORARIO_OCUPADO: você já tem consultoria confirmada nesse horário.' using errcode = '23P01';
  end if;

  insert into public.consultorias (
    personal_id, aluno_id, aluno_nome, aluno_email, personal_nome,
    data_hora, duracao_min, modo, status, link_reuniao, local, objetivo, criado_por
  ) values (
    v_uid, v_student.user_id, v_student.full_name, lower(v_student.email),
    coalesce(nullif(btrim(v_personal.full_name), ''), 'Personal'),
    p_data_hora, p_duracao_min, p_modo, 'confirmada', v_sala.o_link, v_sala.o_local,
    btrim(p_objetivo), 'personal'
  )
  returning id into v_id;
  return v_id;
end;
$$;
revoke all on function public.personal_agendar_consultoria(uuid, timestamptz, text, text, text, text, int) from public, anon;
grant execute on function public.personal_agendar_consultoria(uuid, timestamptz, text, text, text, text, int) to authenticated;

create or replace function public.confirmar_consultoria(
  p_id uuid, p_link text default null, p_local text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_c public.consultorias%rowtype;
  v_sala record;
begin
  select * into v_c from public.consultorias where id = p_id for update;
  if v_uid is null or v_c.id is null or v_c.personal_id <> v_uid then
    raise exception 'CONSULTORIA_NAO_ENCONTRADA' using errcode = '42501';
  end if;
  if v_c.status <> 'solicitada' then
    raise exception 'STATUS_INVALIDO: esta consultoria não está mais aguardando confirmação.' using errcode = '22023';
  end if;
  if not public.has_active_trainer_subscription() then
    raise exception 'ASSINATURA_INATIVA: assine para confirmar consultorias.' using errcode = '42501';
  end if;
  if v_c.data_hora < now() then
    raise exception 'HORARIO_PASSOU: o horário pedido já passou. Recuse sugerindo outro.' using errcode = '22023';
  end if;
  select * into v_sala from public.consultoria_validar_sala(v_c.modo, p_link, p_local);
  if public.consultoria_horario_ocupado(v_uid, v_c.data_hora, v_c.duracao_min, v_c.id) then
    raise exception 'HORARIO_OCUPADO: você já tem consultoria confirmada nesse horário.' using errcode = '23P01';
  end if;
  update public.consultorias
     set status = 'confirmada', link_reuniao = v_sala.o_link, local = v_sala.o_local,
         updated_at = now()
   where id = p_id;
end;
$$;
revoke all on function public.confirmar_consultoria(uuid, text, text) from public, anon;
grant execute on function public.confirmar_consultoria(uuid, text, text) to authenticated;

create or replace function public.recusar_consultoria(
  p_id uuid, p_mensagem text, p_horario_sugerido timestamptz default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_c public.consultorias%rowtype;
begin
  select * into v_c from public.consultorias where id = p_id for update;
  if v_uid is null or v_c.id is null or v_c.personal_id <> v_uid then
    raise exception 'CONSULTORIA_NAO_ENCONTRADA' using errcode = '42501';
  end if;
  if v_c.status <> 'solicitada' then
    raise exception 'STATUS_INVALIDO: esta consultoria não está mais aguardando confirmação.' using errcode = '22023';
  end if;
  if p_mensagem is null or length(btrim(p_mensagem)) not between 3 and 500 then
    raise exception 'MENSAGEM_OBRIGATORIA: escreva uma mensagem para o aluno (ex.: sugestão de horário).' using errcode = '22023';
  end if;
  if p_horario_sugerido is not null and p_horario_sugerido < now() then
    raise exception 'HORARIO_INVALIDO: sugira um horário futuro.' using errcode = '22023';
  end if;
  update public.consultorias
     set status = 'recusada', resposta_personal = btrim(p_mensagem),
         horario_sugerido = p_horario_sugerido, updated_at = now()
   where id = p_id;
end;
$$;
revoke all on function public.recusar_consultoria(uuid, text, timestamptz) from public, anon;
grant execute on function public.recusar_consultoria(uuid, text, timestamptz) to authenticated;

-- Aluno ou personal cancela (pedido em aberto ou confirmada que ainda não terminou)
create or replace function public.cancelar_consultoria(p_id uuid, p_motivo text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_c public.consultorias%rowtype;
begin
  select * into v_c from public.consultorias where id = p_id for update;
  if v_uid is null or v_c.id is null or (v_c.personal_id <> v_uid and v_c.aluno_id <> v_uid) then
    raise exception 'CONSULTORIA_NAO_ENCONTRADA' using errcode = '42501';
  end if;
  if v_c.status not in ('solicitada', 'confirmada') then
    raise exception 'STATUS_INVALIDO: esta consultoria não pode mais ser cancelada.' using errcode = '22023';
  end if;
  if p_motivo is not null and length(p_motivo) > 500 then
    raise exception 'MOTIVO_LONGO' using errcode = '22023';
  end if;
  update public.consultorias
     set status = 'cancelada', cancelado_por = v_uid,
         motivo_cancelamento = nullif(btrim(coalesce(p_motivo, '')), ''), updated_at = now()
   where id = p_id;
end;
$$;
revoke all on function public.cancelar_consultoria(uuid, text) from public, anon;
grant execute on function public.cancelar_consultoria(uuid, text) to authenticated;

-- Personal marca como realizada (a partir de 15 min antes do horário) com anotações rápidas
create or replace function public.concluir_consultoria(p_id uuid, p_anotacoes text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_c public.consultorias%rowtype;
begin
  select * into v_c from public.consultorias where id = p_id for update;
  if v_uid is null or v_c.id is null or v_c.personal_id <> v_uid then
    raise exception 'CONSULTORIA_NAO_ENCONTRADA' using errcode = '42501';
  end if;
  if v_c.status <> 'confirmada' then
    raise exception 'STATUS_INVALIDO: só consultorias confirmadas podem ser marcadas como realizadas.' using errcode = '22023';
  end if;
  if v_c.data_hora > now() + interval '15 minutes' then
    raise exception 'AINDA_NAO_COMECOU: marque como realizada depois da conversa.' using errcode = '22023';
  end if;
  if p_anotacoes is not null and length(p_anotacoes) > 4000 then
    raise exception 'ANOTACOES_LONGAS' using errcode = '22023';
  end if;
  update public.consultorias
     set status = 'realizada', realizada_em = now(),
         anotacoes_personal = nullif(btrim(coalesce(p_anotacoes, '')), ''), updated_at = now()
   where id = p_id;
end;
$$;
revoke all on function public.concluir_consultoria(uuid, text) from public, anon;
grant execute on function public.concluir_consultoria(uuid, text) to authenticated;

grant execute on all functions in schema public to service_role;
