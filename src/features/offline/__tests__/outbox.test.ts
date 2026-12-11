import { backoffMs, createOutbox, isPermanentError, type ServerApi } from '../outbox';

function setup(api: Partial<ServerApi> = {}) {
  const store = new Map<string, string>();
  const files = new Map<string, string>();
  let n = 0;
  let clock = 1_000_000;
  const calls: { fn: string; args: Record<string, unknown> }[] = [];
  const synced: string[] = [];
  const box = createOutbox({
    storage: {
      getItem: async (k) => store.get(k) ?? null,
      setItem: async (k, v) => void store.set(k, v),
    },
    files: {
      save: (id, b64) => (files.set(`f:${id}`, b64), `f:${id}`),
      load: async (ref) => {
        if (!files.has(ref)) throw new Error('file does not exist');
        return new ArrayBuffer(4);
      },
      remove: (ref) => void files.delete(ref),
    },
    api: {
      uploadSignature: api.uploadSignature ?? (async () => ({ error: null })),
      rpc:
        api.rpc ??
        (async (fn, args) => {
          calls.push({ fn, args });
          return { error: null };
        }),
    },
    newId: () => `id-${++n}`,
    now: () => clock,
    onSynced: (i) => synced.push(i.id),
  });
  const meta = (extra = {}) => ({ userId: 'u1', signatureBase64: 'AAAA', date: '2026-12-11T10:00:00.000Z', personName: 'Ayşe Yılmaz', ...extra });
  const opts = { userId: 'u1', formatError: (e: unknown) => String((e as { message?: string })?.message ?? e) };
  return { box, store, files, calls, synced, meta, opts, tick: (ms: number) => (clock += ms) };
}

const tobacco = { kind: 'TOBACCO' as const, movement: 'IN' as const, tobaccoType: 'LEAF' as const, amountKg: 125.5 };

it('kaydı gönderir, client_id ile RPC çağırır, imza dosyasını ve kuyruğu temizler', async () => {
  const t = setup();
  await t.box.add(tobacco, t.meta());
  const res = await t.box.process(t.opts);
  expect(res).toEqual([{ id: 'id-1', outcome: 'synced' }]);
  expect(t.calls[0]).toEqual({
    fn: 'record_tobacco_transaction',
    args: expect.objectContaining({
      p_client_id: 'id-1',
      p_signature_path: 'u1/id-1.png',
      p_movement_type: 'IN',
      p_tobacco_type: 'LEAF',
      p_amount_kg: 125.5,
      p_transaction_date: '2026-12-11T10:00:00.000Z',
      p_receiver_name: 'Ayşe Yılmaz',
    }),
  });
  expect(t.box.getSnapshot().items).toHaveLength(0);
  expect(t.files.size).toBe(0);
  expect(t.synced).toEqual(['id-1']);
});

it('ağ hatasında kaydı bekletir, sırayı korur ve geri çekilme süresine uyar', async () => {
  let online = false;
  const t = setup({
    rpc: async () => (online ? { error: null } : { error: { message: 'TypeError: Network request failed', code: '' } }),
  });
  await t.box.add(tobacco, t.meta());
  await t.box.add({ kind: 'AROMA_CREATE', name: 'Karamel', amount: 10, unit: 'L' }, t.meta());

  const r1 = await t.box.process(t.opts);
  expect(r1).toEqual([{ id: 'id-1', outcome: 'deferred' }]); // ikinci kayda geçilmez
  const [first] = t.box.getSnapshot().items;
  expect(first).toMatchObject({ status: 'pending', attempts: 1, nextAttemptAt: 1_000_000 + backoffMs(1) });
  expect(first?.lastError).toMatch(/Network/);

  online = true;
  expect(await t.box.process(t.opts)).toEqual([{ id: 'id-1', outcome: 'deferred' }]); // süre dolmadı
  t.tick(backoffMs(1));
  expect(await t.box.process(t.opts)).toEqual([
    { id: 'id-1', outcome: 'synced' },
    { id: 'id-2', outcome: 'synced' },
  ]);
});

it('kalıcı hatada kaydı "gönderilemedi" yapar ve sıradakilere devam eder', async () => {
  const t = setup({
    rpc: async (fn) =>
      fn === 'record_aroma_usage'
        ? { error: { message: 'Yetersiz stok', code: 'P0001', hint: 'INSUFFICIENT_STOCK' } }
        : { error: null },
  });
  await t.box.add({ kind: 'AROMA_USE', aromaId: 'a1', aromaName: 'Vanilya', unit: 'L', amount: 99 }, t.meta());
  await t.box.add(tobacco, t.meta());
  const res = await t.box.process(t.opts);
  expect(res.map((r) => r.outcome)).toEqual(['failed', 'synced']);
  expect(t.box.getSnapshot().items).toEqual([expect.objectContaining({ id: 'id-1', status: 'failed', lastError: 'Yetersiz stok' })]);

  // Tekrar dene → yeniden sıraya girer
  await t.box.retry('id-1');
  expect(t.box.getSnapshot().items[0]).toMatchObject({ status: 'pending', attempts: 0 });
  await t.box.remove('id-1');
  expect(t.box.getSnapshot().items).toHaveLength(0);
  expect(t.files.size).toBe(0);
});

it('imza daha önce yüklenmişse (409) tekrar yüklemeyi başarı sayar', async () => {
  const t = setup({ uploadSignature: async () => ({ error: { message: 'The resource already exists', statusCode: '409' } }) });
  await t.box.add(tobacco, t.meta());
  expect((await t.box.process(t.opts))[0]?.outcome).toBe('synced');
});

it('başka kullanıcının kaydını göndermez', async () => {
  const t = setup();
  await t.box.add(tobacco, t.meta({ userId: 'u2' }));
  expect(await t.box.process(t.opts)).toEqual([]);
  expect(t.calls).toHaveLength(0);
  expect(t.box.getSnapshot().items).toHaveLength(1);
});

it('kuyruk uygulama yeniden açılınca depodan geri yüklenir', async () => {
  const t = setup({ rpc: async () => ({ error: { message: 'Network request failed' } }) });
  await t.box.add(tobacco, t.meta());
  const raw = t.store.get('stoktakip.outbox.v1');
  expect(raw && JSON.parse(raw)).toHaveLength(1);
});

it('aynı anda iki gönderim çağrısını birleştirir', async () => {
  let release: () => void = () => undefined;
  const gate = new Promise<void>((r) => (release = r));
  const t = setup({
    rpc: async () => {
      await gate;
      return { error: null };
    },
  });
  await t.box.add(tobacco, t.meta());
  const a = t.box.process(t.opts);
  const b = t.box.process(t.opts);
  expect(a).toBe(b);
  release();
  expect(await a).toHaveLength(1);
});

describe('isPermanentError', () => {
  it.each([
    [{ code: '42501' }, true],
    [{ code: 'P0001', hint: 'INSUFFICIENT_STOCK' }, true],
    [{ statusCode: '403', message: 'new row violates row-level security policy' }, true],
    [{ message: 'TypeError: Network request failed', code: '' }, false],
    [{ code: 'PGRST301', message: 'JWT expired' }, false],
    [{ statusCode: '400', message: 'invalid JWT' }, false],
    [{ status: 503 }, false],
    [{ status: 429 }, false],
  ])('%j → %s', (err, expected) => expect(isPermanentError(err)).toBe(expected));
});
