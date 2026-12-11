/**
 * Kayıt kuyruğu (outbox).
 *
 * Her yeni kayıt önce telefonda kalıcı kuyruğa yazılır, sonra sunucuya gönderilir.
 * - Bağlantı yoksa kayıt kuyrukta bekler; bağlantı gelince eklenme sırasıyla gönderilir.
 * - Her kaydın istemcide üretilmiş kimliği (client_id) vardır; sunucu aynı kimliği ikinci kez
 *   görürse yeni satır açmaz. Yanıt yolda kaybolsa bile tekrar gönderim güvenlidir.
 * - Geçici hatada (ağ, sunucu 5xx, oturum yenileme) sıra korunur ve beklenir.
 *   Kalıcı hatada (yetersiz stok, yetki, silinmiş malzeme…) kayıt "gönderilemedi" olarak
 *   işaretlenir, kullanıcı inceleyip yeniden dener veya siler; sıradaki kayıtlar devam eder.
 *
 * Bu dosya saf mantıktır: depolama, imza dosyaları ve sunucu çağrıları dışarıdan verilir.
 */
import type { AmountUnit, MovementType, TobaccoType } from '@/lib/database.types';

export type OutboxStatus = 'pending' | 'failed';

type Base = {
  /** İstemci kimliği = sunucudaki client_id (aroma tanımında aromanın id'si). */
  id: string;
  userId: string;
  signatureRef: string;
  /** İşlem tarihi-saati (kullanıcının kaydettiği an veya seçtiği zaman). */
  date: string;
  personName: string;
  createdAt: string;
  status: OutboxStatus;
  attempts: number;
  nextAttemptAt?: number;
  lastError?: string;
};

export type TobaccoDraft = { kind: 'TOBACCO'; movement: MovementType; tobaccoType: TobaccoType; amountKg: number };
export type AromaCreateDraft = { kind: 'AROMA_CREATE'; name: string; amount: number; unit: AmountUnit };
export type AromaMoveDraft = {
  kind: 'AROMA_USE' | 'AROMA_RESTOCK';
  aromaId: string;
  aromaName: string;
  unit: AmountUnit;
  amount: number;
};
export type OutboxDraft = TobaccoDraft | AromaCreateDraft | AromaMoveDraft;
export type OutboxItem = Base & OutboxDraft;

export type KeyValueStorage = {
  getItem: (k: string) => Promise<string | null>;
  setItem: (k: string, v: string) => Promise<void>;
};

export type SignatureFiles = {
  save: (id: string, pngBase64: string) => string;
  load: (ref: string) => Promise<ArrayBuffer>;
  remove: (ref: string) => void;
};

type ApiError = { message?: string; code?: string; hint?: string | null; statusCode?: string | number; status?: number };
export type ServerApi = {
  uploadSignature: (path: string, png: ArrayBuffer) => Promise<{ error: ApiError | null }>;
  rpc: (fn: string, args: Record<string, unknown>) => Promise<{ error: ApiError | null }>;
};

export type SendResult =
  | { id: string; outcome: 'synced' }
  | { id: string; outcome: 'failed'; error: unknown }
  | { id: string; outcome: 'deferred' };

export type OutboxSnapshot = {
  items: OutboxItem[];
  syncing: boolean;
  loaded: boolean;
};

const STORAGE_KEY = 'stoktakip.outbox.v1';

/** Sunucunun kesin "hayır" dediği durumlar: tekrar denemek sonucu değiştirmez. */
const PERMANENT_CODES = new Set(['42501', '23505', '23514', 'P0001', 'P0002', '22023', '22P02', '23503']);

