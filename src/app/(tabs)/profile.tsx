import Constants from 'expo-constants';
import { router } from 'expo-router';
import { ChevronRight, CloudUpload, KeyRound, LogOut } from 'lucide-react-native';
import { Alert, Platform, Pressable, StyleSheet, View } from 'react-native';

import { Avatar, Badge, Card, Screen, Text, TopBar } from '@/components/ui';
import { useAuth } from '@/features/auth/AuthProvider';
import { useOutbox } from '@/features/offline/OutboxProvider';
import { formatDateTime } from '@/lib/format';
import { fonts, useTheme } from '@/theme';

export default function ProfileScreen() {
  const { c } = useTheme();
  const { profile, signOut } = useAuth();
  const { items: queued } = useOutbox();
  if (!profile) return null;
  const admin = profile.role === 'YONETICI';

  const confirmSignOut = () => {
    const msg = queued.length
      ? `${queued.length} kaydınız henüz gönderilmedi. Kayıtlar bu telefonda kalır ve tekrar giriş yaptığınızda gönderilir. Yine de çıkış yapılsın mı?`
      : 'Oturumunuz bu cihazda kapatılacak.';
    if (Platform.OS === 'web') {
      if (window.confirm(msg)) void signOut();
      return;
    }
    Alert.alert('Çıkış yap', msg, [
      { text: 'Vazgeç', style: 'cancel' },
      { text: 'Çıkış yap', style: 'destructive', onPress: () => void signOut() },
    ]);
  };

  return (
    <Screen header={<TopBar title="Profil" subtitle="Hesap ve oturum" />} contentStyle={{ paddingTop: 4 }}>
      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <Avatar name={profile.full_name} admin={admin} size={60} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="heading" style={{ fontSize: 19 }}>
            {profile.full_name}
          </Text>
          <Text variant="caption" tone="muted" numberOfLines={1}>
            {profile.email}
          </Text>
          <View style={{ marginTop: 6 }}>
            <Badge label={admin ? 'Yönetici' : 'Personel'} tone={admin ? 'primary' : 'accent'} />
          </View>
        </View>
      </Card>

      <Card padded={false} style={{ marginTop: 16 }}>
        <MenuRow
          icon={<CloudUpload size={20} color={c.primaryText} />}
          label={queued.length ? `Bekleyen kayıtlar (${queued.length})` : 'Bekleyen kayıtlar'}
          onPress={() => router.push('/outbox')}
        />
        <MenuRow icon={<KeyRound size={20} color={c.primaryText} />} label="Şifre değiştir" onPress={() => router.push('/password')} />
        <MenuRow icon={<LogOut size={20} color={c.danger} />} label="Çıkış yap" danger onPress={confirmSignOut} last />
      </Card>

      <Text variant="caption" tone="muted" style={{ textAlign: 'center', marginTop: 24 }}>
        StokTakip {Constants.expoConfig?.version ?? ''} · Hesap açılışı {formatDateTime(profile.created_at)}
      </Text>
    </Screen>
  );
}

function MenuRow({ icon, label, onPress, danger, last }: { icon: React.ReactNode; label: string; onPress: () => void; danger?: boolean; last?: boolean }) {
  const { c } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        { borderBottomWidth: last ? 0 : StyleSheet.hairlineWidth, borderBottomColor: c.line, opacity: pressed ? 0.6 : 1 },
      ]}
    >
      {icon}
      <Text style={{ flex: 1, fontFamily: fonts.semibold, color: danger ? c.danger : c.ink }}>{label}</Text>
      {!danger ? <ChevronRight size={20} color={c.faint} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, minHeight: 58 },
});
