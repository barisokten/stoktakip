import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import { onlineManager, useQueryClient } from '@tanstack/react-query';
import { randomUUID } from 'expo-crypto';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react';
import { AppState, Platform } from 'react-native';

import { useAuth } from '@/features/auth/AuthProvider';
import { toUserMessage } from '@/lib/errors';
import { supabase } from '@/lib/supabase';
import { createOutbox, type Outbox, type OutboxDraft, type OutboxItem } from './outbox';
import { deleteSignature, loadSignature, saveSignature } from './signatureStore';

export type SubmitOutcome =
  | { status: 'synced'; item: OutboxItem }
  /** Bağlantı yok ya da sunucu geçici olarak yanıt vermedi: kayıt telefonda bekliyor. */
  | { status: 'queued'; item: OutboxItem };

/** Sunucunun reddettiği, kullanıcının hemen düzeltebileceği hata. Kayıt kuyruktan çıkarılır. */
export class RejectedError extends Error {
  readonly userFacing = true;
  readonly hint: string | undefined;
  constructor(public cause: unknown) {
    super(toUserMessage(cause));
    this.hint = (cause as { hint?: string } | null)?.hint ?? undefined;
  }
}

/** Kayıt sonucu için kullanıcıya gösterilecek ek metin. */
export const QUEUED_NOTE = 'Bağlantı yok: kayıt telefonda saklandı, bağlantı gelince otomatik gönderilecek.';

type Ctx = {
  outbox: Outbox;
  online: boolean;
  submit: (draft: OutboxDraft, meta: { userId: string; signatureBase64: string; date: string; personName: string; id?: string }) => Promise<SubmitOutcome>;
  syncNow: () => Promise<void>;
};

const OutboxContext = createContext<Ctx | null>(null);
const SUBMIT_WAIT_MS = 8_000;

// Uygulama boyunca tek kuyruk.
let singleton: Outbox | null = null;
let onSyncedHandler: ((item: OutboxItem) => void) | null = null;
function getOutbox() {
  singleton ??= createOutbox({
    storage: AsyncStorage,
    files: { save: saveSignature, load: loadSignature, remove: deleteSignature },
    newId: randomUUID,
    api: {
      uploadSignature: async (path, png) => {
        const { error } = await supabase.storage.from('signatures').upload(path, png, { contentType: 'image/png', upsert: false });
        return { error: error as never };
      },
      rpc: async (fn, args) => {
        const { error } = await supabase.rpc(fn as never, args as never);
        return { error: error as never };
      },
    },
    onSynced: (item) => onSyncedHandler?.(item),
  });
  return singleton;
}

export function OutboxProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const { profile } = useAuth();
  const userId = profile?.id ?? null;
  const outbox = getOutbox();
  const [online, setOnline] = useState(true);

  // Gönderilen her kayıttan sonra ilgili ekranları tazele.
  useEffect(() => {
    onSyncedHandler = (item) => {
      if (item.kind === 'TOBACCO') {
        void qc.invalidateQueries({ queryKey: ['tobacco'] });
        void qc.invalidateQueries({ queryKey: ['tobacco-stock'] });
      } else {
        void qc.invalidateQueries({ queryKey: ['aromas'] });
        void qc.invalidateQueries({ queryKey: ['aroma'] });
        void qc.invalidateQueries({ queryKey: ['aroma-logs'] });
      }
      void qc.invalidateQueries({ queryKey: ['activity'] });
    };
    return () => {
      onSyncedHandler = null;
    };
  }, [qc]);

  const run = useCallback(
    (force = false) => outbox.process({ userId, formatError: (e) => toUserMessage(e), force }),
    [outbox, userId],
  );

  // Ağ durumu: React Query'ye bildir ve bağlantı gelince kuyruğu gönder.
  useEffect(() => {
    void outbox.load();
    const apply = (isOnline: boolean) => {
      setOnline(isOnline);
      onlineManager.setOnline(isOnline);
      if (isOnline) void run(true);
    };
    const unsub = NetInfo.addEventListener((s) => apply(s.isConnected !== false && s.isInternetReachable !== false));
    // Tarayıcıda (web sürümü) bağlantı olayları doğrudan dinlenir.
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const on = () => apply(true);
      const off = () => apply(false);
      window.addEventListener('online', on);
      window.addEventListener('offline', off);
      return () => {
        unsub();
        window.removeEventListener('online', on);
        window.removeEventListener('offline', off);
      };
    }
    return unsub;
  }, [outbox, run]);

  // Ön plana gelince ve kuyrukta kayıt varken periyodik olarak dene.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => s === 'active' && void run(true));
    const timer = setInterval(() => {
      if (outbox.getSnapshot().items.some((i) => i.status === 'pending')) void run();
    }, 15_000);
    void run(true); // giriş yapınca bekleyenleri gönder
    return () => {
      sub.remove();
      clearInterval(timer);
    };
  }, [outbox, run]);

  const submit = useCallback<Ctx['submit']>(
    async (draft, meta) => {
      const item = await outbox.add(draft, meta);
      // Çalışan bir gönderim bu kaydı görmemiş olabilir: en çok iki tur dene.
      for (let round = 0; round < 2; round++) {
        // Zayıf bağlantıda kullanıcıyı bekletme: 8 sn içinde sonuç yoksa kayıt kuyrukta kalır,
        // gönderim arka planda sürer.
        const results = await Promise.race([run(true), new Promise<null>((r) => setTimeout(() => r(null), SUBMIT_WAIT_MS))]);
        if (!results) break;
        const mine = results.find((r) => r.id === item.id);
        if (mine?.outcome === 'synced') return { status: 'synced', item };
        if (mine?.outcome === 'failed') {
          // Kullanıcı ekranın başında: kaydı kuyrukta bırakma, formda düzeltsin.
          await outbox.remove(item.id);
          throw new RejectedError(mine.error);
        }
        if (mine?.outcome === 'deferred' || results.some((r) => r.outcome === 'deferred')) break;
      }
      return { status: 'queued', item };
    },
    [outbox, run],
  );

  const syncNow = useCallback(async () => {
    await run(true);
  }, [run]);

  const value = useMemo(() => ({ outbox, online, submit, syncNow }), [outbox, online, submit, syncNow]);
  return <OutboxContext.Provider value={value}>{children}</OutboxContext.Provider>;
}

function useCtx() {
  const ctx = useContext(OutboxContext);
  if (!ctx) throw new Error('OutboxProvider içinde kullanılmalı');
  return ctx;
}

/** Kuyruğun anlık durumu (yalnızca giriş yapan kullanıcının kayıtları). */
export function useOutbox() {
  const { outbox, online, syncNow } = useCtx();
  const { profile } = useAuth();
  const snap = useSyncExternalStore(outbox.subscribe, outbox.getSnapshot, outbox.getSnapshot);
  const mine = useMemo(() => snap.items.filter((i) => i.userId === profile?.id), [snap.items, profile?.id]);
  return {
    items: mine,
    pending: mine.filter((i) => i.status === 'pending'),
    failed: mine.filter((i) => i.status === 'failed'),
    syncing: snap.syncing,
    online,
    syncNow,
    retry: outbox.retry,
    remove: outbox.remove,
  };
}

export function useSubmitRecord() {
  return useCtx().submit;
}
