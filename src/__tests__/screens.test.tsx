/**
 * Ekran duman testleri: her ekran örnek veriyle hatasız çizilir ve temel form kuralları çalışır.
 * Ağ, imza tuvali ve gezinme taklit edilir.
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import AdminScreen from '@/app/(tabs)/admin';
import Home from '@/app/(tabs)/index';
import Tobacco from '@/app/(tabs)/tobacco';
import AromaList from '@/app/(tabs)/aroma';
import Detail from '@/app/aroma/[id]';
import Login from '@/app/login';
import Edit from '@/app/users/edit';
import type { ActivityItem, AppUser, Aroma } from '@/lib/database.types';

/* ------------------------------ Taklitler ------------------------------ */

jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);

const mockRouter = { push: jest.fn(), navigate: jest.fn(), back: jest.fn() };
jest.mock('expo-router', () => ({
  router: mockRouter,
  Stack: { Screen: () => null },
  useLocalSearchParams: () => ({ id: 'a1' }),
  Link: ({ children }: { children: ReactNode }) => children,
}));

jest.mock('@/lib/supabase', () => ({
  supabase: { rpc: jest.fn(), auth: {} },
  EMAIL_DOMAIN: 'firmaadi.com',
  isSupabaseConfigured: true,
  isCompanyEmail: (e: string) => /^[a-z0-9._-]+@firmaadi\.com$/.test(e.trim().toLowerCase()),
}));

jest.mock('@/lib/signatures', () => ({ useSignatureUrls: () => ({ data: {} }) }));

jest.mock('@/components/SignaturePad', () => {
  const { useImperativeHandle } = require('react');
  const { Text } = require('react-native');
  return {
    SignaturePad: ({ ref }: { ref: unknown }) => {
      useImperativeHandle(ref, () => ({
        isEmpty: () => !globalThis.__signed,
        clear: () => undefined,
        toBase64: async () => (globalThis.__signed ? 'iVBORw0KGgo=' : null),
      }));
      return <Text>imza-alanı</Text>;
    },
  };
});

const mockAdmin: AppUser = {
  id: 'u1', full_name: 'Mehmet Kaya', email: 'mehmet.kaya@firmaadi.com', role: 'YONETICI', is_active: true,
  must_change_password: false, created_at: '2026-12-01T08:00:00Z', updated_at: '2026-12-01T08:00:00Z',
};
const mockStaff: AppUser = { ...mockAdmin, id: 'u2', full_name: 'Ayşe Yılmaz', email: 'ayse.yilmaz@firmaadi.com', role: 'PERSONEL' };

let mockProfile: AppUser = mockAdmin;
jest.mock('@/features/auth/AuthProvider', () => ({
  useAuth: () => ({
    profile: mockProfile,
    isAdmin: mockProfile.role === 'YONETICI',
    signIn: jest.fn(),
    signOut: jest.fn(),
    notice: null,
    clearNotice: jest.fn(),
    refreshProfile: jest.fn(),
  }),
}));

const mockAromas: Aroma[] = [
  { id: 'a1', name: 'Vanilya Aroması', initial_amount: 40, remaining_amount: 7.2, unit: 'L', is_archived: false, created_by: 'u1', created_at: '', updated_at: '' },
  { id: 'a2', name: 'Gliserin', initial_amount: 150, remaining_amount: 96, unit: 'KG', is_archived: false, created_by: 'u1', created_at: '', updated_at: '' },
];
const mockActivity: ActivityItem[] = [
  {
    id: 't1', kind: 'TOBACCO', action: 'IN', subject_code: 'LEAF', subject: 'Yaprak tütün', amount: 1850, unit: 'KG',
    remaining_after: null, occurred_at: '2026-12-10T09:30:00Z', actor_name: 'Ayşe Yılmaz', signature_path: 'u2/x.png',
    created_by: 'u2', created_at: '2026-12-10T09:30:00Z',
  },
  {
    id: 'l1', kind: 'AROMA', action: 'USED', subject_code: 'a1', subject: 'Vanilya Aroması', amount: 10, unit: 'L',
    remaining_after: 7.2, occurred_at: '2026-12-10T10:00:00Z', actor_name: 'Hasan Demir', signature_path: 'u3/y.png',
    created_by: 'u3', created_at: '2026-12-10T10:00:00Z',
  },
];
const mockStock = {
  CHOPPED: { tobacco_type: 'CHOPPED', total_in_kg: 1811, total_out_kg: 490.25, net_kg: 1320.75, movement_count: 5, last_movement_at: null },
  LEAF: { tobacco_type: 'LEAF', total_in_kg: 3090.75, total_out_kg: 1287.5, net_kg: 1803.25, movement_count: 5, last_movement_at: null },
};

