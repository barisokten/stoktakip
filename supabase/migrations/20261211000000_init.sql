-- =====================================================================
-- StokTakip · ilk şema
-- Tütün giriş/çıkış hareketleri, aroma/ilaç stokları, imzalı denetim kaydı.
--
-- Tasarım ilkeleri
--  * Hareket tabloları değiştirilemez (append-only). İstemci doğrudan
--    INSERT/UPDATE/DELETE yapamaz; tüm yazma işlemleri aşağıdaki
--    SECURITY DEFINER fonksiyonlarından geçer ve stok kontrolü orada yapılır.
--  * Şifreler Supabase Auth'ta (auth.users.encrypted_password, bcrypt)
--    tutulur; public.users yalnızca profil ve rol bilgisini taşır.
--  * İmzalar 'signatures' adlı özel Storage kovasında PNG olarak saklanır;
--    tablolarda nesne yolu (signature_path) tutulur.
-- =====================================================================

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------
-- Tipler
-- ---------------------------------------------------------------------
create type public.user_role         as enum ('PERSONEL', 'YONETICI');
create type public.movement_type     as enum ('IN', 'OUT');          -- IN = Stok (giriş), OUT = Giden ürün
create type public.tobacco_type      as enum ('CHOPPED', 'LEAF');    -- Doğranmış, Yaprak
create type public.amount_unit       as enum ('L', 'KG');
create type public.aroma_action_type as enum ('CREATED', 'USED', 'RESTOCKED');

-- ---------------------------------------------------------------------
-- Kullanıcılar (auth.users ile 1-1)
-- ---------------------------------------------------------------------
create table public.users (
  id                   uuid primary key references auth.users (id) on delete cascade,
  full_name            text not null check (char_length(btrim(full_name)) between 3 and 120),
  email                text not null unique check (email = lower(email)),
  role                 public.user_role not null default 'PERSONEL',
  is_active            boolean not null default true,
  must_change_password boolean not null default false,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);
comment on table public.users is 'Uygulama kullanıcı profili. Şifre hash''i auth.users içindedir.';

create or replace function public.touch_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

create trigger users_touch before update on public.users
  for each row execute function public.touch_updated_at();

-- Auth'ta kullanıcı oluşunca profili yarat.
-- Rol yalnızca app_metadata'dan okunur: app_metadata'yı sadece service_role
-- (admin-users Edge Function) yazabilir, kullanıcı kendine rol veremez.
create or replace function public.handle_new_auth_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.users (id, full_name, email, role, must_change_password)
  values (
    new.id,
    coalesce(nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''), split_part(new.email, '@', 1)),
    lower(new.email),
    case when new.raw_app_meta_data ->> 'role' = 'YONETICI' then 'YONETICI'::public.user_role
         else 'PERSONEL'::public.user_role end,
    coalesce((new.raw_app_meta_data ->> 'must_change_password')::boolean, false)
  );
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();

-- Yetki yardımcıları
create or replace function public.is_active_user()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.users u where u.id = auth.uid() and u.is_active);
$$;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.users u
                 where u.id = auth.uid() and u.is_active and u.role = 'YONETICI');
$$;

-- ---------------------------------------------------------------------
-- Tütün hareketleri
-- ---------------------------------------------------------------------
create table public.tobacco_transactions (
  id               uuid primary key default gen_random_uuid(),
  movement_type    public.movement_type not null,
  tobacco_type     public.tobacco_type  not null,
  amount_kg        numeric(12,2) not null check (amount_kg > 0 and amount_kg <= 1000000),
  transaction_date timestamptz   not null,
  receiver_name    text not null check (char_length(btrim(receiver_name)) between 3 and 120),
  signature_path   text not null,
  note             text check (note is null or char_length(note) <= 500),
  created_by       uuid not null references public.users (id),
  created_at       timestamptz not null default now()
);
create index tobacco_tx_type_date on public.tobacco_transactions (tobacco_type, movement_type, transaction_date desc);
create index tobacco_tx_date      on public.tobacco_transactions (transaction_date desc);

-- ---------------------------------------------------------------------
-- Aroma / ilaç
-- ---------------------------------------------------------------------
create table public.aromas (
  id               uuid primary key default gen_random_uuid(),
  name             text not null check (char_length(btrim(name)) between 2 and 120),
  initial_amount   numeric(12,3) not null check (initial_amount > 0),
  remaining_amount numeric(12,3) not null check (remaining_amount >= 0),
  unit             public.amount_unit not null,
  is_archived      boolean not null default false,
  created_by       uuid references public.users (id),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint aromas_remaining_le_initial check (remaining_amount <= initial_amount)
);
create unique index aromas_name_unique on public.aromas (lower(btrim(name)));
create trigger aromas_touch before update on public.aromas
  for each row execute function public.touch_updated_at();