export function isPermanentError(err: ApiError | null | undefined): boolean {
  if (!err) return false;
  // Süresi dolmuş/yenilenen oturum: kısa süre sonra tekrar denenince geçer.
  if (/jwt|token|expired|unauthori[sz]ed/i.test(err.message ?? '')) return false;
  if (err.code && PERMANENT_CODES.has(err.code)) return true;
  const status = Number(err.status ?? err.statusCode);
  // Storage: 400/403/413/415 kalıcı; 401 (oturum yenileniyor), 408, 429 ve 5xx geçici.
  if (status && status >= 400 && status < 500 && ![401, 408, 409, 429].includes(status)) return true;
  return false;
}

const isAlreadyUploaded = (err: ApiError) =>
  String(err.statusCode ?? err.status) === '409' || /already exists|duplicate/i.test(err.message ?? '');

/** 5 sn, 10 sn, 20 sn … en çok 5 dk. */
export const backoffMs = (attempts: number) => Math.min(5 * 60_000, 5_000 * 2 ** Math.max(0, attempts - 1));

function rpcFor(item: OutboxItem, signaturePath: string): [string, Record<string, unknown>] {
  const common = { p_signature_path: signaturePath, p_client_id: item.id };
  switch (item.kind) {
    case 'TOBACCO':
      return [
        'record_tobacco_transaction',
        {
          ...common,
          p_movement_type: item.movement,
          p_tobacco_type: item.tobaccoType,
          p_amount_kg: item.amountKg,
          p_transaction_date: item.date,
          p_receiver_name: item.personName,
        },
      ];
    case 'AROMA_CREATE':
      return [
        'create_aroma',
        { ...common, p_name: item.name, p_initial_amount: item.amount, p_unit: item.unit, p_action_date: item.date, p_user_name: item.personName },
      ];
    case 'AROMA_USE':
      return [
        'record_aroma_usage',
        { ...common, p_aroma_id: item.aromaId, p_used_amount: item.amount, p_action_date: item.date, p_user_name: item.personName },
      ];
    case 'AROMA_RESTOCK':
      return [
        'restock_aroma',
        { ...common, p_aroma_id: item.aromaId, p_added_amount: item.amount, p_action_date: item.date, p_user_name: item.personName },
      ];
  }
}

