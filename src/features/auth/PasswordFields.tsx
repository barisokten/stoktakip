import { Check, Circle } from 'lucide-react-native';
import { useRef } from 'react';
import { View, type TextInputInstance } from 'react-native';

import { Field, Text, TextField } from '@/components/ui';
import { useTheme } from '@/theme';

export const passwordRules = (p: string) => [
  { ok: p.length >= 8, label: 'En az 8 karakter' },
  { ok: /[a-zA-ZçğıöşüÇĞİÖŞÜ]/.test(p), label: 'En az bir harf' },
  { ok: /\d/.test(p), label: 'En az bir rakam' },
];
export const isStrongPassword = (p: string) => passwordRules(p).every((r) => r.ok);

/** Yeni şifre + tekrar alanları ve canlı kural listesi. */
export function PasswordFields({
  value,
  confirm,
  onChange,
  onConfirmChange,
  error,
  onSubmit,
}: {
  value: string;
  confirm: string;
  onChange: (v: string) => void;
  onConfirmChange: (v: string) => void;
  error?: string | null;
  onSubmit: () => void;
}) {
  const { c } = useTheme();
  const confirmRef = useRef<TextInputInstance>(null);
  const mismatch = confirm.length > 0 && confirm !== value;
  return (
    <>
      <Field label="Yeni şifre">
        <TextField
          value={value}
          onChangeText={onChange}
          secureTextEntry
          autoCapitalize="none"
          autoComplete="new-password"
          textContentType="newPassword"
          returnKeyType="next"
          onSubmitEditing={() => confirmRef.current?.focus()}
          accessibilityLabel="Yeni şifre"
        />
      </Field>
      <View style={{ gap: 6, marginTop: -6, marginBottom: 16 }}>
        {passwordRules(value).map((r) => (
          <View key={r.label} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            {r.ok ? <Check size={16} color={c.primaryText} /> : <Circle size={14} color={c.faint} />}
            <Text variant="caption" tone={r.ok ? 'primary' : 'muted'}>
              {r.label}
            </Text>
          </View>
        ))}
      </View>
      <Field label="Yeni şifre (tekrar)" error={error ?? (mismatch ? 'Şifreler eşleşmiyor.' : null)}>
        <TextField
          ref={confirmRef}
          value={confirm}
          onChangeText={onConfirmChange}
          secureTextEntry
          autoCapitalize="none"
          autoComplete="new-password"
          textContentType="newPassword"
          returnKeyType="done"
          onSubmitEditing={onSubmit}
          invalid={mismatch || Boolean(error)}
          accessibilityLabel="Yeni şifre tekrar"
        />
      </Field>
    </>
  );
}