create table public.aroma_logs (
  id              uuid primary key default gen_random_uuid(),
  aroma_id        uuid not null references public.aromas (id) on delete restrict,
  action_type     public.aroma_action_type not null,
  amount          numeric(12,3) not null check (amount > 0),   -- harcanan / eklenen / başlangıç miktarı
  remaining_after numeric(12,3) not null check (remaining_after >= 0),
  action_date     timestamptz not null,
  user_name       text not null check (char_length(btrim(user_name)) between 3 and 120),
  signature_path  text not null,
  created_by      uuid not null references public.users (id),
  created_at      timestamptz not null default now()
);
create index aroma_logs_aroma_date on public.aroma_logs (aroma_id, action_date desc);
create index aroma_logs_date       on public.aroma_logs (action_date desc);

-- Hareket kayıtları değiştirilemez (service_role dahil, yanlışlıkla bile).
create or replace function public.forbid_mutation()
returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception 'Denetim kayıtları değiştirilemez veya silinemez'
    using errcode = 'P0001', hint = 'IMMUTABLE_LOG';
end $$;

create trigger tobacco_tx_immutable before update or delete on public.tobacco_transactions
  for each row execute function public.forbid_mutation();
create trigger aroma_logs_immutable before update or delete on public.aroma_logs
  for each row execute function public.forbid_mutation();

-- ---------------------------------------------------------------------
-- Görünümler
-- ---------------------------------------------------------------------
create view public.tobacco_stock with (security_invoker = true) as
select t.tobacco_type,
       coalesce(sum(x.amount_kg) filter (where x.movement_type = 'IN'),  0)::numeric(14,2) as total_in_kg,
       coalesce(sum(x.amount_kg) filter (where x.movement_type = 'OUT'), 0)::numeric(14,2) as total_out_kg,
       coalesce(sum(case when x.movement_type = 'IN' then x.amount_kg else -x.amount_kg end), 0)::numeric(14,2) as net_kg,
       count(x.id)::int as movement_count,
       max(x.transaction_date) as last_movement_at
from (values ('CHOPPED'::public.tobacco_type), ('LEAF'::public.tobacco_type)) as t (tobacco_type)
left join public.tobacco_transactions x on x.tobacco_type = t.tobacco_type
group by t.tobacco_type;

-- Birleşik, imzalı işlem geçmişi (yönetici paneli + ana sayfa)
create view public.activity_feed with (security_invoker = true) as
select x.id,
       'TOBACCO'::text          as kind,
       x.movement_type::text    as action,
       x.tobacco_type::text     as subject_code,
       case x.tobacco_type when 'CHOPPED' then 'Doğranmış tütün' else 'Yaprak tütün' end as subject,
       x.amount_kg::numeric     as amount,
       'KG'::text               as unit,
       null::numeric            as remaining_after,
       x.transaction_date       as occurred_at,
       x.receiver_name          as actor_name,
       x.signature_path,
       x.created_by,
       x.created_at
from public.tobacco_transactions x
union all
select l.id,
       'AROMA',
       l.action_type::text,
       a.id::text,
       a.name,
       l.amount,
       a.unit::text,
       l.remaining_after,
       l.action_date,
       l.user_name,
       l.signature_path,
       l.created_by,
       l.created_at
from public.aroma_logs l
join public.aromas a on a.id = l.aroma_id;

-- ---------------------------------------------------------------------
-- Yazma fonksiyonları (tek kapı)
-- ---------------------------------------------------------------------
create or replace function public._assert_writer(p_signature_path text, p_date timestamptz, p_name text)
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_active_user() then
    raise exception 'Bu işlem için yetkiniz yok' using errcode = '42501';
  end if;
  if p_signature_path is null or p_signature_path not like auth.uid()::text || '/%' then
    raise exception 'Geçerli bir imza gerekli' using errcode = '22023', hint = 'SIGNATURE_REQUIRED';
  end if;
  if not exists (select 1 from storage.objects o
                 where o.bucket_id = 'signatures' and o.name = p_signature_path) then
    raise exception 'İmza dosyası bulunamadı' using errcode = '22023', hint = 'SIGNATURE_REQUIRED';
  end if;
  if p_date is null or p_date > now() + interval '10 minutes' then
    raise exception 'İşlem tarihi ileri bir zaman olamaz' using errcode = '22023', hint = 'FUTURE_DATE';
  end if;
  if p_date < now() - interval '1 year' then
    raise exception 'İşlem tarihi bir yıldan eski olamaz' using errcode = '22023', hint = 'OLD_DATE';
  end if;
  if p_name is null or char_length(btrim(p_name)) < 3 then
    raise exception 'Ad soyad gerekli' using errcode = '22023', hint = 'NAME_REQUIRED';
  end if;
