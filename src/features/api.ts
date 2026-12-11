import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FunctionsHttpError } from '@supabase/supabase-js';

import type {
  ActivityItem,
  AmountUnit,
  Aroma,
  AromaLog,
  AppUser,
  MovementType,
  TobaccoStock,
  TobaccoTransaction,
  TobaccoType,
  UserRole,
} from '@/lib/database.types';
import { uploadSignature } from '@/lib/signatures';
import { supabase } from '@/lib/supabase';

export const qk = {
  stock: ['tobacco-stock'] as const,
  tobacco: (m: MovementType, t: TobaccoType) => ['tobacco', m, t] as const,
  aromas: (archived: boolean) => ['aromas', { archived }] as const,
  aroma: (id: string) => ['aroma', id] as const,
  aromaLogs: (id: string) => ['aroma-logs', id] as const,
  activity: (kind: ActivityFilter) => ['activity', kind] as const,
  recent: ['activity', 'recent'] as const,
  users: ['users'] as const,
};

const unwrap = <T,>(r: { data: T | null; error: unknown }): T => {
  if (r.error) throw r.error;
  return r.data as T;
};

/* -------------------------------- Tütün -------------------------------- */

export function useTobaccoStock() {
  return useQuery({
    queryKey: qk.stock,
    queryFn: async () => {
      const rows = unwrap(await supabase.from('tobacco_stock').select('*')) as TobaccoStock[];
      const by = (t: TobaccoType) =>
        rows.find((r) => r.tobacco_type === t) ?? {
          tobacco_type: t, total_in_kg: 0, total_out_kg: 0, net_kg: 0, movement_count: 0, last_movement_at: null,
        };
      const norm = (r: TobaccoStock) => ({
        ...r,
        total_in_kg: Number(r.total_in_kg),
        total_out_kg: Number(r.total_out_kg),
        net_kg: Number(r.net_kg),
      });
      return { CHOPPED: norm(by('CHOPPED')), LEAF: norm(by('LEAF')) };
    },
  });
}

export function useTobaccoTransactions(movement: MovementType, type: TobaccoType, limit = 20) {
  return useQuery({
    queryKey: qk.tobacco(movement, type),
    queryFn: async () =>
      (unwrap(
        await supabase
          .from('tobacco_transactions')
          .select('*')
          .eq('movement_type', movement)
          .eq('tobacco_type', type)
          .order('transaction_date', { ascending: false })
          .limit(limit),
      ) as TobaccoTransaction[]).map((r) => ({ ...r, amount_kg: Number(r.amount_kg) })),
  });
}

export type SignedInput = { userId: string; signatureBase64: string; date: string; personName: string };

export function useRecordTobacco() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: SignedInput & { movement: MovementType; type: TobaccoType; amountKg: number; note?: string }) => {
      const path = await uploadSignature(v.userId, v.signatureBase64);
      return unwrap(
        await supabase.rpc('record_tobacco_transaction', {
          p_movement_type: v.movement,
          p_tobacco_type: v.type,
          p_amount_kg: v.amountKg,
          p_transaction_date: v.date,
          p_receiver_name: v.personName,
          p_signature_path: path,
          p_note: v.note ?? null,
        }),
      );
    },
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: ['tobacco'] });
      void qc.invalidateQueries({ queryKey: qk.stock });
      void qc.invalidateQueries({ queryKey: ['activity'] });
    },
  });
}

/* -------------------------------- Aroma -------------------------------- */

const normAroma = (a: Aroma): Aroma => ({
  ...a,
  initial_amount: Number(a.initial_amount),
  remaining_amount: Number(a.remaining_amount),
});

export function useAromas(includeArchived = false) {
  return useQuery({
    queryKey: qk.aromas(includeArchived),
    queryFn: async () => {
      let q = supabase.from('aromas').select('*').order('name', { ascending: true });
      if (!includeArchived) q = q.eq('is_archived', false);
      return (unwrap(await q) as Aroma[]).map(normAroma);
    },
  });
}

export function useAroma(id: string) {
  return useQuery({
    queryKey: qk.aroma(id),
    enabled: Boolean(id),
    queryFn: async () => normAroma(unwrap(await supabase.from('aromas').select('*').eq('id', id).single()) as Aroma),
  });
}

export function useAromaLogs(id: string) {
  return useQuery({
    queryKey: qk.aromaLogs(id),
    enabled: Boolean(id),
    queryFn: async () =>
      (unwrap(
        await supabase.from('aroma_logs').select('*').eq('aroma_id', id).order('action_date', { ascending: false }).limit(100),
      ) as AromaLog[]).map((l) => ({ ...l, amount: Number(l.amount), remaining_after: Number(l.remaining_after) })),
  });
}

function useInvalidateAroma() {
  const qc = useQueryClient();
  return (id?: string) => {
    void qc.invalidateQueries({ queryKey: ['aromas'] });
    void qc.invalidateQueries({ queryKey: ['activity'] });
    if (id) {
      void qc.invalidateQueries({ queryKey: qk.aroma(id) });
      void qc.invalidateQueries({ queryKey: qk.aromaLogs(id) });
    }
  };
}

