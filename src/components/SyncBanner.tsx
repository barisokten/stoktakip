import { router } from 'expo-router';
import { ChevronRight, CloudOff, RefreshCw, TriangleAlert } from 'lucide-react-native';
import { ActivityIndicator, Pressable, StyleSheet } from 'react-native';

import { useOutbox } from '@/features/offline/OutboxProvider';
import { fonts, useTheme } from '@/theme';
import { Text } from './ui';

/**
 * Bağlantı ve kuyruk durumu: çevrimdışıyken, bekleyen ya da gönderilemeyen kayıt varken görünür.
 * Dokununca "Bekleyen kayıtlar" ekranı açılır.
 */
export function SyncBanner() {
  const { c } = useTheme();
  const { online, pending, failed, syncing } = useOutbox();

  let tone: 'warn' | 'error' | 'info' | null = null;
  let text = '';
  if (failed.length) {
    tone = 'error';
    text = `${failed.length} kayıt gönderilemedi. İncelemek için dokunun.`;
  } else if (!online) {
    tone = 'warn';
    text = pending.length
      ? `Çevrimdışı · ${pending.length} kayıt telefonda bekliyor, bağlantı gelince gönderilecek.`
      : 'Çevrimdışı · Yeni kayıtlar telefonda saklanır.';
  } else if (pending.length) {
    tone = 'info';
    text = syncing ? `${pending.length} kayıt gönderiliyor…` : `${pending.length} kayıt gönderilmeyi bekliyor.`;
  }
  if (!tone) return null;

  const [bg, fg] = tone === 'error' ? [c.dangerSoft, c.danger] : tone === 'warn' ? [c.accentSoft, c.accent] : [c.primarySoft, c.primaryText];
  const Icon = tone === 'error' ? TriangleAlert : tone === 'warn' ? CloudOff : RefreshCw;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLiveRegion="polite"
      accessibilityLabel={text}
      onPress={() => router.push('/outbox')}
      style={({ pressed }) => [styles.bar, { backgroundColor: bg, opacity: pressed ? 0.8 : 1 }]}
    >
      {tone === 'info' && syncing ? <ActivityIndicator size="small" color={fg} /> : <Icon size={18} color={fg} />}
      <Text style={{ flex: 1, color: fg, fontFamily: fonts.semibold, fontSize: 13 }}>{text}</Text>
      <ChevronRight size={18} color={fg} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: 10, marginHorizontal: 16, marginBottom: 8, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 12, minHeight: 44 },
});
