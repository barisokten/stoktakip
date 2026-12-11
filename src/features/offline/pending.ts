/**
 * Kuyrukta bekleyen kayıtların ekranlara yansıtılması: stok ve kalan miktarlar,
 * sunucuya henüz ulaşmamış kayıtlar sayılarak gösterilir.
 * "Gönderilemedi" durumundaki kayıtlar sayılmaz (sunucu reddetti).
 */
import type { ActivityItem, Aroma, TobaccoType } from '@/lib/database.types';
import { roundTo } from '@/lib/format';
import type { OutboxItem } from './outbox';

export type PendingActivity = ActivityItem & { pending: 'pending' | 'failed'; localSignature: string; error?: string };

const live = (items: OutboxItem[]) => items.filter((i) => i.status === 'pending');

export function pendingTobaccoDelta(items: OutboxItem[], type: TobaccoType): number {
  return roundTo(
    live(items).reduce(
      (sum, i) => (i.kind === 'TOBACCO' && i.tobaccoType === type ? sum + (i.movement === 'IN' ? i.amountKg : -i.amountKg) : sum),
      0,
    ),
    2,
  );
}

/** Sunucudaki malzemelere bekleyen harcama/eklemeleri uygular, çevrimdışı tanımlananları ekler. */
export function applyPendingToAromas(server: Aroma[], items: OutboxItem[]): (Aroma & { pendingCount: number })[] {
  const pend = live(items);
  const known = new Set(server.map((a) => a.id));
  const created: Aroma[] = pend
    .filter((i): i is Extract<OutboxItem, { kind: 'AROMA_CREATE' }> => i.kind === 'AROMA_CREATE' && !known.has(i.id))
    .map((i) => ({
      id: i.id,
      name: i.name,
      initial_amount: i.amount,
      remaining_amount: i.amount,
      unit: i.unit,
      is_archived: false,
      created_by: i.userId,
      created_at: i.createdAt,
      updated_at: i.createdAt,
    }));

  return [...server, ...created].map((a) => {
    let remaining = a.remaining_amount;
    let initial = a.initial_amount;
    let count = created.some((c) => c.id === a.id) ? 1 : 0;
    for (const i of pend) {
      if ((i.kind === 'AROMA_USE' || i.kind === 'AROMA_RESTOCK') && i.aromaId === a.id) {
        count += 1;
        if (i.kind === 'AROMA_USE') remaining = roundTo(remaining - i.amount, 3);
        else {
          remaining = roundTo(remaining + i.amount, 3);
          initial = remaining; // stok ekleme yeni %100 kabul edilir (sunucuyla aynı kural)
        }
      }
    }
    return { ...a, remaining_amount: Math.max(0, remaining), initial_amount: Math.max(initial, remaining), pendingCount: count };
  });
}

const TOBACCO_LABEL: Record<TobaccoType, string> = { CHOPPED: 'Doğranmış tütün', LEAF: 'Yaprak tütün' };

export function toPendingActivity(i: OutboxItem): PendingActivity {
  const base = {
    id: i.id,
    occurred_at: i.date,
    actor_name: i.personName,
    signature_path: '',
    created_by: i.userId,
    created_at: i.createdAt,
    pending: i.status,
    localSignature: i.signatureRef,
    error: i.status === 'failed' ? i.lastError : undefined,
    remaining_after: null,
  };
  switch (i.kind) {
    case 'TOBACCO':
      return { ...base, kind: 'TOBACCO', action: i.movement, subject_code: i.tobaccoType, subject: TOBACCO_LABEL[i.tobaccoType], amount: i.amountKg, unit: 'KG' };
    case 'AROMA_CREATE':
      return { ...base, kind: 'AROMA', action: 'CREATED', subject_code: i.id, subject: i.name, amount: i.amount, unit: i.unit };
    case 'AROMA_USE':
    case 'AROMA_RESTOCK':
      return {
        ...base,
        kind: 'AROMA',
        action: i.kind === 'AROMA_USE' ? 'USED' : 'RESTOCKED',
        subject_code: i.aromaId,
        subject: i.aromaName,
        amount: i.amount,
        unit: i.unit,
      };
  }
}

export const describeOutboxKind = (i: OutboxItem) =>
  i.kind === 'TOBACCO'
    ? `${TOBACCO_LABEL[i.tobaccoType]} · ${i.movement === 'IN' ? 'Stok girişi' : 'Giden ürün'}`
    : i.kind === 'AROMA_CREATE'
      ? 'Yeni malzeme tanımı'
      : i.kind === 'AROMA_USE'
        ? 'Aroma harcaması'
        : 'Aroma stok ekleme';
