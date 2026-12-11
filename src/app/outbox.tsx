import { CloudUpload, Inbox, RotateCcw, Trash2 } from 'lucide-react-native';
import { Alert, Platform, StyleSheet, View } from 'react-native';

import { SignatureThumb } from '@/components/ActivityRow';
import { useToast } from '@/components/Toast';
import { Badge, Button, Card, EmptyState, Screen, Text } from '@/components/ui';
import { useOutbox } from '@/features/offline/OutboxProvider';
import type { OutboxItem } from '@/features/offline/outbox';
import { describeOutboxKind } from '@/features/offline/pending';
import { signatureDisplayUri } from '@/features/offline/signatureStore';
import { formatAmount, formatDateTime } from '@/lib/format';
import { fonts, useTheme } from '@/theme';

const amountOf = (i: OutboxItem) =>
  i.kind === 'TOBACCO' ? formatAmount(i.amountKg, 'KG') : formatAmount(i.amount, i.unit, 3);
const subjectOf = (i: OutboxItem) => (i.kind === 'TOBACCO' ? '' : i.kind === 'AROMA_CREATE' ? i.name : i.aromaName);

export default function OutboxScreen() {
  const { c } = useTheme();
  const toast = useToast();
  const { items, online, syncing, syncNow, retry, remove } = useOutbox();

  const confirmRemove = (i: OutboxItem) => {
    const msg = 'Bu kayıt sunucuya hiç gönderilmeden silinecek. Bu işlem geri alınamaz.';
    if (Platform.OS === 'web') {
      if (window.confirm(msg)) void remove(i.id);
      return;
    }
    Alert.alert('Kaydı sil', msg, [
      { text: 'Vazgeç', style: 'cancel' },
      { text: 'Sil', style: 'destructive', onPress: () => void remove(i.id) },
    ]);
  };

  return (
    <Screen>
      <Text tone="muted" style={{ marginBottom: 16 }}>
        Bağlantı yokken girilen kayıtlar bu telefonda saklanır ve bağlantı gelince girildikleri sırayla otomatik gönderilir.
        Aynı kayıt iki kez oluşmaz.
      </Text>

      {items.length === 0 ? (
        <Card>
          <EmptyState icon={Inbox} title="Bekleyen kayıt yok" text="Tüm kayıtlarınız sunucuya ulaştı." />
        </Card>
      ) : (
        <>
          <Button
            title={online ? 'Şimdi gönder' : 'Bağlantı bekleniyor'}
            icon={CloudUpload}
            onPress={async () => {
              await syncNow();
              toast.success('Gönderim denendi.');
            }}
            loading={syncing}
            disabled={!online}
            style={{ marginBottom: 16 }}
          />
          <View style={{ gap: 12 }}>
            {items.map((i) => (
              <Card key={i.id}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8, alignItems: 'flex-start' }}>
                  <View style={{ flex: 1 }}>
                    <Text variant="caption" tone="muted">
                      {describeOutboxKind(i)}
                    </Text>
                    <Text style={{ fontFamily: fonts.heading, fontSize: 18 }}>
                      {subjectOf(i) ? `${subjectOf(i)} · ` : ''}
                      {amountOf(i)}
                    </Text>
                  </View>
                  <Badge label={i.status === 'failed' ? 'Gönderilemedi' : 'Bekliyor'} tone={i.status === 'failed' ? 'danger' : 'accent'} />
                </View>
                <Text variant="caption" tone="muted" style={{ marginTop: 6 }}>
                  {i.personName} · {formatDateTime(i.date)}
                </Text>
                {i.lastError ? (
                  <Text variant="caption" tone={i.status === 'failed' ? 'danger' : 'muted'} style={[styles.err, { borderColor: c.line }]}>
                    {i.status === 'failed' ? i.lastError : `Son deneme: ${i.lastError}`}
                  </Text>
                ) : null}
                <View style={{ marginTop: 10 }}>
                  <SignatureThumb url={signatureDisplayUri(i.signatureRef)} />
                </View>
                {i.status === 'failed' ? (
                  <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
                    <Button title="Tekrar dene" icon={RotateCcw} variant="soft" size="md" style={{ flex: 1 }} onPress={async () => {
                      await retry(i.id);
                      await syncNow();
                    }} />
                    <Button title="Sil" icon={Trash2} variant="dangerSoft" size="md" style={{ flex: 1 }} onPress={() => confirmRemove(i)} />
                  </View>
                ) : null}
              </Card>
            ))}
          </View>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  err: { marginTop: 8, paddingTop: 8, borderTopWidth: StyleSheet.hairlineWidth },
});
