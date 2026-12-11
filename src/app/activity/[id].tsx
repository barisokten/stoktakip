import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { describeActivity, SignatureThumb } from '@/components/ActivityRow';
import { Badge, Card, ErrorState, Loading, Screen, SectionHeader, Text } from '@/components/ui';
import { fetchActivityItem, useUsers } from '@/features/api';
import { toUserMessage } from '@/lib/errors';
import { formatAmount, formatDateTime } from '@/lib/format';
import { useSignatureUrls } from '@/lib/signatures';
import { fonts, useTheme } from '@/theme';

export default function ActivityDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useQuery({ queryKey: ['activity-item', id], queryFn: () => fetchActivityItem(id) });
  const users = useUsers();
  const sig = useSignatureUrls([q.data?.signature_path]);

  if (q.isPending) return <Loading />;
  if (q.isError || !q.data) {
    return (
      <View style={{ padding: 16 }}>
        <ErrorState message={q.isError && !q.data ? toUserMessage(q.error) : 'Kayıt bulunamadı.'} onRetry={() => void q.refetch()} />
      </View>
    );
  }
  const a = q.data;
  const d = describeActivity(a);
  const decimals = a.kind === 'AROMA' ? 3 : 2;
  const creator = users.data?.find((u) => u.id === a.created_by)?.full_name;

  const rows: [string, string][] = [
    [a.kind === 'TOBACCO' ? 'Tütün türü' : 'Malzeme', a.subject],
    ['Miktar', `${d.sign}${formatAmount(a.amount, a.unit, decimals)}`],
    ...(a.remaining_after != null ? ([['İşlem sonrası kalan', formatAmount(a.remaining_after, a.unit, decimals)]] as [string, string][]) : []),
    ['İşlem tarihi ve saati', formatDateTime(a.occurred_at)],
    [a.kind === 'TOBACCO' && a.action === 'IN' ? 'Teslim alan' : 'İşlemi yapan', a.actor_name],
    ['Kaydı giren hesap', creator ?? '—'],
    ['Sisteme kayıt zamanı', formatDateTime(a.created_at)],
  ];

  return (
    <Screen>
      <View style={{ flexDirection: 'row', gap: 8, marginBottom: 14 }}>
        <Badge label={a.kind === 'TOBACCO' ? 'Tütün' : 'Aroma'} tone="muted" />
        <Badge label={d.label} tone={d.tone === 'accent' ? 'accent' : 'primary'} />
      </View>
      <Card style={{ paddingVertical: 4 }}>
        {rows.map(([k, v], i) => (
          <Row key={k} label={k} value={v} first={i === 0} />
        ))}
      </Card>
      <SectionHeader title="Dijital imza" />
      <SignatureThumb url={sig.data?.[a.signature_path]} size="lg" />
      <Text variant="caption" tone="muted" style={{ marginTop: 10 }}>
        Denetim kayıtları değiştirilemez ve silinemez.
      </Text>
    </Screen>
  );
}

function Row({ label, value, first }: { label: string; value: string; first: boolean }) {
  const { c } = useTheme();
  return (
    <View style={[styles.row, { borderTopWidth: first ? 0 : StyleSheet.hairlineWidth, borderTopColor: c.line }]}>
      <Text variant="caption" tone="muted">
        {label}
      </Text>
      <Text style={{ fontFamily: fonts.semibold, fontSize: 16, fontVariant: ['tabular-nums'] }}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({ row: { paddingVertical: 12, gap: 2 } });