end $$;

create or replace function public.record_tobacco_transaction(
  p_movement_type  public.movement_type,
  p_tobacco_type   public.tobacco_type,
  p_amount_kg      numeric,
  p_transaction_date timestamptz,
  p_receiver_name  text,
  p_signature_path text,
  p_note           text default null)
returns public.tobacco_transactions
language plpgsql security definer set search_path = '' as $$
declare
  v_net numeric;
  v_row public.tobacco_transactions;
begin
  perform public._assert_writer(p_signature_path, p_transaction_date, p_receiver_name);
  if p_amount_kg is null or p_amount_kg <= 0 then
    raise exception 'Miktar sıfırdan büyük olmalı' using errcode = '22023', hint = 'INVALID_AMOUNT';
  end if;

  -- Aynı tütün türüne eş zamanlı yazmaları sırala (stok yarışı olmasın).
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
    (movement_type, tobacco_type, amount_kg, transaction_date, receiver_name, signature_path, note, created_by)
  values
    (p_movement_type, p_tobacco_type, round(p_amount_kg, 2), p_transaction_date, btrim(p_receiver_name),
     p_signature_path, nullif(btrim(p_note), ''), auth.uid())
  returning * into v_row;
  return v_row;
end $$;

create or replace function public.create_aroma(
  p_name           text,
  p_initial_amount numeric,
  p_unit           public.amount_unit,
  p_action_date    timestamptz,
  p_user_name      text,
  p_signature_path text)
returns public.aromas
language plpgsql security definer set search_path = '' as $$
declare v_row public.aromas;
begin
  perform public._assert_writer(p_signature_path, p_action_date, p_user_name);
  if p_initial_amount is null or p_initial_amount <= 0 then
    raise exception 'Başlangıç miktarı sıfırdan büyük olmalı' using errcode = '22023', hint = 'INVALID_AMOUNT';
  end if;
  if exists (select 1 from public.aromas where lower(btrim(name)) = lower(btrim(p_name))) then
    raise exception 'Bu adla tanımlı bir malzeme zaten var' using errcode = '23505', hint = 'DUPLICATE_NAME';
  end if;

  insert into public.aromas (name, initial_amount, remaining_amount, unit, created_by)
  values (btrim(p_name), round(p_initial_amount, 3), round(p_initial_amount, 3), p_unit, auth.uid())
  returning * into v_row;

  insert into public.aroma_logs (aroma_id, action_type, amount, remaining_after, action_date, user_name, signature_path, created_by)
  values (v_row.id, 'CREATED', v_row.initial_amount, v_row.remaining_amount, p_action_date, btrim(p_user_name), p_signature_path, auth.uid());
  return v_row;
end $$;

create or replace function public.record_aroma_usage(
  p_aroma_id       uuid,
  p_used_amount    numeric,
  p_action_date    timestamptz,
  p_user_name      text,
  p_signature_path text)
returns public.aroma_logs
language plpgsql security definer set search_path = '' as $$
declare
  v_aroma public.aromas;
  v_log   public.aroma_logs;
  v_used  numeric := round(p_used_amount, 3);
begin
  perform public._assert_writer(p_signature_path, p_action_date, p_user_name);
  if v_used is null or v_used <= 0 then
    raise exception 'Harcanan miktar sıfırdan büyük olmalı' using errcode = '22023', hint = 'INVALID_AMOUNT';
  end if;

  select * into v_aroma from public.aromas where id = p_aroma_id and not is_archived for update;
  if not found then
    raise exception 'Malzeme bulunamadı' using errcode = 'P0002', hint = 'NOT_FOUND';
  end if;
  if v_used > v_aroma.remaining_amount then
    raise exception 'Yetersiz stok: kalan % %', v_aroma.remaining_amount, v_aroma.unit
      using errcode = 'P0001', hint = 'INSUFFICIENT_STOCK', detail = v_aroma.remaining_amount::text;
  end if;

  update public.aromas set remaining_amount = remaining_amount - v_used
   where id = p_aroma_id
  returning * into v_aroma;

  insert into public.aroma_logs (aroma_id, action_type, amount, remaining_after, action_date, user_name, signature_path, created_by)
  values (p_aroma_id, 'USED', v_used, v_aroma.remaining_amount, p_action_date, btrim(p_user_name), p_signature_path, auth.uid())
  returning * into v_log;
  return v_log;
end $$;

-- Yeni varil/çuval geldiğinde: kalan miktara eklenir ve bu nokta yeni %100 kabul edilir.
create or replace function public.restock_aroma(
  p_aroma_id       uuid,
  p_added_amount   numeric,
  p_action_date    timestamptz,
  p_user_name      text,
  p_signature_path text)
