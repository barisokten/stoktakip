import { router } from 'expo-router';
import { ArrowRight, History, TriangleAlert } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import { ActivityRow } from '@/components/ActivityRow';
import { FlaskArt, LeafArt } from '@/components/illustrations';
import { Card, EmptyState, ErrorState, levelOf, Loading, Screen, SectionHeader, Text, TopBar } from '@/components/ui';
import { useAromas, useRecentActivity, useTobaccoStock } from '@/features/api';
import { useAuth } from '@/features/auth/AuthProvider';
import { useOutbox } from '@/features/offline/OutboxProvider';
import { applyPendingToAromas, pendingTobaccoDelta, toPendingActivity } from '@/features/offline/pending';
import { toUserMessage } from '@/lib/errors';
import { firstName, formatLongDate, formatNumber } from '@/lib/format';
import { useSignatureUrls } from '@/lib/signatures';
import { fonts, useTheme } from '@/theme';

export default function HomeScreen() {
  const { c } = useTheme();
  const { profile } = useAuth();
  const stock = useTobaccoStock();
  const aromas = useAromas();
  const recent = useRecentActivity(6);
  const sigs = useSignatureUrls((recent.data ?? []).map((r) => r.signature_path));
  const { items: queued } = useOutbox();
  const pendingRows = queued.map(toPendingActivity).reverse();
  const aromaView = applyPendingToAromas(aromas.data ?? [], queued);

  const totalKg = stock.data
    ? stock.data.CHOPPED.net_kg + stock.data.LEAF.net_kg + pendingTobaccoDelta(queued, 'CHOPPED') + pendingTobaccoDelta(queued, 'LEAF')
    : null;
  const critical = aromaView.filter((a) => levelOf(a.remaining_amount, a.initial_amount) === 'critical');
  const refreshing = stock.isRefetching || aromas.isRefetching || recent.isRefetching;

  return (
    <Screen
      header={<TopBar title={`Merhaba, ${firstName(profile?.full_name)}`} subtitle={formatLongDate(new Date())} />}
      refreshing={refreshing}
      onRefresh={() => {
        void stock.refetch();
        void aromas.refetch();
        void recent.refetch();
      }}
      contentStyle={{ paddingTop: 4 }}
    >
      <View style={{ gap: 14 }}>
        <ModuleCard
          kind="tobacco"
          index="1. Modül"
          title="Tütün"
          metricLabel="Depodaki net stok"
          metric={totalKg == null ? '—' : `${formatNumber(totalKg)} kg`}
          cta="Giriş / çıkış kaydet"
          onPress={() => router.navigate('/tobacco')}
        />
        <ModuleCard
          kind="aroma"
          index="2. Modül"
          title="Aroma"
          metricLabel="Takip edilen malzeme"
          metric={aromas.data ? `${aromaView.length} kalem` : '—'}
          cta="Harcama gir"
          onPress={() => router.navigate('/aroma')}
        />
      </View>

      {critical.length ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => router.navigate('/aroma')}
          style={[styles.alert, { backgroundColor: c.dangerSoft }]}
        >
          <TriangleAlert size={20} color={c.danger} />
          <Text style={{ flex: 1, color: c.danger, fontFamily: fonts.semibold, fontSize: 14 }}>
            {critical.map((a) => a.name).join(', ')} kritik seviyede (%20 altı).
          </Text>
        </Pressable>
      ) : null}

      <SectionHeader title="Son hareketler" right="Tümü imzalı" />
      {pendingRows.length ? (
        <Card style={{ paddingVertical: 4, marginBottom: 12 }}>
          {pendingRows.map((p, i) => (
            <ActivityRow key={p.id} item={p} first={i === 0} />
          ))}
        </Card>
      ) : null}
      {recent.isPending ? (
        <Loading />
      ) : recent.isError && !recent.data ? (
        <ErrorState message={toUserMessage(recent.error)} onRetry={() => void recent.refetch()} />
      ) : recent.data.length === 0 ? (
        <Card>
          <EmptyState icon={History} title="Henüz hareket yok" text="İlk tütün girişi veya aroma tanımı burada görünecek." />
        </Card>
      ) : (
        <Card style={{ paddingVertical: 4 }}>
          {recent.data.map((r, i) => (
            <ActivityRow key={r.id} item={r} first={i === 0} signatureUrl={sigs.data?.[r.signature_path]} />
          ))}
        </Card>
      )}
    </Screen>
  );
}

function ModuleCard(props: {
  kind: 'tobacco' | 'aroma';
  index: string;
  title: string;
  metricLabel: string;
  metric: string;
  cta: string;
  onPress: () => void;
}) {
  const tobacco = props.kind === 'tobacco';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${props.title}. ${props.metricLabel}: ${props.metric}. ${props.cta}.`}
      onPress={props.onPress}
      style={({ pressed }) => [
        styles.mod,
        { backgroundColor: tobacco ? '#1B4332' : '#9C6644', transform: [{ scale: pressed ? 0.985 : 1 }] },
      ]}
    >
      <View style={styles.art} pointerEvents="none">
        {tobacco ? <LeafArt size={150} /> : <FlaskArt size={150} />}
      </View>
      <View>
        <Text style={styles.k}>{props.index}</Text>
        <Text variant="display" style={{ color: '#FFFFFF', fontSize: 28 }}>
          {props.title}
        </Text>
      </View>
      <View style={{ gap: 2 }}>
        <Text style={styles.k}>{props.metricLabel}</Text>
        <Text style={{ color: '#FFFFFF', fontFamily: fonts.heading, fontSize: 24, fontVariant: ['tabular-nums'] }}>
          {props.metric}
        </Text>
        <View style={styles.go}>
          <Text style={{ color: '#FFFFFF', fontFamily: fonts.bold, fontSize: 14 }}>{props.cta}</Text>
          <ArrowRight size={16} color="#FFFFFF" />
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  mod: {
    borderRadius: 24, padding: 20, minHeight: 176, overflow: 'hidden', justifyContent: 'space-between',
    shadowColor: '#1B4332', shadowOpacity: 0.18, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 3,
  },
  art: { position: 'absolute', right: -8, top: 6 },
  k: { color: 'rgba(255,255,255,0.85)', fontFamily: fonts.semibold, fontSize: 13 },
  go: {
    marginTop: 10, flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start',
    backgroundColor: 'rgba(255,255,255,0.16)', borderRadius: 99, paddingHorizontal: 14, paddingVertical: 9,
  },
  alert: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 16, marginTop: 14, minHeight: 52 },
});
