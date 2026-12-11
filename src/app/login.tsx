import { Link } from 'expo-router';
import { Eye, EyeOff, LockKeyhole, TriangleAlert } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, View, type TextInputInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { HeroLeaf, LogoMark } from '@/components/illustrations';
import { Button, Field, Screen, Text, TextField } from '@/components/ui';
import { useAuth } from '@/features/auth/AuthProvider';
import { toUserMessage } from '@/lib/errors';
import { EMAIL_DOMAIN, isCompanyEmail, isSupabaseConfigured } from '@/lib/supabase';
import { fonts, useTheme } from '@/theme';

export default function LoginScreen() {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const { signIn, notice, clearNotice } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<{ email?: string; password?: string; form?: string }>({});
  const pwRef = useRef<TextInputInstance>(null);

  const submit = async () => {
    const e: typeof errors = {};
    if (!isCompanyEmail(email)) e.email = `Kurumsal adresinizi girin: ad.soyad@${EMAIL_DOMAIN}`;
    if (!password) e.password = 'Şifrenizi girin.';
    setErrors(e);
    if (e.email || e.password) return;
    setBusy(true);
    clearNotice();
    try {
      await signIn(email, password);
      // Yönlendirmeyi kök düzen yapar (profil yüklenince).
    } catch (err) {
      setErrors({ form: toUserMessage(err) });
      setBusy(false);
    }
  };

  const message = errors.form ?? notice;

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen contentStyle={{ paddingTop: insets.top + 12, flexGrow: 1 }}>
        <View style={[styles.hero, { backgroundColor: '#1B4332' }]}>
          <View style={styles.heroArt} pointerEvents="none">
            <HeroLeaf size={210} />
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 28 }}>
            <LogoMark size={38} />
            <Text style={{ color: '#FFFFFF', fontFamily: fonts.heading, fontSize: 18 }}>StokTakip</Text>
          </View>
          <Text variant="display" style={{ color: '#FFFFFF', maxWidth: 240 }}>
            Depo ve hammadde, tek ekranda.
          </Text>
          <Text style={{ color: '#D8F3DC', marginTop: 8, maxWidth: 230, fontSize: 15 }}>
            Tütün ve aroma hareketleri imzalı olarak kayıt altında.
          </Text>
        </View>

        {!isSupabaseConfigured ? (
          <View style={[styles.banner, { backgroundColor: c.dangerSoft }]}>
            <TriangleAlert size={18} color={c.danger} />
            <Text variant="caption" tone="danger" style={{ flex: 1 }}>
              Sunucu ayarları eksik. .env dosyasına EXPO_PUBLIC_SUPABASE_URL ve EXPO_PUBLIC_SUPABASE_ANON_KEY ekleyin.
            </Text>
          </View>
        ) : null}

        <Field label="Kurumsal e-posta" error={errors.email}>
          <TextField
            value={email}
            onChangeText={(t) => {
              setEmail(t);
              if (errors.email) setErrors((x) => ({ ...x, email: undefined }));
            }}
            placeholder={`ad.soyad@${EMAIL_DOMAIN}`}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="email"
            textContentType="username"
            returnKeyType="next"
            onSubmitEditing={() => pwRef.current?.focus()}
            invalid={Boolean(errors.email)}
            accessibilityLabel="Kurumsal e-posta"
          />
        </Field>

        <Field label="Şifre" error={errors.password}>
          <View>
            <TextField
              ref={pwRef}
              value={password}
              onChangeText={(t) => {
                setPassword(t);
                if (errors.password) setErrors((x) => ({ ...x, password: undefined }));
              }}
              placeholder="••••••••"
              secureTextEntry={!show}
              autoCapitalize="none"
              autoComplete="current-password"
              textContentType="password"
              returnKeyType="go"
              onSubmitEditing={submit}
              invalid={Boolean(errors.password)}
              accessibilityLabel="Şifre"
              style={{ paddingRight: 44 }}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={show ? 'Şifreyi gizle' : 'Şifreyi göster'}
              onPress={() => setShow((s) => !s)}
              style={styles.eye}
              hitSlop={8}
            >
              {show ? <EyeOff size={20} color={c.muted} /> : <Eye size={20} color={c.muted} />}
            </Pressable>
          </View>
        </Field>

        {message ? (
          <View style={[styles.banner, { backgroundColor: c.dangerSoft }]} accessibilityLiveRegion="polite">
            <TriangleAlert size={18} color={c.danger} />
            <Text variant="caption" tone="danger" style={{ flex: 1, fontSize: 14 }}>
              {message}
            </Text>
          </View>
        ) : null}

        <Button title="Giriş yap" icon={LockKeyhole} onPress={submit} loading={busy && !notice} />

        <Link href={{ pathname: '/forgot-password', params: { email: email.trim().toLowerCase() } }} asChild>
          <Pressable accessibilityRole="link" style={styles.forgot} hitSlop={6}>
            <Text style={{ fontFamily: fonts.semibold, color: c.accent, fontSize: 15 }}>Şifremi unuttum</Text>
          </Pressable>
        </Link>

        <View style={{ flex: 1 }} />
        <Text variant="caption" tone="muted" style={{ textAlign: 'center', marginTop: 16 }}>
          Hesabınız yoksa yöneticinizden hesap açmasını isteyin.
        </Text>
      </Screen>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  hero: { borderRadius: 26, padding: 22, paddingBottom: 26, overflow: 'hidden', marginBottom: 22 },
  heroArt: { position: 'absolute', right: -40, bottom: -46, opacity: 0.95 },
  banner: { flexDirection: 'row', gap: 10, alignItems: 'center', padding: 12, borderRadius: 14, marginBottom: 14 },
  eye: { position: 'absolute', right: 6, top: 4, width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  forgot: { alignSelf: 'center', minHeight: 48, justifyContent: 'center', paddingHorizontal: 12, marginTop: 6 },
});
