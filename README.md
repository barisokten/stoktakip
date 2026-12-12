# StokTakip

Tütün üretim ve işleme tesisleri için mobil stok ve hammadde takip uygulaması.
Doğranmış/yaprak tütün giriş-çıkışları ile aroma/ilaç tüketimi, **dijital imzalı ve değiştirilemez** denetim kaydıyla tutulur.

- **Mobil:** Expo SDK 58 (React Native 0.88, Expo Router, TypeScript). iOS ve Android; aynı kod web'de de çalışır.
- **Sunucu:** Supabase (PostgreSQL, Auth, Storage, Edge Functions).

## Özellikler

| Modül | Neler var |
|---|---|
| Giriş | Kurumsal e-posta (yalnızca `@firmaadi.com`), şifre göster/gizle, pasif hesap uyarısı |
| Şifremi unuttum | E-postaya 6 haneli kod → kodu doğrula → yeni şifre (3 adım, 60 sn tekrar gönderme sınırı) |
| İlk giriş | Yöneticinin verdiği geçici şifreyle girene zorunlu şifre değişimi |
| Tütün | Stok (gelen) / Giden ürün × Doğranmış / Yaprak; miktar (`125,50` veya `125.50`), otomatik ama düzenlenebilir tarih-saat, kişi seçici, imza alanı, son hareketler |
| Aroma | Malzeme tanımlama (L/kg), kalan miktar çubuğu (%40 altı turuncu, %20 altı kırmızı), harcama ve stok ekleme, canlı "kalan = mevcut − harcanan" hesabı, imzalı hareket geçmişi |
| Çevrimdışı | İnternet yokken kayıtlar telefonda saklanır, bağlantı gelince sırayla ve tekrarsız gönderilir; bekleyen kayıtlar listelerde ve stok rakamlarında görünür |
| Yönetim | Stok özeti, giriş/çıkış grafikleri, personel listesi (arama, rol/pasif filtresi), personel ekleme/düzenleme/pasifleştirme, geçici şifre, imzalı birleşik işlem geçmişi |

### Çevrimdışı çalışma

Depoda çekmeyen köşeler için uygulama her kaydı önce telefondaki kalıcı bir kuyruğa yazar, sonra sunucuya gönderir.

