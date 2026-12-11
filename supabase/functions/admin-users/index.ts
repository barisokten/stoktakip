// StokTakip · admin-users
// Yöneticinin personel eklemesi, güncellemesi, pasifleştirmesi ve geçici şifre ataması.
// Auth kullanıcılarını yönetmek service_role anahtarı gerektirdiği için bu işler istemcide değil burada yapılır.
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';

const ALLOWED_DOMAIN = (Deno.env.get('ALLOWED_EMAIL_DOMAIN') ?? 'firmaadi.com').toLowerCase();
const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

type Role = 'PERSONEL' | 'YONETICI';

class HttpError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message);
  }
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

const emailRe = new RegExp(`^[a-z0-9._-]+@${ALLOWED_DOMAIN.replace(/\./g, '\\.')}$`);

function cleanName(v: unknown): string {
  const n = String(v ?? '').trim().replace(/\s+/g, ' ');
  if (n.length < 3 || n.length > 120 || n.split(' ').length < 2) {
    throw new HttpError(400, 'INVALID_NAME', 'Ad ve soyad birlikte girilmeli.');
  }
  return n;
}
function cleanEmail(v: unknown): string {
  const e = String(v ?? '').trim().toLowerCase();
  if (!emailRe.test(e)) throw new HttpError(400, 'INVALID_EMAIL', `E-posta ad.soyad@${ALLOWED_DOMAIN} biçiminde olmalı.`);
  return e;
}
function cleanRole(v: unknown): Role {
  if (v === 'PERSONEL' || v === 'YONETICI') return v;
  throw new HttpError(400, 'INVALID_ROLE', 'Geçersiz rol.');
}
function cleanPassword(v: unknown): string {
  const p = String(v ?? '');
  if (p.length < 8 || !/[a-zA-Z]/.test(p) || !/\d/.test(p)) {
    throw new HttpError(400, 'WEAK_PASSWORD', 'Geçici şifre en az 8 karakter olmalı, harf ve rakam içermeli.');
  }
  return p;
}

async function activeAdminCount(admin: SupabaseClient, exceptId?: string) {
  let q = admin.from('users').select('id', { count: 'exact', head: true }).eq('role', 'YONETICI').eq('is_active', true);
  if (exceptId) q = q.neq('id', exceptId);
  const { count, error } = await q;
  if (error) throw error;
  return count ?? 0;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: { code: 'METHOD', message: 'Yalnızca POST.' } }, 405);

  const admin = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });

  try {
    // 1) Çağıranı doğrula: aktif yönetici mi?
    const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
    if (!token) throw new HttpError(401, 'UNAUTHENTICATED', 'Oturum bulunamadı.');
    const { data: auth, error: authErr } = await admin.auth.getUser(token);
    if (authErr || !auth.user) throw new HttpError(401, 'UNAUTHENTICATED', 'Oturum süresi dolmuş, tekrar giriş yapın.');
    const { data: caller } = await admin.from('users').select('id, role, is_active').eq('id', auth.user.id).single();
    if (!caller || !caller.is_active || caller.role !== 'YONETICI') {
      throw new HttpError(403, 'FORBIDDEN', 'Bu işlem yalnızca yöneticilere açık.');
    }

    const body = await req.json().catch(() => ({}));

    switch (body.action) {
      case 'create': {
        const full_name = cleanName(body.full_name);
        const email = cleanEmail(body.email);
        const role = cleanRole(body.role ?? 'PERSONEL');
        const password = cleanPassword(body.temp_password);
        const { data, error } = await admin.auth.admin.createUser({
          email,
          password,
          email_confirm: true,
          user_metadata: { full_name },
          app_metadata: { role, must_change_password: true },
        });
        if (error) {
          if (/already|exists|registered/i.test(error.message)) {
            throw new HttpError(409, 'EMAIL_TAKEN', 'Bu e-posta başka bir kullanıcıda kayıtlı.');
          }
          throw error;
        }
        return json({ user: { id: data.user.id, full_name, email, role } });
      }

      case 'update': {
        const id = String(body.id ?? '');
        const { data: target } = await admin.from('users').select('*').eq('id', id).single();
        if (!target) throw new HttpError(404, 'NOT_FOUND', 'Kullanıcı bulunamadı.');

        const patch: Record<string, unknown> = {};
        if (body.full_name !== undefined) patch.full_name = cleanName(body.full_name);
        if (body.email !== undefined) patch.email = cleanEmail(body.email);
        if (body.role !== undefined) patch.role = cleanRole(body.role);
        if (body.is_active !== undefined) patch.is_active = Boolean(body.is_active);

        const demotes = (patch.role && patch.role !== 'YONETICI') || patch.is_active === false;
        if (id === caller.id && demotes) {
          throw new HttpError(400, 'SELF_LOCKOUT', 'Kendi yönetici yetkinizi kaldıramaz veya hesabınızı pasifleştiremezsiniz.');
        }
        if (target.role === 'YONETICI' && demotes && (await activeAdminCount(admin, id)) === 0) {
          throw new HttpError(400, 'LAST_ADMIN', 'Sistemde en az bir aktif yönetici kalmalı.');
        }

        const authPatch: Record<string, unknown> = {};
        if (patch.email && patch.email !== target.email) {
          authPatch.email = patch.email;
          authPatch.email_confirm = true;
        }
        if (patch.full_name) authPatch.user_metadata = { full_name: patch.full_name };
        if (patch.role) authPatch.app_metadata = { role: patch.role };
        if (patch.is_active !== undefined) authPatch.ban_duration = patch.is_active ? 'none' : '876000h';
        if (Object.keys(authPatch).length) {
          const { error } = await admin.auth.admin.updateUserById(id, authPatch);
          if (error) {
            if (/already|exists|registered/i.test(error.message)) {
              throw new HttpError(409, 'EMAIL_TAKEN', 'Bu e-posta başka bir kullanıcıda kayıtlı.');
            }
            throw error;
          }
        }
        const { data: updated, error } = await admin.from('users').update(patch).eq('id', id).select().single();
        if (error) throw error;
        return json({ user: updated });
      }

      case 'reset_password': {
        const id = String(body.id ?? '');
        const password = cleanPassword(body.temp_password);
        const { error } = await admin.auth.admin.updateUserById(id, {
          password,
          app_metadata: { must_change_password: true },
        });
        if (error) throw error;
        await admin.from('users').update({ must_change_password: true }).eq('id', id);
        return json({ ok: true });
      }

      default:
        throw new HttpError(400, 'UNKNOWN_ACTION', 'Bilinmeyen işlem.');
    }
  } catch (e) {
    if (e instanceof HttpError) return json({ error: { code: e.code, message: e.message } }, e.status);
    console.error(e);
    return json({ error: { code: 'INTERNAL', message: 'Beklenmeyen bir hata oluştu.' } }, 500);
  }
});
