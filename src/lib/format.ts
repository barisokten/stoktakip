const nf = (max: number) =>
  new Intl.NumberFormat('tr-TR', { minimumFractionDigits: 0, maximumFractionDigits: max });
const NF2 = nf(2);
const NF3 = nf(3);

/** 1250.5 → "1.250,5" */
export function formatNumber(value: number | string | null | undefined, maxDecimals = 2): string {
  const n = typeof value === 'string' ? Number(value) : (value ?? 0);
  if (!Number.isFinite(n)) return '—';
  return (maxDecimals === 3 ? NF3 : maxDecimals === 2 ? NF2 : nf(maxDecimals)).format(n);
}

export type Unit = 'KG' | 'L';
export const unitLabel = (u: Unit | string) => (u === 'L' ? 'L' : 'kg');

export function formatAmount(value: number | string, unit: Unit | string = 'KG', maxDecimals = 2) {
  return `${formatNumber(value, maxDecimals)} ${unitLabel(unit)}`;
}

/**
 * Miktar alanı için yazarken temizleme: yalnızca rakam ve tek ondalık ayırıcı,
 * en çok `decimals` basamak. Hem "125,50" hem "125.50" kabul edilir.
 */
export function sanitizeAmountInput(text: string, decimals = 2): string {
  let s = text.replace(/[^\d.,]/g, '');
  const firstSep = s.search(/[.,]/);
  if (firstSep >= 0) {
    const intPart = s.slice(0, firstSep);
    const frac = s.slice(firstSep + 1).replace(/[.,]/g, '').slice(0, decimals);
    s = `${intPart || '0'},${frac}`;
  }
  // baştaki gereksiz sıfırlar: "007" → "7", "0,5" kalır
  s = s.replace(/^0+(?=\d)/, '');
  return s.slice(0, 12);
}

/** "125,50" | "125.5" → 125.5 ; geçersizse NaN */
export function parseAmount(text: string): number {
  const t = text.trim();
  if (!/^\d+([.,]\d+)?$/.test(t) && !/^\d+[.,]$/.test(t)) return NaN;
  return Number(t.replace(',', '.').replace(/\.$/, ''));
}

export const roundTo = (n: number, decimals: number) => {
  const f = 10 ** decimals;
  return Math.round((n + Number.EPSILON) * f) / f;
};

const DT = new Intl.DateTimeFormat('tr-TR', {
  day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
});
const DT_SHORT = new Intl.DateTimeFormat('tr-TR', {
  day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
});
const D_LONG = new Intl.DateTimeFormat('tr-TR', { weekday: 'long', day: 'numeric', month: 'long' });

export const formatDateTime = (d: Date | string) => DT.format(new Date(d));
export const formatDateTimeShort = (d: Date | string) => DT_SHORT.format(new Date(d));
export const formatLongDate = (d: Date | string) => D_LONG.format(new Date(d));

/** "Ayşe Yılmaz" → "AY" */
export function initials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .map((w) => w[0] ?? '')
    .slice(0, 2)
    .join('')
    .toLocaleUpperCase('tr-TR');
}

const TR_MAP: Record<string, string> = { ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u', â: 'a', î: 'i', û: 'u' };

/** "Can Öztürk" → "can.ozturk@firmaadi.com" */
export function suggestEmail(fullName: string, domain: string): string {
  const local = fullName
    .toLocaleLowerCase('tr-TR')
    .trim()
    .split(/\s+/)
    .map((w) => w.replace(/[çğıöşüâîû]/g, (ch) => TR_MAP[ch] ?? ch).replace(/[^a-z0-9]/g, ''))
    .filter(Boolean)
    .join('.');
  return local ? `${local}@${domain}` : '';
}

export function firstName(fullName: string | null | undefined) {
  return (fullName ?? '').trim().split(/\s+/)[0] ?? '';
}

/** Okunabilir geçici şifre: harf + rakam, karışabilen karakterler yok. */
export function generateTempPassword(random: () => number = Math.random): string {
  const letters = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ';
  const digits = '23456789';
  const pick = (set: string) => set[Math.floor(random() * set.length)] ?? 'a';
  const chars = [pick(letters), pick(letters), pick(letters), pick(letters), pick(letters), pick(digits), pick(digits), pick(digits)];
  return `${chars.slice(0, 4).join('')}-${chars.slice(4).join('')}`;
}