const mockOk = <T,>(data: T) => ({ data, isPending: false, isError: false, isRefetching: false, refetch: jest.fn(), error: null });
const mockRecord = jest.fn();
const mockMove = jest.fn();

jest.mock('@/features/api', () => ({
  useTobaccoStock: () => mockOk(mockStock),
  useTobaccoTransactions: () => mockOk([]),
  useRecordTobacco: () => ({ mutateAsync: mockRecord, isPending: false }),
  useAromas: () => mockOk(mockAromas),
  useAroma: () => mockOk(mockAromas[0]),
  useAromaLogs: () => mockOk([]),
  useAromaMovement: () => ({ mutateAsync: mockMove, isPending: false }),
  useArchiveAroma: () => ({ mutateAsync: jest.fn(), isPending: false }),
  useCreateAroma: () => ({ mutateAsync: jest.fn(), isPending: false }),
  useRecentActivity: () => mockOk(mockActivity),
  useActivityFeed: () => ({
    ...mockOk({ pages: [mockActivity] }), hasNextPage: false, fetchNextPage: jest.fn(), isFetchingNextPage: false,
  }),
  useUsers: () => mockOk([mockAdmin, mockStaff]),
  usePeopleNames: () => mockOk(['Mehmet Kaya', 'Ayşe Yılmaz']),
  useAdminUsers: () => ({ mutateAsync: jest.fn(), isPending: false }),
}));

let mockQueued: unknown[] = [];
jest.mock('@/features/offline/OutboxProvider', () => ({
  QUEUED_NOTE: 'Bağlantı yok: kayıt telefonda saklandı, bağlantı gelince otomatik gönderilecek.',
  useOutbox: () => ({
    items: mockQueued,
    pending: mockQueued,
    failed: [],
    online: true,
    syncing: false,
    syncNow: jest.fn(),
    retry: jest.fn(),
    remove: jest.fn(),
  }),
  useSubmitRecord: () => jest.fn(),
}));
jest.mock('@/features/offline/signatureStore', () => ({ signatureDisplayUri: (r: string) => r }));

declare global {
  var __signed: boolean;
}

/* ------------------------------ Yardımcı ------------------------------ */

const { ToastProvider } = jest.requireActual('@/components/Toast') as typeof import('@/components/Toast');
const renderWithToast = (ui: ReactNode) => render(<ToastProvider>{ui}</ToastProvider>);

beforeEach(() => {
  mockProfile = mockAdmin;
  mockQueued = [];
  globalThis.__signed = false;
  jest.clearAllMocks();
});

/* ------------------------------ Testler ------------------------------ */

it('Ana sayfa: modül kartları, kritik uyarı ve son hareketler', async () => {
  await renderWithToast(<Home />);
  expect(screen.getByText('Merhaba, Mehmet')).toBeTruthy();
  expect(screen.getByText('3.124 kg')).toBeTruthy(); // 1320,75 + 1803,25
  expect(screen.getByText('2 kalem')).toBeTruthy();
  expect(screen.getByText(/Vanilya Aroması kritik seviyede/)).toBeTruthy();
  expect(screen.getByText('Yaprak tütün')).toBeTruthy();
});

it('Tütün: miktar ve imza zorunlu, giden üründe stok sınırı uygulanır, geçerli kayıt gönderilir', async () => {
  await renderWithToast(<Tobacco />);

  await fireEvent.press(screen.getByText('Kaydet'));
  expect(await screen.findByText(/Geçerli bir miktar girin/)).toBeTruthy();

  await fireEvent.press(screen.getByText('Giden Ürün'));
  await fireEvent.changeText(screen.getByLabelText('Tütün miktarı, kilogram'), '2000');
  await fireEvent.press(screen.getByText('Kaydet'));
  expect(await screen.findByText(/Depoda yalnızca 1.320,75 kg doğranmış tütün var/)).toBeTruthy();

  await fireEvent.changeText(screen.getByLabelText('Tütün miktarı, kilogram'), '125.5');
  await fireEvent.press(screen.getByText('Kaydet'));
  expect(await screen.findByText('Kaydetmeden önce imza atın.')).toBeTruthy();
  expect(mockRecord).not.toHaveBeenCalled();

  globalThis.__signed = true;
  mockRecord.mockResolvedValueOnce({ status: 'synced' });
  await fireEvent.press(screen.getByText('Kaydet'));
  await waitFor(() => expect(mockRecord).toHaveBeenCalledTimes(1));
  expect(mockRecord.mock.calls[0][0]).toMatchObject({
    movement: 'OUT', type: 'CHOPPED', amountKg: 125.5, personName: 'Mehmet Kaya', userId: 'u1', signatureBase64: 'iVBORw0KGgo=',
  });
  expect(await screen.findByText('125,5 kg doğranmış tütün çıkışı kaydedildi.')).toBeTruthy();
});

