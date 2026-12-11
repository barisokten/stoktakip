import { ShieldAlert } from 'lucide-react-native';
import { KeyboardAvoidingView, Platform, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, Screen, Text } from '@/components/ui';
import { useAuth } from '@/features/auth/AuthProvider';
import { ChangePasswordForm } from '@/features/auth/ChangePasswordForm';
import { useTheme } from '@/theme';

/** Yöneticinin verdiği geçici şifreyle ilk girişte zorunlu şifre değişimi. */
export default function ForcedChangePasswordScreen() {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const { profile, signOut } = useAuth();
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen contentStyle={{ paddingTop: insets.top + 24 }}>
        <View style={{ width: 56, height: 56, borderRadius: 18, backgroundColor: c.accentSoft, alignItems: 'center', justifyContent: 'center', marginBottom: 16 }}>
          <ShieldAlert size={28} color={c.accent} />
        </View>
        <Text variant="title" accessibilityRole="header">
          Yeni şifrenizi belirleyin
        </Text>
        <Text tone="muted" style={{ marginTop: 6, marginBottom: 22 }}>
          Merhaba {profile?.full_name}. Hesabınız geçici bir şifreyle açıldı; devam etmeden önce yalnızca sizin bildiğiniz bir şifre seçin.
        </Text>
        <ChangePasswordForm />
        <Button title="Çıkış yap" variant="ghost" onPress={() => void signOut()} style={{ marginTop: 8 }} />
      </Screen>
    </KeyboardAvoidingView>
  );
}
