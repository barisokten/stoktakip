-- =====================================================================
-- Çevrimdışı kayıt desteği: tekrarsız (idempotent) yazma
--
-- Telefon kaydı bağlantı yokken kuyruğa alır ve sonra gönderir. Ağ yanıtı yolda
-- kaybolursa aynı kayıt ikinci kez gönderilebilir. Her kayda istemcinin ürettiği
-- client_id eşlik eder; aynı client_id ikinci kez gelirse yeni satır açılmaz,
-- ilk kayıt aynen döndürülür.
--
-- Aroma tanımlamada client_id aromanın kendi id'si olur. Böylece çevrimdışı
-- tanımlanan bir malzemeye, sunucuya ulaşmadan da harcama kuyruğa alınabilir.
-- =====================================================================

alter table public.tobacco_transactions add column client_id uuid;
alter table public.aroma_logs           add column client_id uuid;
create unique index tobacco_tx_client_id on public.tobacco_transactions (client_id) where client_id is not null;
create unique index aroma_logs_client_id on public.aroma_logs (client_id) where client_id is not null;

-- Eski imzalar silinir: aynı adla varsayılan parametreli ikinci bir sürüm,
-- PostgREST'te "hangi fonksiyon?" belirsizliği yaratır.
drop function public.record_tobacco_transaction(public.movement_type, public.tobacco_type, numeric, timestamptz, text, text, text);
drop function public.create_aroma(text, numeric, public.amount_unit, timestamptz, text, text);
drop function public.record_aroma_usage(uuid, numeric, timestamptz, text, text);
drop function public.restock_aroma(uuid, numeric, timestamptz, text, text);

create function public.record_tobacco_transaction(
  p_movement_type    public.movement_type,
  p_tobacco_type     public.tobacco_type,
  p_amount_kg        numeric,
  p_transaction_date timestamptz,
  p_receiver_name    text,
  p_signature_path   text,
  p_note             text default null,
  p_client_id        uuid default null)
returns public.tobacco_transactions
language plpgsql security definer set search_path = '' as $$
declare
  v_net numeric;
  v_row public.tobacco_transactions;
begin
  if p_client_id is not null then
    select * into v_row from public.tobacco_transactions where client_id = p_client_id;
    if found then
      if v_row.created_by <> auth.uid() then
        raise exception 'Bu kayıt başka bir kullanıcıya ait' using errcode = '42501';
      end if;
      return v_row; -- daha önce kaydedilmiş: tekrar yazma
    end if;
  end if;

  perform public._assert_writer(p_signature_path, p_transaction_date, p_receiver_name);
  if p_amount_kg is null or p_amount_kg <= 0 then
    raise exception 'Miktar sıfırdan büyük olmalı' using errcode = '22023', hint = 'INVALID_AMOUNT';
  end if;

  perform pg_advisory_xact_lock(hashtext('tobacco:' || p_tobacco_type::text));

  if p_movement_type = 'OUT' then
    select coalesce(sum(case when movement_type = 'IN' then amount_kg else -amount_kg end), 0)
      into v_net
      from public.tobacco_transactions
     where tobacco_type = p_tobacco_type;
    if round(p_amount_kg, 2) > v_net then
      raise exception 'Yetersiz stok: depoda % kg var', v_net
        using errcode = 'P0001', hint = 'INSUFFICIENT_STOCK', detail = v_net::text;
    end if;
  end if;

  insert into public.tobacco_transactions
    (movement_type, tobacco_type, amount_kg, transaction_date, receiver_name, signature_path, note, created_by, client_id)
  values
    (p_movement_type, p_tobacco_type, round(p_amount_kg, 2), p_transaction_date, btrim(p_receiver_name),
     p_signature_path, nullif(btrim(p_note), ''), auth.uid(), p_client_id)
  returning * into v_row;
  return v_row;
end $$;

create function public.create_aroma(
  p_name           text,
  p_initial_amount numeric,
  p_unit           public.amount_unit,
  p_action_date    timestamptz,
  p_user_name      text,
  p_signature_path text,
  p_client_id      uuid default null)