it('Aroma listesi: kritik önce, ilerleme ve kalan miktar', async () => {
  await renderWithToast(<AromaList />);
  expect(screen.getByText('Kritik')).toBeTruthy();
  expect(screen.getByText('7,2 L')).toBeTruthy();
  expect(screen.getByText('Yeterli')).toBeTruthy();
});

it('Aroma detay: kalan miktar canlı hesaplanır, fazlası engellenir', async () => {
  await renderWithToast(<Detail />);
  const input = screen.getByPlaceholderText('0,000');
  await fireEvent.changeText(input, '2,5');
  expect(screen.getByText('4,7 L')).toBeTruthy(); // 7,2 − 2,5
  await fireEvent.changeText(input, '8');
  expect(screen.getByText('Kalan miktardan fazla harcanamaz.')).toBeTruthy();

  await fireEvent.press(screen.getByText('Stok ekle'));
  await fireEvent.changeText(input, '20');
  expect(screen.getByText('27,2 L')).toBeTruthy();

  globalThis.__signed = true;
  mockMove.mockResolvedValueOnce({ status: 'queued' });
  await fireEvent.press(screen.getByText('Stok eklemeyi kaydet'));
  await waitFor(() =>
    expect(mockMove).toHaveBeenCalledWith(expect.objectContaining({ aroma: expect.objectContaining({ id: 'a1' }), amount: 20, kind: 'RESTOCK' })),
  );
  expect(await screen.findByText(/20 L eklendi\. Yeni stok: 27,2 L\. Bağlantı yok/)).toBeTruthy();
});

it('Yönetim: özet, personel araması ve geçmiş', async () => {
  await renderWithToast(<AdminScreen />);
  expect(screen.getByText('1.320,75 kg')).toBeTruthy();
  expect(screen.getByText('1 kritik')).toBeTruthy();

  await fireEvent.press(screen.getByText('Personel'));
  expect(screen.getByText('ayse.yilmaz@firmaadi.com')).toBeTruthy();
  await fireEvent.changeText(screen.getByPlaceholderText('Ad, soyad veya e-posta ara'), 'mehmet');
  expect(screen.queryByText('ayse.yilmaz@firmaadi.com')).toBeNull();

  await fireEvent.press(screen.getByText('Geçmiş'));
  expect(screen.getByText('İmzalı işlem geçmişi')).toBeTruthy();
  expect(screen.getByText('Hasan Demir · ' + new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date('2026-12-10T10:00:00Z')))).toBeTruthy();
});

it('Giriş: kurumsal e-posta denetimi', async () => {
  await renderWithToast(<Login />);
  await fireEvent.changeText(screen.getByLabelText('Kurumsal e-posta'), 'ayse@gmail.com');
  await fireEvent.press(screen.getByText('Giriş yap'));
  expect(await screen.findByText('Kurumsal adresinizi girin: ad.soyad@firmaadi.com')).toBeTruthy();
});

it('Personel ekleme: ad soyaddan e-posta önerir', async () => {
  await renderWithToast(<Edit />);
  // useLocalSearchParams id=a1 → kullanıcı yok, "yeni" formu açılır
  await fireEvent.changeText(screen.getByPlaceholderText('Örn. Can Öztürk'), 'Şule Çağlayan');
  expect(screen.getByDisplayValue('sule.caglayan@firmaadi.com')).toBeTruthy();
});

it('Çevrimdışı: bekleyen kayıt listede görünür ve stoğa yansır', async () => {
  mockQueued = [
    {
      id: 'q1', kind: 'TOBACCO', movement: 'IN', tobaccoType: 'CHOPPED', amountKg: 100, userId: 'u1', signatureRef: 'file:///q1.png',
      date: '2026-12-11T09:00:00Z', personName: 'Mehmet Kaya', createdAt: '2026-12-11T09:00:00Z', status: 'pending', attempts: 1,
    },
  ];
  await renderWithToast(<Tobacco />);
  expect(screen.getByText('1.420,75 kg')).toBeTruthy(); // 1320,75 + 100 bekleyen
  expect(screen.getByText('Bekliyor')).toBeTruthy();

  globalThis.__signed = true;
  mockRecord.mockResolvedValueOnce({ status: 'queued' });
  await fireEvent.changeText(screen.getByLabelText('Tütün miktarı, kilogram'), '5');
  await fireEvent.press(screen.getByText('Kaydet'));
  expect(await screen.findByText(/5 kg doğranmış tütün girişi alındı\. Bağlantı yok/)).toBeTruthy();
});
