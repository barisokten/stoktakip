import { Clock } from 'lucide-react-native';
import { Pressable, View } from 'react-native';

import { fonts, radius, useTheme } from '@/theme';
import { Text } from './ui';
import type { EventTime } from './useEventTime';

const p2 = (n: number) => String(n).padStart(2, '0');
const toLocalInput = (d: Date) =>
  `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}T${p2(d.getHours())}:${p2(d.getMinutes())}`;

/** Web (tarayıcıdan yönetim) için yerel tarih-saat alanı. */
export function DateTimeField({ time }: { time: EventTime }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: 'row', gap: 8 }}>
      <input
        type="datetime-local"
        aria-label="İşlem tarihi ve saati"
        value={toLocalInput(time.value)}
        max={toLocalInput(new Date())}
        onChange={(e) => {
          const d = new Date(e.currentTarget.value);
          if (!Number.isNaN(d.getTime())) time.set(d > new Date() ? new Date() : d);
        }}
        style={{
          flex: 1,
          minHeight: 56,
          borderRadius: radius.md,
          border: `1.5px solid ${c.line}`,
          background: c.field,
          color: c.ink,
          padding: '0 14px',
          fontSize: 16,
          fontFamily: fonts.semibold,
          colorScheme: 'light dark',
        }}
      />
      {time.edited ? (
        <Pressable
          accessibilityRole="button"
          onPress={time.reset}
          style={{ minHeight: 56, borderRadius: radius.md, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: c.primarySoft }}
        >
          <Clock size={18} color={c.primaryText} />
          <Text style={{ fontFamily: fonts.bold, fontSize: 14, color: c.primaryText }}>Şimdi</Text>
        </Pressable>
      ) : null}
    </View>
  );
}
