import { formatNumber } from './format';

type AnyError = {
  message?: string;
  code?: string;
  hint?: string | null;
  details?: string | null;
  status?: number;
  name?: string;
  context?: unknown;
};

const AUTH_MESSAGES: [RegExp, string][] = [
  [/invalid login credentials/i, 'E-posta veya şifre hatalı.'],
  [/user is banned|banned/i, 'Hesabınız pasif durumda. Yöneticinizle iletişime geçin.'],
  [/email not confirmed/i, 'E-posta adresiniz henüz doğrulanmamış.'],
  [/token has expired|otp.*(expired|invalid)|invalid.*otp|token.*invalid/i, 'Kod hatalı veya süresi dolmuş.'],
  [/rate limit|too many|security purposes/i, 'Çok fazla deneme yapıldı. Lütfen biraz bekleyip tekrar deneyin.'],
  [/should be different/i, 'Yeni şifre eskisinden farklı olmalı.'],
  [/password.*(weak|at least|characters)|weak.*password/i, 'Şifre en az 8 karakter olmalı ve harf ile rakam içermeli.'],
  [/network request failed|failed to fetch|fetch failed/i, 'Sunucuya ulaşılamadı. İnternet bağlantınızı kontrol edin.'],
  [/jwt expired|refresh token/i, 'Oturumunuzun süresi doldu. Lütfen tekrar giriş yapın.'],
];

/** Supabase / PostgREST / Auth hatalarını kullanıcıya gösterilecek Türkçe metne çevirir. */
export function toUserMessage(err: unknown, fallback = 'Bir hata oluştu. Lütfen tekrar deneyin.'): string {
  if (!err) return fallback;
  const e = err as AnyError & { userFacing?: boolean };
  if (e.userFacing && e.message) return e.message;

  switch (e.hint) {
    case 'INSUFFICIENT_STOCK':
      return e.details ? `Yetersiz stok. Mevcut: ${formatNumber(Number(e.details), 3)}` : 'Yetersiz stok.';
    case 'SIGNATURE_REQUIRED':
      return 'İmza kaydedilemedi. Lütfen tekrar imzalayın.';
    case 'FUTURE_DATE':
      return 'İşlem tarihi ileri bir zaman olamaz.';
    case 'OLD_DATE':
      return 'İşlem tarihi bir yıldan eski olamaz.';
    case 'INVALID_AMOUNT':
      return 'Miktar sıfırdan büyük olmalı.';
    case 'DUPLICATE_NAME':
      return 'Bu adla tanımlı bir malzeme zaten var.';
    case 'NOT_FOUND':
      return 'Kayıt bulunamadı. Liste yenileniyor.';
    case 'NAME_REQUIRED':
      return 'Ad soyad gerekli.';
  }
  if (e.code === '42501') return 'Bu işlem için yetkiniz yok.';

  const msg = e.message ?? String(err);
  for (const [re, text] of AUTH_MESSAGES) if (re.test(msg)) return text;
  return fallback;
}
