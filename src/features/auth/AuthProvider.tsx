import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Session } from '@supabase/supabase-js';
import { useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import type { AppUser } from '@/lib/database.types';
import { toUserMessage } from '@/lib/errors';
import { supabase } from '@/lib/supabase';

type AuthState = {
  /** İlk oturum kontrolü bitti mi? (splash ekranı bunu bekler) */
  ready: boolean;
  session: Session | null;
  profile: AppUser | null;
  isAdmin: boolean;
  /** Şifre kurtarma akışı sürerken oturum açılmış sayılmaz. */
  recovering: boolean;
  setRecovering: (v: boolean) => void;
  /** Oturum kapanınca girişte gösterilecek bilgi (ör. hesap pasif). */
  notice: string | null;
  clearNotice: () => void;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: (notice?: string) => Promise<void>;
  refreshProfile: () => Promise<AppUser | null>;
};

const AuthContext = createContext<AuthState | null>(null);

const PROFILE_KEY = 'stoktakip.profile.v1';

async function fetchProfile(userId: string): Promise<AppUser | null> {
  const { data, error } = await supabase.from('users').select('*').eq('id', userId).maybeSingle();
  if (error) throw error;
  return data;
}

/** Son başarılı profil: uygulama internetsiz açıldığında oturumu sürdürmek için. */
async function cachedProfile(userId: string): Promise<AppUser | null> {
  try {
    const raw = await AsyncStorage.getItem(PROFILE_KEY);
    const p = raw ? (JSON.parse(raw) as AppUser) : null;
    return p?.id === userId ? p : null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<AppUser | null>(null);
  const [recovering, setRecovering] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const userIdRef = useRef<string | null>(null);

  const signOut = useCallback(
    async (msg?: string) => {
      if (msg) setNotice(msg);
      await supabase.auth.signOut({ scope: 'local' }).catch(() => undefined);
      await AsyncStorage.removeItem(PROFILE_KEY).catch(() => undefined);
      setProfile(null);
      setSession(null);
      qc.clear();
    },
    [qc],
  );

  // Profil yoksa (RLS pasif kullanıcıyı gizler) oturumu kapat.
  const loadProfile = useCallback(
    async (s: Session | null) => {
      if (!s) {
        setProfile(null);
        return null;
      }
      try {
        const p = await fetchProfile(s.user.id);
        if (!p || !p.is_active) {
          await signOut('Hesabınız pasif durumda. Yöneticinizle iletişime geçin.');
          return null;
        }
        setProfile(p);
        void AsyncStorage.setItem(PROFILE_KEY, JSON.stringify(p)).catch(() => undefined);
        return p;
      } catch (e) {
        // Bağlantı yok: son bilinen profille çevrimdışı devam et.
        const cached = await cachedProfile(s.user.id);
        if (cached) {
          setProfile(cached);
          return cached;
        }
        setNotice(toUserMessage(e));
        return null;
      }
    },
    [signOut],
  );

  useEffect(() => {
    let mounted = true;
    supabase.auth.getSession().then(async ({ data }) => {
      if (!mounted) return;
      setSession(data.session);
      userIdRef.current = data.session?.user.id ?? null;
      await loadProfile(data.session);
      if (mounted) setReady(true);
    });

    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      setSession(s);
      const newId = s?.user.id ?? null;
      // Supabase'in kilidi içinde başka supabase çağrısı yapmamak için ertele.
      if (newId !== userIdRef.current || event === 'USER_UPDATED') {
        userIdRef.current = newId;
        setTimeout(() => void loadProfile(s), 0);
      }
      if (event === 'SIGNED_OUT') qc.clear();
    });
    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, [loadProfile, qc]);

  const signIn = useCallback(async (email: string, password: string) => {
    setNotice(null);
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
    if (error) throw error;
  }, []);

  const refreshProfile = useCallback(async () => {
    const { data } = await supabase.auth.getSession();
    return loadProfile(data.session);
  }, [loadProfile]);

  const value = useMemo<AuthState>(
    () => ({
      ready,
      session,
      profile,
      isAdmin: profile?.role === 'YONETICI' && profile.is_active,
      recovering,
      setRecovering,
      notice,
      clearNotice: () => setNotice(null),
      signIn,
      signOut,
      refreshProfile,
    }),
    [ready, session, profile, recovering, notice, signIn, signOut, refreshProfile],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth, AuthProvider içinde kullanılmalı');
  return ctx;
}
