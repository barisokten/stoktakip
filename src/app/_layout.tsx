import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold } from '@expo-google-fonts/inter';
import {
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
  PlusJakartaSans_800ExtraBold,
} from '@expo-google-fonts/plus-jakarta-sans';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import { focusManager, QueryClient } from '@tanstack/react-query';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import Constants from 'expo-constants';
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
import { OutboxProvider } from '@/features/offline/OutboxProvider';
import { useTheme } from '@/theme';

void SplashScreen.preventAutoHideAsync();

// Uygulama ön plana gelince bayat verileri yenile.
if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (s) => focusManager.setFocused(s === 'active'));
}

// Son görülen veriler telefonda saklanır: uygulama internetsiz açılsa da stoklar ve listeler görünür.
const persister = createAsyncStoragePersister({ storage: AsyncStorage, key: 'stoktakip.query-cache.v1', throttleTime: 2_000 });
const persistOptions = {
  persister,
  maxAge: 7 * 24 * 60 * 60 * 1000,
  buster: Constants.expoConfig?.version ?? '1',
  dehydrateOptions: {
    // İmzalı URL'ler 1 saatte geçersizleşir; saklamaya değmez.
    shouldDehydrateQuery: (q: { queryKey: readonly unknown[]; state: { status: string } }) =>
      q.state.status === 'success' && q.queryKey[0] !== 'signature-urls',
  },
};

export default function RootLayout() {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          // gcTime ≥ maxAge olmalı ki saklanan önbellek silinmesin.
          queries: { staleTime: 30_000, gcTime: 7 * 24 * 60 * 60 * 1000, retry: 2, refetchOnReconnect: true },
          mutations: { retry: 0, networkMode: 'always' },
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
        <PersistQueryClientProvider client={queryClient} persistOptions={persistOptions}>
          <AuthProvider>
            <OutboxProvider>
              <ToastProvider>
                <RootNavigator />
              </ToastProvider>
            </OutboxProvider>
          </AuthProvider>
        </PersistQueryClientProvider>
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
          <Stack.Screen name="outbox" options={{ ...modal, title: 'Bekleyen kayıtlar' }} />
        </Stack.Protected>
      </Stack>
    </>
  );
}
