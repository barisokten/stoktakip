import { Image } from 'expo-image';
import { router } from 'expo-router';
import { ArrowDownToLine, ArrowUpFromLine, FlaskConical, PackagePlus, Sparkles } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import type { ActivityItem } from '@/lib/database.types';
import { formatAmount, formatDateTimeShort } from '@/lib/format';
import { fonts, useTheme } from '@/theme';
import { IconBox, Text } from './ui';

export function describeActivity(a: Pick<ActivityItem, 'kind' | 'action'>) {
  if (a.kind === 'TOBACCO') {
    return a.action === 'OUT'
      ? { label: 'Giden ürün', sign: '−', icon: ArrowUpFromLine, tone: 'accent' as const }
      : { label: 'Stok girişi', sign: '+', icon: ArrowDownToLine, tone: 'primary' as const };
  }
  if (a.action === 'USED') return { label: 'Harcama', sign: '−', icon: FlaskConical, tone: 'accent' as const };
  if (a.action === 'RESTOCKED') return { label: 'Stok eklendi', sign: '+', icon: PackagePlus, tone: 'primary' as const };
  return { label: 'Tanımlandı', sign: '+', icon: Sparkles, tone: 'primary' as const };
}

export function SignatureThumb({ url, size = 'sm' }: { url?: string; size?: 'sm' | 'lg' }) {
  const lg = size === 'lg';
  return (
    <View style={[styles.thumb, lg && styles.thumbLg]} accessibilityLabel="Dijital imza" accessibilityRole="image">
      {url ? <Image source={{ uri: url }} style={StyleSheet.absoluteFill} contentFit="contain" transition={150} /> : null}
    </View>
  );
}

export function ActivityRow({ item, signatureUrl, first }: { item: ActivityItem; signatureUrl?: string; first?: boolean }) {
  const { c } = useTheme();
  const d = describeActivity(item);
  const decimals = item.kind === 'AROMA' ? 3 : 2;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${item.subject}, ${d.label}, ${formatAmount(item.amount, item.unit, decimals)}, ${item.actor_name}, ${formatDateTimeShort(item.occurred_at)}. Ayrıntı için dokunun.`}
      onPress={() => router.push({ pathname: '/activity/[id]', params: { id: item.id } })}
      style={({ pressed }) => [
        styles.row,
        { borderTopColor: c.line, borderTopWidth: first ? 0 : StyleSheet.hairlineWidth, opacity: pressed ? 0.6 : 1 },
      ]}
    >
      <IconBox icon={d.icon} tone={d.tone} size={42} />
      <View style={{ flex: 1 }}>
        <Text style={{ fontFamily: fonts.semibold, fontSize: 15 }} numberOfLines={1}>
          {item.subject}
        </Text>
        <Text variant="caption" tone="muted" numberOfLines={1}>
          {item.actor_name} · {formatDateTimeShort(item.occurred_at)}
        </Text>
      </View>
      <View style={{ alignItems: 'flex-end', gap: 4 }}>
        <Text
          variant="number"
          style={{ fontSize: 15, color: d.sign === '−' ? c.accent : c.primaryText }}
          numberOfLines={1}
        >
          {d.sign}
          {formatAmount(item.amount, item.unit, decimals)}
        </Text>
        <SignatureThumb url={signatureUrl} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, minHeight: 64 },
  thumb: { width: 64, height: 26, borderRadius: 6, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E4E8E6', overflow: 'hidden' },
  thumbLg: { width: '100%', height: 170, borderRadius: 16 },
});
