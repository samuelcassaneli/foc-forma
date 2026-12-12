-- Parse TLV and CRC again in Postgres so bypassing the UI cannot save invalid Pix.
create function public.bank_pix_fields(value text) returns jsonb
language plpgsql immutable set search_path=public as $$
declare pos integer:=1; size integer; tag text; result jsonb:='{}';
begin
 while pos<=length(value) loop
  if substring(value,pos,4) !~ '^[0-9]{4}$' then raise exception 'Invalid TLV'; end if;
  tag:=substring(value,pos,2); size:=substring(value,pos+2,2)::integer;
  if size=0 or pos+3+size>length(value) or result ? tag then raise exception 'Invalid TLV'; end if;
  result:=result || jsonb_build_object(tag,substring(value,pos+4,size)); pos:=pos+4+size;
 end loop;
 return result;
end; $$;
create function public.valid_bank_pix(value text) returns boolean
language plpgsql immutable set search_path=public as $$
declare crc integer:=65535; i integer; bit integer; f jsonb; account jsonb; candidate jsonb; entry record; count_pix integer:=0;
begin
 if value is null or length(value)>1024 or value !~ '6304[0-9A-Fa-f]{4}$' then return false; end if;
 for i in 1..length(value)-4 loop
  crc:=crc # (ascii(substring(value,i,1)) << 8);
  for bit in 1..8 loop
   if (crc & 32768)<>0 then crc:=((crc << 1) # 4129) & 65535; else crc:=(crc << 1) & 65535; end if;
  end loop;
 end loop;
 if upper(lpad(to_hex(crc),4,'0'))<>upper(right(value,4)) then return false; end if;
 f:=public.bank_pix_fields(value);
 if f->>'00' is distinct from '01' or f->>'53' is distinct from '986' or f->>'58' is distinct from 'BR'
 or coalesce(f->>'52','') !~ '^[0-9]{4}$' or not(f ? '59' and f ? '60' and f ? '62') then return false; end if;
 if f ? '01' and f->>'01' not in ('11','12') then return false; end if;
 if coalesce(public.bank_pix_fields(f->>'62')->>'05','') !~ '^(\*\*\*|[a-zA-Z0-9]{1,25})$' or length(f->>'59')>25 or length(f->>'60')>15 then return false;end if;
 for entry in select * from jsonb_each_text(f) loop
  if entry.key::integer between 26 and 51 then
   candidate:=public.bank_pix_fields(entry.value);
   if lower(candidate->>'00')='br.gov.bcb.pix' then count_pix:=count_pix+1;account:=candidate;end if;
  end if;
 end loop;
 if count_pix<>1 or ((account ? '01')=(account ? '25')) then return false;end if;
 if account ? '01' and (length(account->>'01')>77 or account->>'01' !~ '^[!-~]+$') then return false;end if;
 if account ? '25' and (length(account->>'25')>77 or account->>'25' !~* '^[a-z0-9.-]+\.[a-z]{2,}([/:?][^[:space:]]*)?$') then return false;end if;
 if f ? '54' and (f->>'54' !~ '^[0-9]{1,10}(\.[0-9]{2})?$' or (f->>'54')::numeric<=0) then return false; end if;
 return true;
exception when others then return false;
end; $$;
revoke all on function public.bank_pix_fields(text), public.valid_bank_pix(text) from public, anon;
grant execute on function public.bank_pix_fields(text), public.valid_bank_pix(text) to authenticated;

-- Additive: no profile/payment backfill or changes to existing user data.
create table public.trainer_bank_pix (
 trainer_id uuid primary key references public.profiles(id) on delete cascade,
 mode text not null default 'system' check (mode in ('system','bank')),
 image_path text,
 payload text,
 check ((image_path is null and payload is null and mode = 'system') or
   (image_path is not null and payload is not null and image_path like trainer_id::text || '/%' and image_path ~ '^[0-9a-f-]+/[0-9a-f-]+\.png$' and length(payload) between 50 and 1024 and public.valid_bank_pix(payload)))
);
alter table public.trainer_bank_pix enable row level security;
revoke all on public.trainer_bank_pix from anon;
grant select, insert, update, delete on public.trainer_bank_pix to authenticated;
create policy bank_pix_owner on public.trainer_bank_pix for all to authenticated
 using (trainer_id = auth.uid() and exists (select 1 from public.profiles where id=auth.uid() and role='personal'))
 with check (trainer_id = auth.uid() and exists (select 1 from public.profiles where id=auth.uid() and role='personal'));

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('bank-pix','bank-pix',false,2097152,array['image/png']) on conflict (id) do nothing;
create policy bank_pix_upload on storage.objects for insert to authenticated
 with check (bucket_id='bank-pix' and (storage.foldername(name))[1]=auth.uid()::text
 and exists(select 1 from public.profiles where id=auth.uid() and role='personal'));
create policy bank_pix_owner_read on storage.objects for select to authenticated
 using (bucket_id='bank-pix' and (storage.foldername(name))[1]=auth.uid()::text);
create policy bank_pix_owner_delete on storage.objects for delete to authenticated
 using (bucket_id='bank-pix' and (storage.foldername(name))[1]=auth.uid()::text);
-- Student reads only the currently selected image for a payment they own.
create function public.can_read_bank_pix(object_path text) returns boolean
language sql stable security definer set search_path=public as $$
 select exists(select 1 from trainer_bank_pix b join student_payments p on p.trainer_id=b.trainer_id
 join students s on s.id=p.student_id
 where b.image_path=object_path and b.mode='bank' and s.user_id=auth.uid() and p.status<>'pago');
$$;
revoke all on function public.can_read_bank_pix(text) from public, anon;
grant execute on function public.can_read_bank_pix(text) to authenticated;
create policy bank_pix_student_read on storage.objects for select to authenticated
 using (bucket_id='bank-pix' and public.can_read_bank_pix(name));

drop function public.list_payment_pix_details();
create function public.list_payment_pix_details()
returns table(payment_id uuid, pix_key text, receiver_name text, receiver_city text, bank_qr_mode text, bank_qr_path text, bank_qr_payload text)
language sql stable security definer set search_path=public as $$
 select p.id, coalesce(nullif(trim(p.pix_key),''), nullif(trim(t.pix_key),'')),
 coalesce(nullif(trim(t.pix_receiver_name),''),t.full_name),t.city,
 coalesce(b.mode,'system'), case when b.mode='bank' then b.image_path end, case when b.mode='bank' then b.payload end
 from student_payments p join profiles t on t.id=p.trainer_id join students s on s.id=p.student_id
 left join trainer_bank_pix b on b.trainer_id=t.id
 where auth.uid() is not null and (p.trainer_id=auth.uid() or s.user_id=auth.uid() or public.is_admin());
$$;
revoke all on function public.list_payment_pix_details() from public, anon;
grant execute on function public.list_payment_pix_details() to authenticated;
