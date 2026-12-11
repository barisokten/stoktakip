import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { CalendarClock, Clock } from 'lucide-react-native';
import { useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { formatDateTime } from '@/lib/format';
import { fonts, radius, useTheme } from '@/theme';
import type { EventTime } from './useEventTime';
import { Button, Text } from './ui';

export function DateTimeField({ time }: { time: EventTime }) {
  const { c, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const [iosOpen, setIosOpen] = useState(false);
  const [draft, setDraft] = useState(time.value);
  const now = new Date();

  const open = () => {
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({
        value: time.value,
        mode: 'date',
        maximumDate: now,
        onChange: (e, d) => {
          if (e.type !== 'set' || !d) return;
          DateTimePickerAndroid.open({
            value: d,
            mode: 'time',
            is24Hour: true,
            onChange: (e2, t) => {
              if (e2.type !== 'set' || !t) return;
              const next = new Date(d);
              next.setHours(t.getHours(), t.getMinutes(), 0, 0);
              time.set(next > new Date() ? new Date() : next);
            },
          });
        },
      });
    } else {
      setDraft(time.value);
      setIosOpen(true);
    }
  };

  return (
    <View style={{ flexDirection: 'row', gap: 8 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Tarih ve saat: ${formatDateTime(time.value)}. Değiştirmek için dokunun.`}
        onPress={open}
        style={({ pressed }) => [
          styles.field,
          { backgroundColor: c.field, borderColor: c.line, opacity: pressed ? 0.8 : 1 },
        ]}
      >
        <CalendarClock size={20} color={c.muted} />
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: fonts.semibold, fontSize: 16, fontVariant: ['tabular-nums'] }} numberOfLines={1}>
            {time.edited ? formatDateTime(time.value) : 'Şimdi (kayıt anı)'}
          </Text>
          {!time.edited ? (
            <Text variant="caption" tone="muted">
              Sistem saati otomatik kullanılır
            </Text>
          ) : null}
        </View>
      </Pressable>
      {time.edited ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Şimdiki zamanı kullan"
          onPress={time.reset}
          style={({ pressed }) => [styles.now, { backgroundColor: c.primarySoft, opacity: pressed ? 0.7 : 1 }]}
        >
          <Clock size={18} color={c.primaryText} />
          <Text style={{ fontFamily: fonts.bold, fontSize: 14, color: c.primaryText }}>Şimdi</Text>
        </Pressable>
      ) : null}

      {Platform.OS === 'ios' ? (
        <Modal visible={iosOpen} transparent animationType="slide" onRequestClose={() => setIosOpen(false)}>
          <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: c.overlay }]} onPress={() => setIosOpen(false)} />
          <View style={[styles.sheet, { backgroundColor: c.bg, paddingBottom: insets.bottom + 16 }]}>
            <Text variant="heading" style={{ marginBottom: 8 }}>
              İşlem tarihi ve saati
            </Text>
            <DateTimePicker
              value={draft}
              mode="datetime"
              display="inline"
              maximumDate={now}
              locale="tr-TR"
              themeVariant={isDark ? 'dark' : 'light'}
              accentColor={c.accent}
              onChange={(_e, d) => d && setDraft(d)}
            />
            <Button
              title="Tamam"
              onPress={() => {
                time.set(draft > new Date() ? new Date() : draft);
                setIosOpen(false);
              }}
            />
          </View>
        </Modal>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: {
    flex: 1, minHeight: 56, borderRadius: radius.md, borderWidth: 1.5, paddingHorizontal: 14,
    flexDirection: 'row', alignItems: 'center', gap: 10,
  },
  now: { minHeight: 56, borderRadius: radius.md, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 6 },
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, borderTopLeftRadius: 26, borderTopRightRadius: 26, padding: 18, gap: 8 },
});
