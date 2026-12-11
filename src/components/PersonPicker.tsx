import { Check, ChevronDown, Search, UserRound } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { FlatList, Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { fonts, radius, useTheme } from '@/theme';
import { Button, Text, TextField } from './ui';

/** Ad soyad seçici: varsayılan giriş yapan kişi; listeden seçilebilir ya da listede olmayan bir ad yazılabilir. */
export function PersonPicker({
  value,
  onChange,
  names,
  label = 'Kişi seçin',
}: {
  value: string;
  onChange: (name: string) => void;
  names: string[];
  label?: string;
}) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');

  const filtered = useMemo(() => {
    const s = q.trim().toLocaleLowerCase('tr-TR');
    return s ? names.filter((n) => n.toLocaleLowerCase('tr-TR').includes(s)) : names;
  }, [names, q]);
  const typed = q.trim().replace(/\s+/g, ' ');
  const canUseTyped = typed.split(' ').length >= 2 && !names.some((n) => n.toLocaleLowerCase('tr-TR') === typed.toLocaleLowerCase('tr-TR'));

  const pick = (n: string) => {
    onChange(n);
    setOpen(false);
    setQ('');
  };

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${value}`}
        onPress={() => setOpen(true)}
        style={({ pressed }) => [styles.field, { backgroundColor: c.field, borderColor: c.line, opacity: pressed ? 0.8 : 1 }]}
      >
        <UserRound size={20} color={c.muted} />
        <Text style={{ flex: 1, fontFamily: fonts.semibold, fontSize: 16 }} numberOfLines={1}>
          {value}
        </Text>
        <ChevronDown size={20} color={c.muted} />
      </Pressable>

      <Modal visible={open} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setOpen(false)}>
        <View style={{ flex: 1, backgroundColor: c.bg, padding: 16, paddingBottom: insets.bottom + 8 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 12 }}>
            <Text variant="title" style={{ flex: 1 }}>
              {label}
            </Text>
            <Button title="Kapat" variant="soft" size="md" full={false} onPress={() => setOpen(false)} />
          </View>
          <View>
            <TextField
              value={q}
              onChangeText={setQ}
              placeholder="Ad soyad ara veya yaz"
              autoCorrect={false}
              autoCapitalize="words"
              returnKeyType="done"
              style={{ paddingLeft: 30 }}
            />
            <View pointerEvents="none" style={{ position: 'absolute', left: 14, top: 17 }}>
              <Search size={20} color={c.muted} />
            </View>
          </View>
          <FlatList
            style={{ marginTop: 8 }}
            keyboardShouldPersistTaps="handled"
            data={filtered}
            keyExtractor={(n) => n}
            ListHeaderComponent={
              canUseTyped ? (
                <Pressable onPress={() => pick(typed)} style={[styles.row, { borderColor: c.line }]}>
                  <Text style={{ flex: 1, fontFamily: fonts.semibold }} tone="accent">
                    “{typed}” adını kullan
                  </Text>
                </Pressable>
              ) : undefined
            }
            renderItem={({ item }) => (
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: item === value }}
                onPress={() => pick(item)}
                style={({ pressed }) => [styles.row, { borderColor: c.line, opacity: pressed ? 0.6 : 1 }]}
              >
                <Text style={{ flex: 1, fontSize: 16 }}>{item}</Text>
                {item === value ? <Check size={20} color={c.primaryText} /> : null}
              </Pressable>
            )}
          />
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  field: {
    minHeight: 56, borderRadius: radius.md, borderWidth: 1.5, paddingHorizontal: 14,
    flexDirection: 'row', alignItems: 'center', gap: 10,
  },
  row: { minHeight: 54, flexDirection: 'row', alignItems: 'center', borderBottomWidth: StyleSheet.hairlineWidth, paddingHorizontal: 4 },
});
