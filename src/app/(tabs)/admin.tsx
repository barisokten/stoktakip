import { router } from 'expo-router';
import { History, Search, UserPlus, Users } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ActivityRow } from '@/components/ActivityRow';
import {
  Avatar,
  Badge,
  Button,
  Card,
  Chip,
  EmptyState,
  ErrorState,
  IconButton,
  levelOf,
  Loading,
  ProgressBar,
  Screen,
  SectionHeader,
  Segmented,
  Text,
  TextField,
  TopBar,
} from '@/components/ui';
import {
  useActivityFeed,
  useAromas,
  useTobaccoStock,
  useUsers,
  type ActivityFilter,
} from '@/features/api';
import type { UserRole } from '@/lib/database.types';
import { toUserMessage } from '@/lib/errors';
import { formatAmount, formatNumber } from '@/lib/format';
import { useSignatureUrls } from '@/lib/signatures';
import { fonts, useTheme } from '@/theme';

type Tab = 'summary' | 'people' | 'history';

export default function AdminScreen() {
  const [tab, setTab] = useState<Tab>('summary');
  const stock = useTobaccoStock();
  const aromas = useAromas();
  const users = useUsers();

  return (
    <Screen
      header={
        <TopBar
          title="Yönetim"
          subtitle="Yalnızca yöneticiler görür"
          right={
            tab === 'people' ? (
              <IconButton icon={UserPlus} tone="primary" label="Personel ekle" onPress={() => router.push('/users/edit')} />
            ) : undefined
          }
        />
      }
      refreshing={stock.isRefetching || aromas.isRefetching || users.isRefetching}
      onRefresh={() => {
        void stock.refetch();
        void aromas.refetch();
        void users.refetch();
      }}
      contentStyle={{ paddingTop: 4 }}
    >
      <Segmented
        label="Yönetim bölümleri"
        value={tab}
        onChange={setTab}
        options={[
          { value: 'summary', label: 'Özet' },
          { value: 'people', label: 'Personel' },
          { value: 'history', label: 'Geçmiş' },
        ]}
      />
      <View style={{ height: 14 }} />
      {tab === 'summary' ? <Summary /> : tab === 'people' ? <People /> : <HistoryList />}
    </Screen>
  );
}

/* ------------------------------- Özet ------------------------------- */

function Summary() {
  const { c } = useTheme();
  const stock = useTobaccoStock();
  const aromas = useAromas();
  const users = useUsers();

  if (stock.isPending || aromas.isPending) return <Loading />;
  if (stock.isError && !stock.data) return <ErrorState message={toUserMessage(stock.error)} onRetry={() => void stock.refetch()} />;
  if (aromas.isError && !aromas.data) return <ErrorState message={toUserMessage(aromas.error)} onRetry={() => void aromas.refetch()} />;

  const s = stock.data;
  const active = (users.data ?? []).filter((u) => u.is_active);
  const critical = aromas.data.filter((a) => levelOf(a.remaining_amount, a.initial_amount) === 'critical').length;

  return (
    <>
      <View style={styles.grid}>
        {(['CHOPPED', 'LEAF'] as const).map((t) => (
          <Tile
            key={t}
            label={`${t === 'CHOPPED' ? 'Doğranmış' : 'Yaprak'} · net stok`}
            value={`${formatNumber(s[t].net_kg)} kg`}
            foot={`${s[t].movement_count} hareket`}
          />
        ))}
        <Tile label="Aroma / ilaç" value={`${aromas.data.length} kalem`} foot={critical ? `${critical} kritik` : 'Kritik yok'} danger={critical > 0} />
        <Tile
          label="Aktif kullanıcı"
          value={String(active.length)}
          foot={`${active.filter((u) => u.role === 'YONETICI').length} yönetici`}
        />
      </View>

      <SectionHeader title="Tütün hareketi" right="giriş / çıkış, kg" />
      <Card>
        {(['CHOPPED', 'LEAF'] as const).map((t, i) => {
          const max = Math.max(s[t].total_in_kg, s[t].total_out_kg, 1);
          return (
            <View key={t} style={{ marginTop: i ? 16 : 0, gap: 8 }}>
              <Text style={{ fontFamily: fonts.semibold }}>{t === 'CHOPPED' ? 'Doğranmış' : 'Yaprak'}</Text>
              <BarRow label="Giriş" value={s[t].total_in_kg} ratio={s[t].total_in_kg / max} color={c.primary} />
              <BarRow label="Çıkış" value={s[t].total_out_kg} ratio={s[t].total_out_kg / max} color={c.accent} />
            </View>
          );
        })}
      </Card>

      <SectionHeader title="Aroma stokları" right="kalan / başlangıç" />
      <Card>
        {aromas.data.length === 0 ? (
          <Text tone="muted">Tanımlı malzeme yok.</Text>
        ) : (
          aromas.data.map((a, i) => (
            <Pressable
              key={a.id}
              accessibilityRole="button"
              onPress={() => router.push({ pathname: '/aroma/[id]', params: { id: a.id } })}
              style={{ marginTop: i ? 14 : 0, gap: 6, minHeight: 44 }}
            >
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                <Text style={{ fontFamily: fonts.semibold, flex: 1 }} numberOfLines={1}>
                  {a.name}
                </Text>
                <Text variant="caption" tone="muted" style={{ fontVariant: ['tabular-nums'] }}>
                  {formatNumber(a.remaining_amount, 3)} / {formatAmount(a.initial_amount, a.unit, 3)}
                </Text>
              </View>
              <ProgressBar ratio={a.remaining_amount / a.initial_amount} level={levelOf(a.remaining_amount, a.initial_amount)} height={8} />
            </Pressable>
          ))
        )}
      </Card>
    </>
  );
}

