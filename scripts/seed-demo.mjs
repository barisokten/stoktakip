#!/usr/bin/env node
// Örnek veri yükleyici: demo kullanıcıları, imzalı tütün hareketleri ve aroma stokları.
// Gerçek akışı kullanır: her kayıt, ilgili kullanıcı olarak giriş yapılıp RPC ile yazılır.
//
//   SUPABASE_URL=... SUPABASE_ANON_KEY=... SUPABASE_SERVICE_ROLE_KEY=... npm run seed:demo
//
// Canlı (müşteri) veritabanında ÇALIŞTIRMAYIN: hareket kayıtları silinemez.
import { createClient } from '@supabase/supabase-js';
import { deflateSync, crc32 } from 'node:zlib';

const { SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY } = process.env;
const DOMAIN = process.env.EXPO_PUBLIC_EMAIL_DOMAIN ?? 'firmaadi.com';
const PASSWORD = process.env.DEMO_PASSWORD ?? 'StokTakip2026';
if (!SUPABASE_URL || !SUPABASE_ANON_KEY || !SUPABASE_SERVICE_ROLE_KEY) {
  console.error('SUPABASE_URL, SUPABASE_ANON_KEY ve SUPABASE_SERVICE_ROLE_KEY gerekli.');
  process.exit(1);
}
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, opts);