export function useCreateAroma() {
  const invalidate = useInvalidateAroma();
  return useMutation({
    mutationFn: async (v: SignedInput & { name: string; amount: number; unit: AmountUnit }) => {
      const path = await uploadSignature(v.userId, v.signatureBase64);
      return unwrap(
        await supabase.rpc('create_aroma', {
          p_name: v.name,
          p_initial_amount: v.amount,
          p_unit: v.unit,
          p_action_date: v.date,
          p_user_name: v.personName,
          p_signature_path: path,
        }),
      );
    },
    onSettled: () => invalidate(),
  });
}

export function useAromaMovement() {
  const invalidate = useInvalidateAroma();
  return useMutation({
    mutationFn: async (v: SignedInput & { aromaId: string; amount: number; kind: 'USE' | 'RESTOCK' }) => {
      const path = await uploadSignature(v.userId, v.signatureBase64);
      const common = { p_aroma_id: v.aromaId, p_action_date: v.date, p_user_name: v.personName, p_signature_path: path };
      return v.kind === 'USE'
        ? unwrap(await supabase.rpc('record_aroma_usage', { ...common, p_used_amount: v.amount }))
        : unwrap(await supabase.rpc('restock_aroma', { ...common, p_added_amount: v.amount }));
    },
    onSettled: (_d, _e, v) => invalidate(v.aromaId),
  });
}

export function useArchiveAroma() {
  const invalidate = useInvalidateAroma();
  return useMutation({
    mutationFn: async (v: { aromaId: string; archived: boolean }) =>
      unwrap(await supabase.rpc('set_aroma_archived', { p_aroma_id: v.aromaId, p_archived: v.archived })),
    onSettled: (_d, _e, v) => invalidate(v.aromaId),
  });
}

/* ------------------------------ Geçmiş ------------------------------ */

export type ActivityFilter = 'ALL' | 'TOBACCO' | 'AROMA';
const PAGE = 30;

const normActivity = (r: ActivityItem): ActivityItem => ({
  ...r,
  amount: Number(r.amount),
  remaining_after: r.remaining_after == null ? null : Number(r.remaining_after),
});

export function useRecentActivity(limit = 6) {
  return useQuery({
    queryKey: qk.recent,
    queryFn: async () =>
      (unwrap(
        await supabase.from('activity_feed').select('*').order('occurred_at', { ascending: false }).limit(limit),
      ) as ActivityItem[]).map(normActivity),
  });
}

export function useActivityFeed(filter: ActivityFilter) {
  return useInfiniteQuery({
    queryKey: qk.activity(filter),
    initialPageParam: 0,
    queryFn: async ({ pageParam }) => {
      let q = supabase
        .from('activity_feed')
        .select('*')
        .order('occurred_at', { ascending: false })
        .order('id', { ascending: true })
        .range(pageParam, pageParam + PAGE - 1);
      if (filter !== 'ALL') q = q.eq('kind', filter);
      return (unwrap(await q) as ActivityItem[]).map(normActivity);
    },
    getNextPageParam: (last, all) => (last.length < PAGE ? undefined : all.length * PAGE),
  });
}

export async function fetchActivityItem(id: string) {
  const r = unwrap(await supabase.from('activity_feed').select('*').eq('id', id).maybeSingle()) as ActivityItem | null;
  return r ? normActivity(r) : null;
}

/* ------------------------------ Kullanıcılar ------------------------------ */

export function useUsers() {
  return useQuery({
    queryKey: qk.users,
    queryFn: async () =>
      unwrap(await supabase.from('users').select('*').order('full_name', { ascending: true })) as AppUser[],
  });
}

/** Aktif kullanıcıların adları (ad soyad seçicisi için). */
export function usePeopleNames() {
  const q = useUsers();
  return { ...q, data: (q.data ?? []).filter((u) => u.is_active).map((u) => u.full_name) };
}

type AdminAction =
  | { action: 'create'; full_name: string; email: string; role: UserRole; temp_password: string }
  | { action: 'update'; id: string; full_name?: string; email?: string; role?: UserRole; is_active?: boolean }
  | { action: 'reset_password'; id: string; temp_password: string };

export class AdminApiError extends Error {
  readonly userFacing = true;
  constructor(public code: string, message: string) {
    super(message);
  }
}

export function useAdminUsers() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: AdminAction) => {
      const { data, error } = await supabase.functions.invoke('admin-users', { body });
      if (error) {
        if (error instanceof FunctionsHttpError) {
          const payload = await error.context.json().catch(() => null);
          if (payload?.error) throw new AdminApiError(payload.error.code, payload.error.message);
        }
        throw error;
      }
      return data as { user?: AppUser; ok?: boolean };
    },
    onSettled: () => void qc.invalidateQueries({ queryKey: qk.users }),
  });
}