- **Bağlantı varsa** kayıt birkaç saniye içinde gönderilir ve "kaydedildi" bildirimi çıkar. Sunucu reddederse (ör. yetersiz stok) form hatayı gösterir.
- **Bağlantı yoksa** kayıt telefonda kalır; "bağlantı gelince gönderilecek" bildirimi çıkar. Üstte turuncu bir bant görünür. Kayıt listede **Bekliyor** etiketiyle durur; stok ve kalan miktarlar onu da hesaba katar.
- **Bağlantı gelince** (ağ değişince, uygulama öne gelince veya 15 sn'de bir) kayıtlar girildikleri sırayla gönderilir.
- **Tekrar oluşmaz.** Her kaydın telefonda üretilmiş bir kimliği (`client_id`) vardır. Yanıt yolda kaybolsa bile aynı kayıt sunucuda ikinci kez açılmaz.
- **Çevrimdışı tanımlanan malzeme** sunucuya ulaşmadan da harcama kaydına açıktır, çünkü malzemenin kimliği telefonda belirlenir.
- **Sunucu sonradan reddederse** kayıt "Gönderilemedi" olarak işaretlenir (ör. o arada başka biri stoğu bitirmiştir). Profil → **Bekleyen kayıtlar** ekranından nedeni görülür; kayıt tekrar denenir ya da silinir.
- **İşlem tarihi** kaydın telefonda girildiği andır, gönderildiği an değil. Kuyruk birkaç gün bekleyebilir; bir yıldan eski kayıt kabul edilmez.
- **Son görülen veriler** (stoklar, listeler, profil) 7 gün telefonda saklanır. Uygulama internetsiz açılsa da kullanılabilir.
- **Çıkış yaparken** gönderilmemiş kayıt varsa uyarı çıkar. Kayıtlar telefonda kalır; aynı kullanıcı tekrar girince gönderilir.

Yönetici işlemleri (personel yönetimi, arşivleme) internet gerektirir.

### Güvenlik ve veri bütünlüğü

- Hareket tabloları **yalnızca ekleme** kabul eder; tetikleyici güncellemeyi ve silmeyi `service_role` için bile reddeder.
- İstemci tablolara doğrudan yazamaz. Yazma işlemleri `SECURITY DEFINER` fonksiyonlarından geçer. Bu fonksiyonlar şunları denetler:
  - aynı türe eş zamanlı yazmayı kilitle sıraya koyar, böylece stok yarışı olmaz,
  - stoktan fazla çıkışı engeller,
  - ileri tarihi reddeder,
  - imza dosyasının gerçekten yüklendiğini doğrular.
- Rol yalnızca `app_metadata`'dan okunur. Kullanıcı kendine yönetici yetkisi veremez.
- İmzalar özel bir Storage kovasında PNG olarak saklanır. Herkes yalnızca kendi klasörüne yükleyebilir; okuma 1 saatlik imzalı URL ile yapılır.
- Pasif kullanıcı Auth'ta engellenir (ban) ve RLS ona hiçbir satırı göstermez.
- Son aktif yönetici kendini düşüremez ve pasifleştiremez.

## Proje yapısı

```
src/
  app/                 Expo Router ekranları
    (tabs)/            Ana Sayfa, Tütün, Aroma, Yönetim (yalnızca yönetici), Profil
    aroma/             yeni malzeme, malzeme ayrıntısı + harcama
    activity/[id]      imzalı işlem ayrıntısı
    users/edit         personel ekle/düzenle (yalnızca yönetici)
    login, forgot-password, change-password, password
  components/          tasarım sistemi (ui.tsx), imza alanı, tarih-saat, kişi seçici, toast
  features/            veri katmanı (TanStack Query), oturum, ortak form mantığı
    offline/           kayıt kuyruğu, senkronizasyon, bekleyen kayıtların ekrana yansıması
  lib/                 Supabase istemcisi, tipler, biçimlendirme, hata çevirisi
  theme/               renk, yazı tipi ve ölçüler (açık + koyu tema)
supabase/
  migrations/          şema, fonksiyonlar, RLS, Storage
  functions/admin-users  personel yönetimi (service_role gerektiren işlemler)
  templates/recovery.html  şifre sıfırlama e-postası (6 haneli kod)
  tests/               PostgreSQL üzerinde davranış testleri
scripts/
  test-db.sh           migration + veritabanı testleri
  seed-demo.mjs        demo kullanıcıları ve örnek hareketler
```

## Kurulum

### 1. Supabase projesi

1. [supabase.com](https://supabase.com) üzerinde bir proje oluşturun.
2. Şemayı yükleyin:
   ```bash
   npx supabase login
   npx supabase link --project-ref <proje-ref>
   npx supabase db push --remote
   ```
3. **Authentication → Sign In / Providers:**
   - "Allow new users to sign up" ayarını **kapatın**. Hesapları yalnızca yöneticiler açar.
   - E-posta OTP uzunluğunu **6** yapın.
4. **Authentication → Emails → Reset Password** şablonunun içeriğini `supabase/templates/recovery.html` ile değiştirin. Şablon bağlantı değil, `{{ .Token }}` kodu gönderir.
5. Üretimde **Authentication → Emails → SMTP** bölümünden kendi e-posta sunucunuzu tanımlayın. Supabase'in yerleşik e-postası saatte birkaç gönderimle sınırlıdır.
6. Edge Function'ı yükleyin:
   ```bash
   npx supabase secrets set ALLOWED_EMAIL_DOMAIN=firmaadi.com
   npx supabase functions deploy admin-users
   ```

### 2. İlk yönetici

1. Dashboard'da **Authentication → Users → Add user** ile kendi kurumsal e-postanızı oluşturun ("Auto confirm" açık olsun).
2. **SQL Editor**'de şunu çalıştırın:

```sql
update auth.users set raw_app_meta_data = raw_app_meta_data || '{"role":"YONETICI"}'
 where email = 'ad.soyad@firmaadi.com';
update public.users set role = 'YONETICI', full_name = 'Ad Soyad'
 where email = 'ad.soyad@firmaadi.com';
```

Diğer personeli uygulamadaki **Yönetim → Personel → +** ekranından ekleyebilirsiniz.

### 3. Mobil uygulama

```bash
cp .env.example .env    # EXPO_PUBLIC_SUPABASE_URL ve EXPO_PUBLIC_SUPABASE_ANON_KEY değerlerini girin
npm install
npx expo start
```

- Uygulama Skia (imza alanı) kullanır. En sağlıklı test için geliştirme derlemesi alın: `npx eas-cli@latest build --profile development`.
- Firma alan adı farklıysa `EXPO_PUBLIC_EMAIL_DOMAIN` ve Edge Function'daki `ALLOWED_EMAIL_DOMAIN` değerlerini birlikte değiştirin.

### 4. Demo verisi (isteğe bağlı, yalnızca test projesinde)

```bash
cp .env.seed.example .env.seed   # service_role anahtarını yalnızca buraya yazın
npm run seed:demo
```

Bu komut 6 demo kullanıcı oluşturur (2 yönetici, 4 personel; şifre `StokTakip2026`), ayrıca imzalı tütün hareketleri ve aroma stokları ekler. Hareket kayıtları silinemediği için **canlı veritabanında çalıştırmayın**.

## Kalite kontrolleri

```bash
npm run typecheck   # TypeScript (strict)
npm run lint        # ESLint (expo)
npm test            # birim + ekran testleri (Jest, Testing Library)
npm run test:db     # migration + RLS/RPC davranış testleri (PostgreSQL 15+ gerekir)
```

GitHub Actions her push'ta bu dört kontrolü çalıştırır (`.github/workflows/ci.yml`).

## Yayınlama

```bash
npx eas-cli@latest build --platform all --profile production
npx eas-cli@latest submit --platform all
```

Uygulama kimlikleri `app.json` içindedir: `com.firmaadi.stoktakip`. Firmanıza göre değiştirin.

## Veri modeli

| Tablo | Alanlar |
|---|---|
| `users` | id (= auth.users.id), full_name, email, role (PERSONEL/YONETICI), is_active, must_change_password |
| `tobacco_transactions` | movement_type (IN/OUT), tobacco_type (CHOPPED/LEAF), amount_kg, transaction_date, receiver_name, signature_path, created_by, client_id |
| `aromas` | name, initial_amount, remaining_amount, unit (L/KG), is_archived |
| `aroma_logs` | aroma_id, action_type (CREATED/USED/RESTOCKED), amount, remaining_after, action_date, user_name, signature_path, created_by, client_id |
| `tobacco_stock` (görünüm) | türe göre toplam giriş, çıkış, net stok |
| `activity_feed` (görünüm) | tütün + aroma hareketlerinin birleşik, imzalı akışı |

İlk tasarımdaki iki alan değişti:
- `password_hash` artık tabloda yok. Şifreler Supabase Auth'ta bcrypt ile saklanır.
- `signature_data` yerine `signature_path` kullanılır. İmza, veritabanında base64 olarak değil, Storage'da PNG olarak durur.
