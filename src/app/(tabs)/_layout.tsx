import { Tabs } from 'expo-router/js-tabs';
import { FlaskConical, House, Leaf, ShieldCheck, UserRound, type LucideIcon } from 'lucide-react-native';
import { Platform, type ColorValue } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAuth } from '@/features/auth/AuthProvider';
import { fonts, useTheme } from '@/theme';

function icon(Icon: LucideIcon) {
  function TabIcon({ color, focused }: { color: ColorValue; focused: boolean }) {
    return <Icon size={24} color={String(color)} strokeWidth={focused ? 2.4 : 1.9} />;
  }
  return TabIcon;
}

export default function TabsLayout() {
  const { c } = useTheme();
  const { isAdmin } = useAuth();
  const insets = useSafeAreaInsets();

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: c.primaryText,
        tabBarInactiveTintColor: c.muted,
        tabBarActiveBackgroundColor: c.primarySoft,
        tabBarLabelStyle: { fontFamily: fonts.semibold, fontSize: 12 },
        tabBarItemStyle: { borderRadius: 14, marginHorizontal: 3, marginVertical: 6 },
        tabBarStyle: {
          backgroundColor: c.card,
          borderTopColor: c.line,
          height: 68 + (Platform.OS === 'ios' ? insets.bottom : Math.max(insets.bottom, 6)),
          paddingHorizontal: 6,
        },
        sceneStyle: { backgroundColor: c.bg },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Ana Sayfa', tabBarIcon: icon(House) }} />
      <Tabs.Screen name="tobacco" options={{ title: 'Tütün', tabBarIcon: icon(Leaf) }} />
      <Tabs.Screen name="aroma" options={{ title: 'Aroma', tabBarIcon: icon(FlaskConical) }} />
      <Tabs.Protected guard={isAdmin}>
        <Tabs.Screen name="admin" options={{ title: 'Yönetim', tabBarIcon: icon(ShieldCheck) }} />
      </Tabs.Protected>
      <Tabs.Screen name="profile" options={{ title: 'Profil', tabBarIcon: icon(UserRound) }} />
    </Tabs>
  );
}
