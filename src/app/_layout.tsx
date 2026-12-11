import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold } from '@expo-google-fonts/inter';
import {
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
  PlusJakartaSans_800ExtraBold,
} from '@expo-google-fonts/plus-jakarta-sans';
import { focusManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { AppState, Platform } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastProvider } from '@/components/Toast';
import { AuthProvider, useAuth } from '@/features/auth/AuthProvider';
import { useTheme } from '@/theme';

void SplashScreen.preventAutoHideAsync();

// Uygulama ön plana gelince bayat verileri yenile.
if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (s) => focusManager.setFocused(s === 'active'));
}

export default function RootLayout() {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { staleTime: 30_000, retry: 2, refetchOnReconnect: true },
          mutations: { retry: 0 },
        },
      }),
  );
  const [fontsLoaded, fontError] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
    PlusJakartaSans_800ExtraBold,
  });

  if (!fontsLoaded && !fontError) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <QueryClientProvider client={queryClient}>
          <AuthProvider>
            <ToastProvider>
              <RootNavigator />
            </ToastProvider>
          </AuthProvider>
        </QueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

function RootNavigator() {
  const { ready, profile, recovering, isAdmin } = useAuth();
  const { c, isDark } = useTheme();

  useEffect(() => {
    if (ready) void SplashScreen.hideAsync();
  }, [ready]);
  if (!ready) return null;

  const signedIn = Boolean(profile) && !recovering;
  const mustChange = signedIn && Boolean(profile?.must_change_password);

  const modal = {
    presentation: 'modal' as const,
    headerShown: true,
    headerShadowVisible: false,
    headerStyle: { backgroundColor: c.bg },
    headerTitleStyle: { fontFamily: 'PlusJakartaSans_700Bold', color: c.ink },
    headerTintColor: c.primaryText,
    contentStyle: { backgroundColor: c.bg },
  };

  return (
    <>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg } }}>
        <Stack.Protected guard={!signedIn}>
          <Stack.Screen name="login" />
          <Stack.Screen name="forgot-password" options={{ ...modal, title: 'Şifremi unuttum' }} />
        </Stack.Protected>

        <Stack.Protected guard={mustChange}>
          <Stack.Screen name="change-password" options={{ gestureEnabled: false }} />
        </Stack.Protected>

        <Stack.Protected guard={signedIn && !mustChange}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="aroma/new" options={{ ...modal, title: 'Yeni ilaç / aroma' }} />
          <Stack.Screen name="aroma/[id]" options={{ ...modal, title: '' }} />
          <Stack.Screen name="activity/[id]" options={{ ...modal, title: 'İşlem ayrıntısı' }} />
          <Stack.Protected guard={isAdmin}>
            <Stack.Screen name="users/edit" options={{ ...modal, title: '' }} />
          </Stack.Protected>
          <Stack.Screen name="password" options={{ ...modal, title: 'Şifre değiştir' }} />
        </Stack.Protected>
      </Stack>
    </>
  );
}