function Tile({ label, value, foot, danger }: { label: string; value: string; foot: string; danger?: boolean }) {
  const { c } = useTheme();
  return (
    <View style={[styles.tile, { backgroundColor: c.card, borderColor: c.line }]}>
      <Text variant="caption" tone="muted" numberOfLines={1}>
        {label}
      </Text>
      <Text style={{ fontFamily: fonts.heading, fontSize: 22, fontVariant: ['tabular-nums'] }} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      <Text variant="caption" tone={danger ? 'danger' : 'muted'}>
        {foot}
      </Text>
    </View>
  );
}

function BarRow({ label, value, ratio, color }: { label: string; value: number; ratio: number; color: string }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <Text variant="caption" tone="muted" style={{ width: 44 }}>
        {label}
      </Text>
      <View style={{ flex: 1, height: 10, borderRadius: 99, backgroundColor: c.track, overflow: 'hidden' }}>
        <View style={{ width: `${Math.min(1, ratio) * 100}%`, height: '100%', borderRadius: 99, backgroundColor: color }} />
      </View>
      <Text variant="caption" style={{ minWidth: 72, textAlign: 'right', fontVariant: ['tabular-nums'], fontFamily: fonts.semibold }}>
        {formatNumber(value)}
      </Text>
    </View>
  );
}

/* ------------------------------ Personel ------------------------------ */

type RoleFilter = 'ALL' | UserRole | 'PASSIVE';

