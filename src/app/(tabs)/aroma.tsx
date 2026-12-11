import { router } from 'expo-router';
import { Archive, FlaskConical, Plus, Search } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';

import {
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
  Text,
  TextField,
  TopBar,
  type Level,
} from '@/components/ui';
import { useAromas } from '@/features/api';
import { useOutbox } from '@/features/offline/OutboxProvider';
import { applyPendingToAromas } from '@/features/offline/pending';
import { useAuth } from '@/features/auth/AuthProvider';
import type { Aroma } from '@/lib/database.types';
import { toUserMessage } from '@/lib/errors';
import { formatAmount } from '@/lib/format';
import { fonts, useTheme } from '@/theme';

const LEVEL_BADGE: Record<Level, [string, 'primary' | 'accent' | 'danger']> = {
  ok: ['Yeterli', 'primary'],
  low: ['Azalıyor', 'accent'],
  critical: ['Kritik', 'danger'],
};

export default function AromaScreen() {
  const { c } = useTheme();
  const { isAdmin } = useAuth();
  const [showArchived, setShowArchived] = useState(false);
  const [q, setQ] = useState('');
  const aromas = useAromas(showArchived);
  const { items: queued } = useOutbox();

  const items = useMemo(() => {
    const s = q.trim().toLocaleLowerCase('tr-TR');
    const list = applyPendingToAromas(aromas.data ?? [], queued).filter((a) => !s || a.name.toLocaleLowerCase('tr-TR').includes(s));
    // önce kritik olanlar
    const rank = { critical: 0, low: 1, ok: 2 } as const;
    return [...list].sort(
      (a, b) =>
        Number(a.is_archived) - Number(b.is_archived) ||
        rank[levelOf(a.remaining_amount, a.initial_amount)] - rank[levelOf(b.remaining_amount, b.initial_amount)] ||
        a.name.localeCompare(b.name, 'tr'),
    );
  }, [aromas.data, queued, q]);

  return (
    <Screen
      header={
        <TopBar
          title="Aroma"
          subtitle="Kimyasal, aroma ve ilaç stoğu"
          right={<IconButton icon={Plus} tone="primary" label="Yeni ilaç veya aroma tanımla" onPress={() => router.push('/aroma/new')} />}
        />
      }
      refreshing={aromas.isRefetching}
      onRefresh={() => void aromas.refetch()}
      contentStyle={{ paddingTop: 4 }}
    >
      {(aromas.data?.length ?? 0) > 5 || q ? (
        <View style={{ marginBottom: 12 }}>
          <TextField value={q} onChangeText={setQ} placeholder="Malzeme ara" style={{ paddingLeft: 30 }} returnKeyType="search" />
          <View pointerEvents="none" style={{ position: 'absolute', left: 14, top: 17 }}>
            <Search size={20} color={c.muted} />
          </View>
        </View>
      ) : null}
      {isAdmin ? (
        <View style={{ flexDirection: 'row', marginBottom: 12 }}>
          <Chip icon={Archive} label="Arşivdekileri göster" selected={showArchived} onPress={() => setShowArchived((v) => !v)} />
        </View>
      ) : null}

      {aromas.isPending && !items.length ? (
        <Loading />
      ) : aromas.isError && !aromas.data ? (
        <ErrorState message={toUserMessage(aromas.error)} onRetry={() => void aromas.refetch()} />
      ) : items.length === 0 ? (
        <Card>
          <EmptyState
            icon={FlaskConical}
            title={q ? 'Eşleşen malzeme yok' : 'Henüz tanımlı malzeme yok'}
            text={q ? undefined : 'İlaç veya aromayı başlangıç miktarıyla tanımlayın; harcamalar buradan düşülür.'}
            action={
              q ? undefined : (
                <Button title="Yeni tanımla" icon={Plus} size="md" full={false} onPress={() => router.push('/aroma/new')} style={{ marginTop: 8 }} />
              )
            }
          />
        </Card>
      ) : (
        <View style={{ gap: 12 }}>
          {items.map((a) => (
            <AromaCard key={a.id} aroma={a} />
          ))}
          <Text variant="caption" tone="muted" style={{ textAlign: 'center', marginTop: 4 }}>
            Harcama veya stok eklemek için bir karta dokunun.
          </Text>
        </View>
      )}
    </Screen>
  );
}

function AromaCard({ aroma: a }: { aroma: Aroma & { pendingCount?: number } }) {
  const { c } = useTheme();
  const ratio = a.initial_amount > 0 ? a.remaining_amount / a.initial_amount : 0;
  const level = levelOf(a.remaining_amount, a.initial_amount);
  const [label, tone] = a.is_archived ? (['Arşivde', 'muted'] as const) : LEVEL_BADGE[level];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${a.name}. Kalan ${formatAmount(a.remaining_amount, a.unit, 3)}, başlangıç ${formatAmount(a.initial_amount, a.unit, 3)}. ${label}.`}
      onPress={() => router.push({ pathname: '/aroma/[id]', params: { id: a.id } })}
      style={({ pressed }) => ({ opacity: pressed ? 0.85 : a.is_archived ? 0.6 : 1 })}
    >
      <Card>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10, alignItems: 'flex-start' }}>
          <Text variant="heading" style={{ flex: 1 }} numberOfLines={2}>
            {a.name}
          </Text>
          <Badge label={label} tone={tone} />
        </View>
        <View style={{ marginVertical: 12 }}>
          <ProgressBar ratio={ratio} level={level} />
        </View>
        {a.pendingCount ? (
          <Text variant="caption" tone="accent" style={{ marginTop: -4, marginBottom: 8 }}>
            {a.pendingCount} işlem gönderilmeyi bekliyor; miktar bunlar dahil gösteriliyor.
          </Text>
        ) : null}
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
          <Text variant="caption" tone="muted">
            Kalan{' '}
            <Text style={{ fontFamily: fonts.bold, fontSize: 17, color: c.ink, fontVariant: ['tabular-nums'] }}>
              {formatAmount(a.remaining_amount, a.unit, 3)}
            </Text>
          </Text>
          <Text variant="caption" tone="muted" style={{ fontVariant: ['tabular-nums'] }}>
            {formatAmount(a.initial_amount, a.unit, 3)} · %{Math.round(ratio * 100)}
          </Text>
        </View>
      </Card>
    </Pressable>
  );
}
