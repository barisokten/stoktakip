import type { Aroma } from '@/lib/database.types';
import type { OutboxItem } from '../outbox';
import { applyPendingToAromas, pendingTobaccoDelta, toPendingActivity } from '../pending';

const meta = { userId: 'u1', signatureRef: 'f', date: '2026-12-11T10:00:00Z', personName: 'Ayşe Yılmaz', createdAt: '2026-12-11T10:00:00Z', attempts: 0 };
const item = (x: Partial<OutboxItem> & Pick<OutboxItem, 'kind'>, status: 'pending' | 'failed' = 'pending') =>
  ({ id: Math.random().toString(36), ...meta, status, ...x }) as OutboxItem;

const vanilya: Aroma = {
  id: 'a1', name: 'Vanilya', initial_amount: 40, remaining_amount: 7.2, unit: 'L', is_archived: false, created_by: 'u1', created_at: '', updated_at: '',
};

it('tütün: bekleyen giriş ve çıkışları nete yansıtır, reddedilenleri saymaz', () => {
  const items = [
    item({ kind: 'TOBACCO', movement: 'IN', tobaccoType: 'LEAF', amountKg: 100.25 }),
    item({ kind: 'TOBACCO', movement: 'OUT', tobaccoType: 'LEAF', amountKg: 30 }),
    item({ kind: 'TOBACCO', movement: 'OUT', tobaccoType: 'LEAF', amountKg: 999 }, 'failed'),
    item({ kind: 'TOBACCO', movement: 'IN', tobaccoType: 'CHOPPED', amountKg: 5 }),
  ];
  expect(pendingTobaccoDelta(items, 'LEAF')).toBe(70.25);
  expect(pendingTobaccoDelta(items, 'CHOPPED')).toBe(5);
});

it('aroma: harcama ve eklemeyi uygular, çevrimdışı tanımlananı listeye ekler', () => {
  const items = [
    item({ kind: 'AROMA_USE', aromaId: 'a1', aromaName: 'Vanilya', unit: 'L', amount: 2.5 }),
    item({ kind: 'AROMA_CREATE', name: 'Karamel', amount: 10, unit: 'L', id: 'new-1' }),
    item({ kind: 'AROMA_USE', aromaId: 'new-1', aromaName: 'Karamel', unit: 'L', amount: 4 }),
  ];
  const out = applyPendingToAromas([vanilya], items);
  expect(out.find((a) => a.id === 'a1')).toMatchObject({ remaining_amount: 4.7, initial_amount: 40, pendingCount: 1 });
  expect(out.find((a) => a.id === 'new-1')).toMatchObject({ name: 'Karamel', remaining_amount: 6, pendingCount: 2 });
});

it('aroma: stok ekleme sonrası referans %100 yenilenir', () => {
  const out = applyPendingToAromas([vanilya], [item({ kind: 'AROMA_RESTOCK', aromaId: 'a1', aromaName: 'Vanilya', unit: 'L', amount: 20 })]);
  expect(out[0]).toMatchObject({ remaining_amount: 27.2, initial_amount: 27.2 });
});

it('sunucuya ulaşmış tanımı ikinci kez eklemez', () => {
  const out = applyPendingToAromas([vanilya], [item({ kind: 'AROMA_CREATE', name: 'Vanilya', amount: 40, unit: 'L', id: 'a1' })]);
  expect(out).toHaveLength(1);
});

it('kuyruk kaydını geçmiş satırına çevirir', () => {
  const a = toPendingActivity(item({ kind: 'TOBACCO', movement: 'OUT', tobaccoType: 'CHOPPED', amountKg: 12 }));
  expect(a).toMatchObject({ kind: 'TOBACCO', action: 'OUT', subject: 'Doğranmış tütün', amount: 12, unit: 'KG', pending: 'pending' });
});
