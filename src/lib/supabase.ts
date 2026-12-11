import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';

import type { Database } from './database.types';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

export const EMAIL_DOMAIN = (process.env.EXPO_PUBLIC_EMAIL_DOMAIN ?? 'firmaadi.com').toLowerCase();
export const isSupabaseConfigured = Boolean(url && anonKey);

export const supabase = createClient<Database>(url ?? 'http://localhost:54321', anonKey ?? 'missing-key', {
  auth: {
    storage: Platform.OS === 'web' ? undefined : AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});

// Uygulama ön plandayken token'ı yenile, arka plandayken dur.
if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}

const emailRe = new RegExp(`^[a-z0-9._-]+@${EMAIL_DOMAIN.replace(/\./g, '\\.')}$`);
export const isCompanyEmail = (email: string) => emailRe.test(email.trim().toLowerCase());