// --- küçük PNG imza üretici -------------------------------------------------
function rng(seed) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
function signaturePng(seed, W = 600, H = 240) {
  const px = new Uint8Array(W * H * 4);
  const dot = (cx, cy, r) => {
    for (let y = Math.floor(cy - r - 1); y <= cy + r + 1; y++)
      for (let x = Math.floor(cx - r - 1); x <= cx + r + 1; x++) {
        if (x < 0 || y < 0 || x >= W || y >= H) continue;
        const d = Math.hypot(x - cx, y - cy), a = Math.max(0, Math.min(1, r + 0.5 - d));
        const i = (y * W + x) * 4, na = Math.max(px[i + 3], Math.round(a * 255));
        px[i] = 20; px[i + 1] = 32; px[i + 2] = 26; px[i + 3] = na;
      }
  };
  const r = rng(seed * 7919 + 17);
  let x0 = 50 + r() * 40, y0 = 140;
  for (let k = 0; k < 9; k++) {
    const x3 = x0 + 35 + r() * 40, y3 = 70 + r() * 100;
    const x1 = x0 + 15, y1 = y0 - 80 * r(), x2 = x3 - 20, y2 = y3 + 80 * r();
    for (let t = 0; t <= 1; t += 0.004) {
      const u = 1 - t;
      dot(u ** 3 * x0 + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t ** 3 * x3,
          u ** 3 * y0 + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t ** 3 * y3, 2.4);
    }
    x0 = x3; y0 = y3;
  }
  for (let t = 0; t <= 1; t += 0.003) dot(60 + t * (x0 - 60), 180 - 10 * Math.sin(t * 3), 1.6);
  const raw = Buffer.alloc((W * 4 + 1) * H);
  for (let y = 0; y < H; y++) Buffer.from(px.buffer, y * W * 4, W * 4).copy(raw, y * (W * 4 + 1) + 1);
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type), data]);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td) >>> 0);
    return Buffer.concat([len, td, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

// --- kullanıcılar ------------------------------------------------------------
const PEOPLE = [
  ['Mehmet Kaya', 'mehmet.kaya', 'YONETICI'], ['Elif Şahin', 'elif.sahin', 'YONETICI'],
  ['Ayşe Yılmaz', 'ayse.yilmaz', 'PERSONEL'], ['Hasan Demir', 'hasan.demir', 'PERSONEL'],
  ['Murat Arslan', 'murat.arslan', 'PERSONEL'], ['Zeynep Çelik', 'zeynep.celik', 'PERSONEL'],
];

async function ensureUser([full_name, local, role]) {
  const email = `${local}@${DOMAIN}`;
  const { error } = await admin.auth.admin.createUser({
    email, password: PASSWORD, email_confirm: true,
    user_metadata: { full_name }, app_metadata: { role },
  });
  if (error && !/already|exists|registered/i.test(error.message)) throw error;
  const c = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, opts);
  const { data, error: e2 } = await c.auth.signInWithPassword({ email, password: PASSWORD });
  if (e2) throw new Error(`${email}: ${e2.message}`);
  return { full_name, email, client: c, id: data.user.id };
}

let sigSeed = 1;
async function sign(u) {
  const path = `${u.id}/${crypto.randomUUID()}.png`;
  const { error } = await u.client.storage.from('signatures')
    .upload(path, signaturePng(sigSeed++), { contentType: 'image/png' });
  if (error) throw error;
  return path;
}
const ago = (h) => new Date(Date.now() - h * 3600e3).toISOString();
async function rpc(u, fn, args) {
  const { data, error } = await u.client.rpc(fn, args);
  if (error) throw new Error(`${fn}: ${error.message}`);
  return data;
}

const users = [];
for (const p of PEOPLE) users.push(await ensureUser(p));
const by = (n) => users.find((u) => u.full_name.startsWith(n));
console.log(`✓ ${users.length} kullanıcı hazır (şifre: ${PASSWORD})`);

const TOBACCO = [
  ['IN', 'LEAF', 1850, 'Ayşe', 220], ['IN', 'CHOPPED', 960.5, 'Hasan', 200], ['OUT', 'LEAF', 420, 'Murat', 170],
  ['IN', 'LEAF', 1240.75, 'Ayşe', 120], ['OUT', 'CHOPPED', 310.25, 'Hasan', 96], ['IN', 'CHOPPED', 725, 'Zeynep', 72],
  ['OUT', 'LEAF', 655.5, 'Murat', 48], ['OUT', 'CHOPPED', 180, 'Ayşe', 26], ['IN', 'CHOPPED', 125.5, 'Hasan', 7],
  ['OUT', 'LEAF', 212, 'Zeynep', 3],
];
for (const [m, t, kg, who, h] of TOBACCO) {
  const u = by(who);
  await rpc(u, 'record_tobacco_transaction', {
    p_movement_type: m, p_tobacco_type: t, p_amount_kg: kg, p_transaction_date: ago(h),
    p_receiver_name: u.full_name, p_signature_path: await sign(u),
  });
}
console.log(`✓ ${TOBACCO.length} tütün hareketi`);

const AROMAS = [
  ['Propilen Glikol (PG)', 200, 'L', [30, 22.5, 15]], ['Gliserin', 150, 'KG', [24, 30]],
  ['Vanilya Aroması', 40, 'L', [12, 10.8, 10]], ['Kakao Ekstraktı', 25, 'KG', [6.6]],
  ['Mentol Kristali', 12, 'KG', [4, 3.4, 2.5]],
];
const staff = ['Ayşe', 'Hasan', 'Murat', 'Zeynep'];
for (const [i, [name, amt, unit, uses]] of AROMAS.entries()) {
  const boss = by('Mehmet');
  const aroma = await rpc(boss, 'create_aroma', {
    p_name: name, p_initial_amount: amt, p_unit: unit, p_action_date: ago(240 - i * 4),
    p_user_name: boss.full_name, p_signature_path: await sign(boss),
  });
  for (const [j, used] of uses.entries()) {
    const u = by(staff[(i + j) % staff.length]);
    await rpc(u, 'record_aroma_usage', {
      p_aroma_id: aroma.id, p_used_amount: used, p_action_date: ago(200 - i * 10 - j * 40),
      p_user_name: u.full_name, p_signature_path: await sign(u),
    });
  }
}
console.log(`✓ ${AROMAS.length} aroma/ilaç ve harcama kayıtları`);
console.log('Bitti.');