returns public.aroma_logs
language plpgsql security definer set search_path = '' as $$
declare
  v_aroma public.aromas;
  v_log   public.aroma_logs;
  v_add   numeric := round(p_added_amount, 3);
begin
  perform public._assert_writer(p_signature_path, p_action_date, p_user_name);
  if v_add is null or v_add <= 0 then
    raise exception 'Eklenen miktar sıfırdan büyük olmalı' using errcode = '22023', hint = 'INVALID_AMOUNT';
  end if;

  select * into v_aroma from public.aromas where id = p_aroma_id and not is_archived for update;
  if not found then
    raise exception 'Malzeme bulunamadı' using errcode = 'P0002', hint = 'NOT_FOUND';
  end if;

  update public.aromas
     set remaining_amount = remaining_amount + v_add,
         initial_amount   = remaining_amount + v_add
   where id = p_aroma_id
  returning * into v_aroma;

  insert into public.aroma_logs (aroma_id, action_type, amount, remaining_after, action_date, user_name, signature_path, created_by)
  values (p_aroma_id, 'RESTOCKED', v_add, v_aroma.remaining_amount, p_action_date, btrim(p_user_name), p_signature_path, auth.uid())
  returning * into v_log;
  return v_log;
end $$;

-- Yöneticiler malzemeyi arşivleyebilir (geçmiş korunur).
create or replace function public.set_aroma_archived(p_aroma_id uuid, p_archived boolean)
returns public.aromas language plpgsql security definer set search_path = '' as $$
declare v_row public.aromas;
begin
  if not public.is_admin() then
    raise exception 'Bu işlem yalnızca yöneticilere açık' using errcode = '42501';
  end if;
  update public.aromas set is_archived = p_archived where id = p_aroma_id returning * into v_row;
  if not found then
    raise exception 'Malzeme bulunamadı' using errcode = 'P0002', hint = 'NOT_FOUND';
  end if;
  return v_row;
end $$;

-- Kullanıcı geçici şifresini değiştirdikten sonra bayrağı indirir.
create or replace function public.mark_password_changed()
returns void language sql security definer set search_path = '' as $$
  update public.users set must_change_password = false where id = auth.uid();
$$;

-- ---------------------------------------------------------------------
-- Yetkiler ve RLS
-- ---------------------------------------------------------------------
alter table public.users                enable row level security;
alter table public.tobacco_transactions enable row level security;
alter table public.aromas               enable row level security;
alter table public.aroma_logs           enable row level security;

-- Aktif kullanıcılar okur; yazma yalnızca fonksiyonlarla (users için Edge Function).
create policy users_select on public.users
  for select to authenticated using (public.is_active_user());
create policy tobacco_select on public.tobacco_transactions
  for select to authenticated using (public.is_active_user());
create policy aromas_select on public.aromas
  for select to authenticated using (public.is_active_user());
create policy aroma_logs_select on public.aroma_logs
  for select to authenticated using (public.is_active_user());

revoke all on public.users, public.tobacco_transactions, public.aromas, public.aroma_logs from anon;
revoke insert, update, delete, truncate on public.users, public.tobacco_transactions, public.aromas, public.aroma_logs from authenticated;
grant select on public.users, public.tobacco_transactions, public.aromas, public.aroma_logs to authenticated;
grant select on public.tobacco_stock, public.activity_feed to authenticated;
revoke all on public.tobacco_stock, public.activity_feed from anon;

-- Supabase varsayılan olarak yeni fonksiyonları herkese açar; önce hepsini kapat, sonra seçerek aç.
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function
  public.is_active_user(), public.is_admin(),
  public.record_tobacco_transaction(public.movement_type, public.tobacco_type, numeric, timestamptz, text, text, text),
  public.create_aroma(text, numeric, public.amount_unit, timestamptz, text, text),
  public.record_aroma_usage(uuid, numeric, timestamptz, text, text),
  public.restock_aroma(uuid, numeric, timestamptz, text, text),
  public.set_aroma_archived(uuid, boolean),
  public.mark_password_changed()
to authenticated;

-- ---------------------------------------------------------------------
-- Storage: imzalar
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('signatures', 'signatures', false, 512000, array['image/png'])
on conflict (id) do nothing;

-- Herkes yalnızca kendi klasörüne (<auth.uid()>/...) yükleyebilir; üzerine yazma/silme yok.
create policy signatures_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'signatures'
              and (storage.foldername(name))[1] = auth.uid()::text
              and public.is_active_user());
create policy signatures_select on storage.objects
  for select to authenticated
  using (bucket_id = 'signatures' and public.is_active_user());
