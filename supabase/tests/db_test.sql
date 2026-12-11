-- StokTakip veritabanı davranış testleri.
-- Çalıştırma: scripts/test-db.sh  (stub + migration + bu dosya)
\set ON_ERROR_STOP on
set client_min_messages = warning;

-- Test yardımcıları -----------------------------------------------------
create schema test;
grant usage on schema test to authenticated, anon;

create function test.as_user(p_id uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', coalesce(p_id::text, ''), false);
end $$;

-- Verilen SQL'in hata vermesini ve beklenen hint/SQLSTATE'i döndürmesini doğrular.
create function test.expect_error(p_sql text, p_expect text) returns void language plpgsql as $$
declare v_state text; v_hint text;
begin
  begin
    execute p_sql;
  exception when others then
    get stacked diagnostics v_state = returned_sqlstate, v_hint = pg_exception_hint;
    if p_expect is not null and p_expect not in (v_state, coalesce(v_hint, '')) then
      raise exception 'Beklenen hata %, gelen % / %  ← %', p_expect, v_state, v_hint, p_sql;
    end if;
    return;
  end;
  raise exception 'Hata bekleniyordu ama yok: %', p_sql;
end $$;
grant execute on all functions in schema test to authenticated, anon;

-- Kullanıcılar ----------------------------------------------------------
insert into auth.users (id, email, raw_user_meta_data, raw_app_meta_data) values
  ('00000000-0000-0000-0000-00000000000a', 'Mehmet.Kaya@firmaadi.com', '{"full_name":"Mehmet Kaya"}', '{"role":"YONETICI"}'),
  ('00000000-0000-0000-0000-00000000000b', 'ayse.yilmaz@firmaadi.com', '{"full_name":"Ayşe Yılmaz","role":"YONETICI"}', '{}'),
  ('00000000-0000-0000-0000-00000000000c', 'pasif.kisi@firmaadi.com',  '{"full_name":"Pasif Kişi"}', '{}');

do $$ begin
  assert (select role from public.users where email = 'mehmet.kaya@firmaadi.com') = 'YONETICI', 'app_metadata rolü yöneticiyi atamalı';
  assert (select role from public.users where id = '00000000-0000-0000-0000-00000000000b') = 'PERSONEL', 'user_metadata ile rol yükseltilememeli';
  assert (select email from public.users where id = '00000000-0000-0000-0000-00000000000a') = 'mehmet.kaya@firmaadi.com', 'e-posta küçük harfe çevrilmeli';
end $$;
update public.users set is_active = false where id = '00000000-0000-0000-0000-00000000000c';

-- Personel olarak ---------------------------------------------------------
set role authenticated;
select test.as_user('00000000-0000-0000-0000-00000000000b');

insert into storage.objects (bucket_id, name) values ('signatures', '00000000-0000-0000-0000-00000000000b/s1.png');
select test.expect_error($$insert into storage.objects (bucket_id, name) values ('signatures', '00000000-0000-0000-0000-00000000000a/x.png')$$, '42501');

-- Doğrudan tablo yazımı kapalı
select test.expect_error($$insert into public.tobacco_transactions (movement_type,tobacco_type,amount_kg,transaction_date,receiver_name,signature_path,created_by) values ('IN','LEAF',1,now(),'Ayşe Yılmaz','00000000-0000-0000-0000-00000000000b/s1.png','00000000-0000-0000-0000-00000000000b')$$, '42501');
select test.expect_error($$update public.users set role = 'YONETICI' where id = auth.uid()$$, '42501');
select test.expect_error($$select public._assert_writer('a', now(), 'abc')$$, '42501');

-- Tütün akışı
select public.record_tobacco_transaction('IN', 'LEAF', 100.555, now() - interval '1 hour', 'Ayşe Yılmaz', '00000000-0000-0000-0000-00000000000b/s1.png');
select public.record_tobacco_transaction('OUT', 'LEAF', 30, now(), 'Ayşe Yılmaz', '00000000-0000-0000-0000-00000000000b/s1.png');
select test.expect_error($$select public.record_tobacco_transaction('OUT','LEAF',80,now(),'Ayşe Yılmaz','00000000-0000-0000-0000-00000000000b/s1.png')$$, 'INSUFFICIENT_STOCK');
select test.expect_error($$select public.record_tobacco_transaction('OUT','CHOPPED',1,now(),'Ayşe Yılmaz','00000000-0000-0000-0000-00000000000b/s1.png')$$, 'INSUFFICIENT_STOCK');
select test.expect_error($$select public.record_tobacco_transaction('IN','LEAF',0,now(),'Ayşe Yılmaz','00000000-0000-0000-0000-00000000000b/s1.png')$$, 'INVALID_AMOUNT');
select test.expect_error($$select public.record_tobacco_transaction('IN','LEAF',5,now() + interval '1 day','Ayşe Yılmaz','00000000-0000-0000-0000-00000000000b/s1.png')$$, 'FUTURE_DATE');
select test.expect_error($$select public.record_tobacco_transaction('IN','LEAF',5,now(),'Ayşe Yılmaz','00000000-0000-0000-0000-00000000000a/x.png')$$, 'SIGNATURE_REQUIRED');
select test.expect_error($$select public.record_tobacco_transaction('IN','LEAF',5,now(),'Ayşe Yılmaz','00000000-0000-0000-0000-00000000000b/yok.png')$$, 'SIGNATURE_REQUIRED');
select test.expect_error($$select public.record_tobacco_transaction('IN','LEAF',5,now(),' ','00000000-0000-0000-0000-00000000000b/s1.png')$$, 'NAME_REQUIRED');

do $$ begin
  assert (select net_kg from public.tobacco_stock where tobacco_type = 'LEAF') = 70.56, 'yaprak net stok 70,56 olmalı (2 haneye yuvarlama)';
  assert (select net_kg from public.tobacco_stock where tobacco_type = 'CHOPPED') = 0, 'doğranmış satırı boş da olsa gelmeli';
  assert (select count(*) from public.activity_feed where kind = 'TOBACCO') = 2, 'akışta 2 tütün hareketi olmalı';
end $$;

-- Hareketler değiştirilemez (sahibi bile)
select test.expect_error($$update public.tobacco_transactions set amount_kg = 1$$, '42501');

-- Aroma akışı
select public.create_aroma('Vanilya Aroması', 40, 'L', now(), 'Ayşe Yılmaz', '00000000-0000-0000-0000-00000000000b/s1.png');
select test.expect_error($$select public.create_aroma('  vanilya aroması ', 5, 'L', now(), 'Ayşe Yılmaz', '00000000-0000-0000-0000-00000000000b/s1.png')$$, 'DUPLICATE_NAME');
select public.record_aroma_usage((select id from public.aromas where name = 'Vanilya Aroması'), 12.5, now(), 'Ayşe Yılmaz', '00000000-0000-0000-0000-00000000000b/s1.png');
select test.expect_error($$select public.record_aroma_usage((select id from public.aromas where name = 'Vanilya Aroması'), 27.501, now(), 'Ayşe Yılmaz', '00000000-0000-0000-0000-00000000000b/s1.png')$$, 'INSUFFICIENT_STOCK');
do $$ begin
  assert (select remaining_amount from public.aromas where name = 'Vanilya Aroması') = 27.5, 'kalan 27,5 olmalı';
  assert (select remaining_after from public.aroma_logs where action_type = 'USED') = 27.5, 'log kalan miktarı tutmalı';
end $$;
select public.restock_aroma((select id from public.aromas where name = 'Vanilya Aroması'), 20, now(), 'Ayşe Yılmaz', '00000000-0000-0000-0000-00000000000b/s1.png');
do $$ begin
  assert (select remaining_amount from public.aromas where name = 'Vanilya Aroması') = 47.5, 'ekleme sonrası kalan 47,5';
  assert (select initial_amount from public.aromas where name = 'Vanilya Aroması') = 47.5, 'ekleme sonrası referans %100 = 47,5';
  assert (select count(*) from public.activity_feed where kind = 'AROMA') = 3, 'akışta 3 aroma hareketi olmalı';
end $$;
select test.expect_error($$select public.set_aroma_archived((select id from public.aromas limit 1), true)$$, '42501');
select test.expect_error($$update public.aroma_logs set amount = 1$$, '42501');

-- Çevrimdışı kuyruk: aynı client_id iki kez gelirse tek kayıt -------------------
select public.record_tobacco_transaction('IN', 'CHOPPED', 50, now(), 'Ayşe Yılmaz', '00000000-0000-0000-0000-00000000000b/s1.png', null, '11111111-1111-1111-1111-111111111111');
select public.record_tobacco_transaction('IN', 'CHOPPED', 50, now(), 'Ayşe Yılmaz', '00000000-0000-0000-0000-00000000000b/s1.png', null, '11111111-1111-1111-1111-111111111111');
do $$ begin
  assert (select count(*) from public.tobacco_transactions where client_id = '11111111-1111-1111-1111-111111111111') = 1, 'aynı client_id tek kayıt olmalı';
  assert (select net_kg from public.tobacco_stock where tobacco_type = 'CHOPPED') = 50, 'tekrar gönderim stoğu iki kez artırmamalı';
end $$;

-- Çevrimdışı tanımlanan aroma: id = client_id, ardından harcama
select public.create_aroma('Karamel Aroması', 10, 'L', now() - interval '2 hours', 'Ayşe Yılmaz', '00000000-0000-0000-0000-00000000000b/s1.png', '22222222-2222-2222-2222-222222222222');
select public.create_aroma('Karamel Aroması', 10, 'L', now() - interval '2 hours', 'Ayşe Yılmaz', '00000000-0000-0000-0000-00000000000b/s1.png', '22222222-2222-2222-2222-222222222222');
select public.record_aroma_usage('22222222-2222-2222-2222-222222222222', 4, now() - interval '1 hour', 'Ayşe Yılmaz', '00000000-0000-0000-0000-00000000000b/s1.png', '33333333-3333-3333-3333-333333333333');
select public.record_aroma_usage('22222222-2222-2222-2222-222222222222', 4, now() - interval '1 hour', 'Ayşe Yılmaz', '00000000-0000-0000-0000-00000000000b/s1.png', '33333333-3333-3333-3333-333333333333');
do $$ begin
  assert (select count(*) from public.aromas where name = 'Karamel Aroması') = 1, 'aroma tek kez tanımlanmalı';
  assert (select remaining_amount from public.aromas where id = '22222222-2222-2222-2222-222222222222') = 6, 'harcama tek kez düşmeli';
  assert (select count(*) from public.aroma_logs where aroma_id = '22222222-2222-2222-2222-222222222222') = 2, 'tanım + 1 harcama logu';
end $$;
-- Eski imzalı (client_id'siz) çağrı hâlâ çalışır
select public.restock_aroma('22222222-2222-2222-2222-222222222222', 1, now(), 'Ayşe Yılmaz', '00000000-0000-0000-0000-00000000000b/s1.png');

-- Yönetici olarak ---------------------------------------------------------
select test.as_user('00000000-0000-0000-0000-00000000000a');
select public.set_aroma_archived((select id from public.aromas where name = 'Vanilya Aroması'), true);
select test.expect_error($$select public.record_tobacco_transaction('IN','CHOPPED',1,now(),'Mehmet Kaya','x/y.png',null,'11111111-1111-1111-1111-111111111111')$$, '42501');
select test.expect_error($$select public.record_aroma_usage((select id from public.aromas where name = 'Vanilya Aroması'), 1, now(), 'Mehmet Kaya', '00000000-0000-0000-0000-00000000000b/s1.png')$$, 'SIGNATURE_REQUIRED');

-- Pasif kullanıcı hiçbir şey göremez/yazamaz ---------------------------------
select test.as_user('00000000-0000-0000-0000-00000000000c');
do $$ begin
  assert (select count(*) from public.tobacco_transactions) = 0, 'pasif kullanıcı hareket görmemeli';
  assert (select count(*) from public.users) = 0, 'pasif kullanıcı kullanıcı listesini görmemeli';
end $$;
select test.expect_error($$insert into storage.objects (bucket_id, name) values ('signatures', '00000000-0000-0000-0000-00000000000c/s.png')$$, '42501');

-- Anonim ----------------------------------------------------------------------
reset role;
set role anon;
select test.as_user(null);
select test.expect_error($$select * from public.tobacco_transactions$$, '42501');
select test.expect_error($$select * from public.activity_feed$$, '42501');
select test.expect_error($$select public.record_tobacco_transaction('IN','LEAF',1,now(),'abc','x/y.png')$$, '42501');

-- service_role bile denetim kaydını silemez
reset role;
select test.expect_error($$delete from public.aroma_logs$$, 'IMMUTABLE_LOG');

\echo 'TÜM VERİTABANI TESTLERİ GEÇTİ'
