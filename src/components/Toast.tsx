import * as Haptics from 'expo-haptics';
import { CircleAlert, CircleCheck } from 'lucide-react-native';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, Pressable, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { fonts, useTheme } from '@/theme';
import { Text } from './ui';

type Kind = 'success' | 'error';
type ToastApi = { success: (msg: string) => void; error: (msg: string) => void };

const ToastContext = createContext<ToastApi | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const [toast, setToast] = useState<{ msg: string; kind: Kind } | null>(null);
  const [y] = useState(() => new Animated.Value(-160));
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const hide = useCallback(() => {
    Animated.timing(y, { toValue: -160, duration: 220, useNativeDriver: true }).start(() => setToast(null));
  }, [y]);

  const show = useCallback(
    (msg: string, kind: Kind) => {
      if (timer.current) clearTimeout(timer.current);
      setToast({ msg, kind });
      void Haptics.notificationAsync(
        kind === 'success' ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Error,
      ).catch(() => undefined);
      AccessibilityInfo.announceForAccessibility(msg);
      Animated.spring(y, { toValue: 0, useNativeDriver: true, speed: 18, bounciness: 6 }).start();
      timer.current = setTimeout(hide, kind === 'error' ? 4500 : 3000);
    },
    [hide, y],
  );

  const api = useMemo<ToastApi>(() => ({ success: (m) => show(m, 'success'), error: (m) => show(m, 'error') }), [show]);
  const Icon = toast?.kind === 'error' ? CircleAlert : CircleCheck;

  return (
    <ToastContext.Provider value={api}>
      {children}
      {toast ? (
        <Animated.View
          pointerEvents="box-none"
          style={[styles.wrap, { top: insets.top + 8, transform: [{ translateY: y }] }]}
        >
          <Pressable
            onPress={hide}
            accessibilityRole="alert"
            style={[styles.toast, { backgroundColor: toast.kind === 'error' ? c.danger : c.primary }]}
          >
            <Icon size={22} color="#FFFFFF" />
            <Text style={{ color: '#FFFFFF', fontFamily: fonts.semibold, fontSize: 15, flex: 1 }}>{toast.msg}</Text>
          </Pressable>
        </Animated.View>
      ) : null}
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast, ToastProvider içinde kullanılmalı');
  return ctx;
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 12, right: 12, zIndex: 1000 },
  toast: {
    flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 14, borderRadius: 16,
    shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 16, shadowOffset: { width: 0, height: 8 }, elevation: 8,
  },
});