export function createOutbox(deps: {
  storage: KeyValueStorage;
  files: SignatureFiles;
  api: ServerApi;
  newId: () => string;
  now?: () => number;
  /** Bir kayıt sunucuya ulaşınca (ekranları yenilemek için). */
  onSynced?: (item: OutboxItem) => void;
}) {
  const now = deps.now ?? Date.now;
  let state: OutboxSnapshot = { items: [], syncing: false, loaded: false };
  const listeners = new Set<() => void>();
  let loading: Promise<void> | null = null;
  let running: Promise<SendResult[]> | null = null;

  const emit = (next: Partial<OutboxSnapshot>) => {
    state = { ...state, ...next };
    listeners.forEach((l) => l());
  };
  const persist = () => deps.storage.setItem(STORAGE_KEY, JSON.stringify(state.items)).catch(() => undefined);
  const setItems = (items: OutboxItem[]) => {
    emit({ items });
    return persist();
  };

  function load() {
    loading ??= deps.storage
      .getItem(STORAGE_KEY)
      .then((raw) => {
        const saved = raw ? (JSON.parse(raw) as OutboxItem[]) : [];
        // Yükleme sırasında eklenmiş kayıtları kaybetme.
        const ids = new Set(saved.map((i) => i.id));
        emit({ items: [...saved, ...state.items.filter((i) => !ids.has(i.id))], loaded: true });
      })
      .catch(() => emit({ loaded: true }));
    return loading;
  }

  async function add(draft: OutboxDraft, meta: { userId: string; signatureBase64: string; date: string; personName: string; id?: string }) {
    await load();
    const id = meta.id ?? deps.newId();
    const signatureRef = deps.files.save(id, meta.signatureBase64);
    const item = {
      ...draft,
      id,
      userId: meta.userId,
      signatureRef,
      date: meta.date,
      personName: meta.personName,
      createdAt: new Date(now()).toISOString(),
      status: 'pending',
      attempts: 0,
    } as OutboxItem;
    await setItems([...state.items, item]);
    return item;
  }

  async function remove(id: string) {
    const item = state.items.find((i) => i.id === id);
    if (item) deps.files.remove(item.signatureRef);
    await setItems(state.items.filter((i) => i.id !== id));
  }

  /** Gönderilemedi durumundaki kaydı yeniden sıraya alır. */
  async function retry(id: string) {
    await setItems(
      state.items.map((i) => (i.id === id ? { ...i, status: 'pending', attempts: 0, nextAttemptAt: undefined, lastError: undefined } : i)),
    );
  }

  async function sendOne(item: OutboxItem): Promise<{ ok: true } | { ok: false; error: ApiError | unknown; permanent: boolean }> {
    const path = `${item.userId}/${item.id}.png`;
    try {
      const png = await deps.files.load(item.signatureRef);
      const up = await deps.api.uploadSignature(path, png);
      if (up.error && !isAlreadyUploaded(up.error)) return { ok: false, error: up.error, permanent: isPermanentError(up.error) };
      const [fn, args] = rpcFor(item, path);
      const r = await deps.api.rpc(fn, args);
      if (r.error) return { ok: false, error: r.error, permanent: isPermanentError(r.error) };
      return { ok: true };
    } catch (e) {
      // fetch'in fırlattığı ağ hataları geçicidir; okunamayan imza dosyası kalıcıdır.
      const permanent = e instanceof Error && /file|exist|read/i.test(e.message) && !/network|fetch/i.test(e.message);
      return { ok: false, error: e, permanent };
    }
  }

  /**
   * Sıradaki kayıtları gönderir. Aynı anda tek gönderim çalışır; çağrılar birleştirilir.
   * `force`: geri çekilme süresini beklemeden dene (kullanıcı "şimdi gönder" dediğinde).
   */
  function process(opts: { userId: string | null; formatError: (e: unknown) => string; force?: boolean }) {
    if (running) return running;
    running = (async () => {
      await load();
      const results: SendResult[] = [];
      if (!opts.userId) return results;
      emit({ syncing: true });
      try {
        for (const queued of [...state.items]) {
          const item = state.items.find((i) => i.id === queued.id);
          // Başka kullanıcının kaydı: o kullanıcı giriş yapınca gönderilir (imza klasörü kullanıcıya özel).
          if (!item || item.status !== 'pending' || item.userId !== opts.userId) continue;
          if (!opts.force && item.nextAttemptAt && item.nextAttemptAt > now()) {
            results.push({ id: item.id, outcome: 'deferred' });
            break; // sırayı koru
          }
          const r = await sendOne(item);
          if (r.ok) {
            deps.files.remove(item.signatureRef);
            await setItems(state.items.filter((i) => i.id !== item.id));
            deps.onSynced?.(item);
            results.push({ id: item.id, outcome: 'synced' });
          } else if (r.permanent) {
            await setItems(
              state.items.map((i) => (i.id === item.id ? { ...i, status: 'failed', lastError: opts.formatError(r.error) } : i)),
            );
            results.push({ id: item.id, outcome: 'failed', error: r.error });
          } else {
            const attempts = item.attempts + 1;
            await setItems(
              state.items.map((i) =>
                i.id === item.id ? { ...i, attempts, nextAttemptAt: now() + backoffMs(attempts), lastError: opts.formatError(r.error) } : i,
              ),
            );
            results.push({ id: item.id, outcome: 'deferred' });
            break; // bağlantı sorunu: sıradakileri de bekletmek gerekir
          }
        }
      } finally {
        emit({ syncing: false });
      }
      return results;
    })().finally(() => {
      running = null;
    });
    return running;
  }

  return {
    load,
    add,
    remove,
    retry,
    process,
    getSnapshot: () => state,
    subscribe: (l: () => void) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
  };
}

export type Outbox = ReturnType<typeof createOutbox>;