function People() {
  const { c } = useTheme();
  const users = useUsers();
  const [q, setQ] = useState('');
  const [rf, setRf] = useState<RoleFilter>('ALL');

  const list = useMemo(() => {
    const s = q.trim().toLocaleLowerCase('tr-TR');
    return (users.data ?? []).filter((u) => {
      if (rf === 'PASSIVE' ? u.is_active : rf !== 'ALL' && (u.role !== rf || !u.is_active)) return false;
      return !s || `${u.full_name} ${u.email}`.toLocaleLowerCase('tr-TR').includes(s);
    });
  }, [users.data, q, rf]);

  return (
    <>
      <View>
        <TextField
          value={q}
          onChangeText={setQ}
          placeholder="Ad, soyad veya e-posta ara"
          autoCapitalize="none"
          autoCorrect={false}
          style={{ paddingLeft: 30 }}
        />
        <View pointerEvents="none" style={{ position: 'absolute', left: 14, top: 17 }}>
          <Search size={20} color={c.muted} />
        </View>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginVertical: 12 }}>
        {(
          [
            ['ALL', 'Tümü'],
            ['PERSONEL', 'Personel'],
            ['YONETICI', 'Yönetici'],
            ['PASSIVE', 'Pasif'],
          ] as const
        ).map(([k, l]) => (
          <Chip key={k} label={l} selected={rf === k} onPress={() => setRf(k)} />
        ))}
      </View>

      {users.isPending ? (
        <Loading />
      ) : users.isError && !users.data ? (
        <ErrorState message={toUserMessage(users.error)} onRetry={() => void users.refetch()} />
      ) : list.length === 0 ? (
        <Card>
          <EmptyState icon={Users} title="Kullanıcı bulunamadı" text="Aramayı veya filtreyi değiştirin." />
        </Card>
      ) : (
        <Card style={{ paddingVertical: 4 }}>
          {list.map((u, i) => (
            <Pressable
              key={u.id}
              accessibilityRole="button"
              accessibilityLabel={`${u.full_name}, ${u.email}, ${u.role === 'YONETICI' ? 'Yönetici' : 'Personel'}${u.is_active ? '' : ', pasif'}. Düzenlemek için dokunun.`}
              onPress={() => router.push({ pathname: '/users/edit', params: { id: u.id } })}
              style={({ pressed }) => [
                styles.userRow,
                { borderTopWidth: i ? StyleSheet.hairlineWidth : 0, borderTopColor: c.line, opacity: pressed ? 0.6 : u.is_active ? 1 : 0.55 },
              ]}
            >
              <Avatar name={u.full_name} admin={u.role === 'YONETICI'} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: fonts.semibold, fontSize: 15 }} numberOfLines={1}>
                  {u.full_name}
                </Text>
                <Text variant="caption" tone="muted" numberOfLines={1}>
                  {u.email}
                </Text>
              </View>
              {u.is_active ? (
                <Badge label={u.role === 'YONETICI' ? 'Yönetici' : 'Personel'} tone={u.role === 'YONETICI' ? 'primary' : 'accent'} />
              ) : (
                <Badge label="Pasif" tone="muted" />
              )}
            </Pressable>
          ))}
        </Card>
      )}
    </>
  );
}

/* ------------------------------- Geçmiş ------------------------------- */

function HistoryList() {
  const [filter, setFilter] = useState<ActivityFilter>('ALL');
  const feed = useActivityFeed(filter);
  const items = useMemo(() => feed.data?.pages.flat() ?? [], [feed.data]);
  const sigs = useSignatureUrls(items.map((i) => i.signature_path));

  return (
    <>
      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
        {(
          [
            ['ALL', 'Tümü'],
            ['TOBACCO', 'Tütün'],
            ['AROMA', 'Aroma'],
          ] as const
        ).map(([k, l]) => (
          <Chip key={k} label={l} selected={filter === k} onPress={() => setFilter(k)} />
        ))}
      </View>
      <SectionHeader title="İmzalı işlem geçmişi" right={items.length ? `${items.length}${feed.hasNextPage ? '+' : ''} kayıt` : undefined} />
      {feed.isPending ? (
        <Loading />
      ) : feed.isError && !feed.data ? (
        <ErrorState message={toUserMessage(feed.error)} onRetry={() => void feed.refetch()} />
      ) : items.length === 0 ? (
        <Card>
          <EmptyState icon={History} title="Kayıt yok" />
        </Card>
      ) : (
        <>
          <Card style={{ paddingVertical: 4 }}>
            {items.map((r, i) => (
              <ActivityRow key={r.id} item={r} first={i === 0} signatureUrl={sigs.data?.[r.signature_path]} />
            ))}
          </Card>
          {feed.hasNextPage ? (
            <Button
              title="Daha fazla göster"
              variant="soft"
              onPress={() => void feed.fetchNextPage()}
              loading={feed.isFetchingNextPage}
              style={{ marginTop: 12 }}
            />
          ) : null}
          <Text variant="caption" tone="muted" style={{ textAlign: 'center', marginTop: 12 }}>
            İmzayı büyük görmek için bir kayda dokunun.
          </Text>
        </>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tile: { flexBasis: '47%', flexGrow: 1, borderRadius: 18, borderWidth: 1, padding: 14, gap: 2 },
  userRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, minHeight: 64 },
});