returns public.aromas
language plpgsql security definer set search_path = '' as $$
declare v_row public.aromas;
begin
  if p_client_id is not null then
    select * into v_row from public.aromas where id = p_client_id;
    if found then
      return v_row;
    end if;
  end if;

  perform public._assert_writer(p_signature_path, p_action_date, p_user_name);
  if p_initial_amount is null or p_initial_amount <= 0 then
    raise exception 'Başlangıç miktarı sıfırdan büyük olmalı' using errcode = '22023', hint = 'INVALID_AMOUNT';
  end if;
  if exists (select 1 from public.aromas where lower(btrim(name)) = lower(btrim(p_name))) then
    raise exception 'Bu adla tanımlı bir malzeme zaten var' using errcode = '23505', hint = 'DUPLICATE_NAME';
  end if;

  insert into public.aromas (id, name, initial_amount, remaining_amount, unit, created_by)
  values (coalesce(p_client_id, gen_random_uuid()), btrim(p_name), round(p_initial_amount, 3), round(p_initial_amount, 3), p_unit, auth.uid())
  returning * into v_row;

  insert into public.aroma_logs (aroma_id, action_type, amount, remaining_after, action_date, user_name, signature_path, created_by, client_id)
  values (v_row.id, 'CREATED', v_row.initial_amount, v_row.remaining_amount, p_action_date, btrim(p_user_name), p_signature_path, auth.uid(), p_client_id);
  return v_row;
end $$;

-- Harcama ve stok ekleme ortak gövde
create function public._aroma_movement(
  p_kind           public.aroma_action_type,
  p_aroma_id       uuid,
  p_amount         numeric,
  p_action_date    timestamptz,
  p_user_name      text,
  p_signature_path text,
  p_client_id      uuid)
returns public.aroma_logs
language plpgsql security definer set search_path = '' as $$
declare
  v_aroma public.aromas;
  v_log   public.aroma_logs;
  v_amt   numeric := round(p_amount, 3);
begin
  if p_client_id is not null then
    select * into v_log from public.aroma_logs where client_id = p_client_id;
    if found then
      if v_log.created_by <> auth.uid() then
        raise exception 'Bu kayıt başka bir kullanıcıya ait' using errcode = '42501';
      end if;
      return v_log;
    end if;
  end if;

  perform public._assert_writer(p_signature_path, p_action_date, p_user_name);
  if v_amt is null or v_amt <= 0 then
    raise exception 'Miktar sıfırdan büyük olmalı' using errcode = '22023', hint = 'INVALID_AMOUNT';
  end if;

  select * into v_aroma from public.aromas where id = p_aroma_id and not is_archived for update;
  if not found then
    raise exception 'Malzeme bulunamadı' using errcode = 'P0002', hint = 'NOT_FOUND';
  end if;

  if p_kind = 'USED' then
    if v_amt > v_aroma.remaining_amount then
      raise exception 'Yetersiz stok: kalan % %', v_aroma.remaining_amount, v_aroma.unit
        using errcode = 'P0001', hint = 'INSUFFICIENT_STOCK', detail = v_aroma.remaining_amount::text;
    end if;
    update public.aromas set remaining_amount = remaining_amount - v_amt
     where id = p_aroma_id returning * into v_aroma;
  else
    update public.aromas
       set remaining_amount = remaining_amount + v_amt,
           initial_amount   = remaining_amount + v_amt
     where id = p_aroma_id returning * into v_aroma;
  end if;

  insert into public.aroma_logs (aroma_id, action_type, amount, remaining_after, action_date, user_name, signature_path, created_by, client_id)
  values (p_aroma_id, p_kind, v_amt, v_aroma.remaining_amount, p_action_date, btrim(p_user_name), p_signature_path, auth.uid(), p_client_id)
  returning * into v_log;
  return v_log;
end $$;

create function public.record_aroma_usage(
  p_aroma_id uuid, p_used_amount numeric, p_action_date timestamptz, p_user_name text, p_signature_path text,
  p_client_id uuid default null)
returns public.aroma_logs language sql security definer set search_path = '' as $$
  select public._aroma_movement('USED', p_aroma_id, p_used_amount, p_action_date, p_user_name, p_signature_path, p_client_id);
$$;

create function public.restock_aroma(
  p_aroma_id uuid, p_added_amount numeric, p_action_date timestamptz, p_user_name text, p_signature_path text,
  p_client_id uuid default null)
returns public.aroma_logs language sql security definer set search_path = '' as $$
  select public._aroma_movement('RESTOCKED', p_aroma_id, p_added_amount, p_action_date, p_user_name, p_signature_path, p_client_id);
$$;

-- Çevrimdışı kayıt telefon saatiyle gelir: kuyrukta birkaç gün beklemiş olabilir.
-- _assert_writer'daki "bir yıldan eski olamaz" ve "ileri tarih" kuralları geçerliliğini korur.

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function
  public.is_active_user(), public.is_admin(),
  public.record_tobacco_transaction(public.movement_type, public.tobacco_type, numeric, timestamptz, text, text, text, uuid),
  public.create_aroma(text, numeric, public.amount_unit, timestamptz, text, text, uuid),
  public.record_aroma_usage(uuid, numeric, timestamptz, text, text, uuid),
  public.restock_aroma(uuid, numeric, timestamptz, text, text, uuid),
  public.set_aroma_archived(uuid, boolean),
  public.mark_password_changed()
to authenticated;
