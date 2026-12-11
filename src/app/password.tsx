import { router } from 'expo-router';
import { KeyboardAvoidingView, Platform } from 'react-native';

import { Screen, Text } from '@/components/ui';
import { ChangePasswordForm } from '@/features/auth/ChangePasswordForm';

export default function ChangePasswordScreen() {
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen>
        <Text tone="muted" style={{ marginBottom: 20 }}>
          Yeni şifreniz bir sonraki girişinizden itibaren geçerli olur. Diğer cihazlardaki oturumlarınız açık kalır.
        </Text>
        <ChangePasswordForm onDone={() => router.back()} />
      </Screen>
    </KeyboardAvoidingView>
  );
}
