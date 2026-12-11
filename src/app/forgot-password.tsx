import { useLocalSearchParams } from 'expo-router';
import { KeyRound, Mail, ShieldCheck } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, View } from 'react-native';

import { useToast } from '@/components/Toast';
import { Button, Field, Screen, Text, TextField } from '@/components/ui';
import { useAuth } from '@/features/auth/AuthProvider';
import { isStrongPassword, PasswordFields } from '@/features/auth/PasswordFields';
import { toUserMessage } from '@/lib/errors';
import { EMAIL_DOMAIN, isCompanyEmail, supabase } from '@/lib/supabase';
import { fonts, useTheme } from '@/theme';

type Step = 1 | 2 | 3;
const RESEND_SECONDS = 60;

export default function ForgotPasswordScreen() {
  const { c } = useTheme();
  const toast = useToast();
  const { setRecovering, signOut, refreshProfile } = useAuth();
  const params = useLocalSearchParams<{ email?: string }>();
  const [step, setStep] = useState<Step>(1);
  const [email, setEmail] = useState(params.email ?? '');
  const [code, setCode] = useState('');
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const done = useRef(false);
  const verified = useRef(false);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  // Akış yarıda bırakılırsa kurtarma oturumunu kapat.
  useEffect(
    () => () => {
      if (verified.current && !done.current) {
        void signOut();
      }
      setRecovering(false);
    },
    [setRecovering, signOut],
  );

  const sendCode = async () => {
    const e = email.trim().toLowerCase();
    if (!isCompanyEmail(e)) {
      setError(`Kurumsal adresinizi girin: ad.soyad@${EMAIL_DOMAIN}`);
      return;
    }
    setBusy(true);
    setError(null);
    const { error: err } = await supabase.auth.resetPasswordForEmail(e);
    setBusy(false);
    // Güvenlik: hesabın var olup olmadığını açığa vurmamak için her durumda aynı mesaj.
    if (err && /rate|security purposes|too many/i.test(err.message)) {
      setError(toUserMessage(err));
      return;
    }
    setCooldown(RESEND_SECONDS);
    setStep(2);
    toast.success('Kayıtlıysa, e-posta adresinize 6 haneli bir kod gönderdik.');
  };

  const verify = async () => {
    if (!/^\d{6}$/.test(code)) {
      setError('6 haneli kodu girin.');
      return;
    }
    setBusy(true);
    setError(null);
    setRecovering(true);
    const { error: err } = await supabase.auth.verifyOtp({ email: email.trim().toLowerCase(), token: code, type: 'recovery' });
    setBusy(false);
    if (err) {
      setRecovering(false);
      setError(toUserMessage(err));
      return;
    }
    verified.current = true;
    setStep(3);
  };

  const save = async () => {
    if (!isStrongPassword(pw)) {
      setError('Şifre kurallarını karşılamıyor.');
      return;
    }
    if (pw !== pw2) {
      setError('Şifreler eşleşmiyor.');
      return;
    }
    setBusy(true);
    setError(null);
    const { error: err } = await supabase.auth.updateUser({ password: pw });
    if (err) {
      setBusy(false);
      setError(toUserMessage(err));
      return;
    }
    await supabase.rpc('mark_password_changed');
    await refreshProfile();
    done.current = true;
    toast.success('Şifreniz güncellendi. Hoş geldiniz!');
    setRecovering(false); // korumalı rotalar açılır, kullanıcı uygulamaya girer
  };

  const titles: Record<Step, [string, string]> = {
    1: ['E-posta adresiniz', 'Hesabınıza bağlı kurumsal e-postaya 6 haneli bir doğrulama kodu göndereceğiz.'],
    2: ['Doğrulama kodu', `${email.trim().toLowerCase()} adresine gelen kodu girin. E-posta birkaç dakika içinde ulaşır; gereksiz klasörünü de kontrol edin.`],
    3: ['Yeni şifre', 'Bundan sonra bu şifreyle giriş yapacaksınız.'],
  };
  const Icon = step === 1 ? Mail : step === 2 ? ShieldCheck : KeyRound;

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen>
        <View style={{ flexDirection: 'row', gap: 6, marginBottom: 20 }} accessibilityLabel={`Adım ${step} / 3`}>
          {[1, 2, 3].map((i) => (
            <View key={i} style={{ flex: 1, height: 5, borderRadius: 9, backgroundColor: i <= step ? c.accent : c.line }} />
          ))}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 8 }}>
          <Icon size={26} color={c.primaryText} />
          <Text variant="title">{titles[step][0]}</Text>
        </View>
        <Text tone="muted" style={{ marginBottom: 20 }}>
          {titles[step][1]}
        </Text>

        {step === 1 ? (
          <>
            <Field label="Kurumsal e-posta" error={error}>
              <TextField
                value={email}
                onChangeText={(t) => {
                  setEmail(t);
                  setError(null);
                }}
                placeholder={`ad.soyad@${EMAIL_DOMAIN}`}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="email"
                autoFocus={!email}
                returnKeyType="send"
                onSubmitEditing={sendCode}
                invalid={Boolean(error)}
              />
            </Field>
            <Button title="Kodu gönder" icon={Mail} onPress={sendCode} loading={busy} />
          </>
        ) : null}

        {step === 2 ? (
          <>
            <Field label="6 haneli kod" error={error}>
              <TextField
                value={code}
                onChangeText={(t) => {
                  setCode(t.replace(/\D/g, '').slice(0, 6));
                  setError(null);
                }}
                keyboardType="number-pad"
                autoComplete="one-time-code"
                textContentType="oneTimeCode"
                autoFocus
                maxLength={6}
                placeholder="000000"
                onSubmitEditing={verify}
                invalid={Boolean(error)}
                style={{ textAlign: 'center', letterSpacing: 10, fontSize: 26, fontFamily: fonts.bold }}
              />
            </Field>
            <Button title="Doğrula" icon={ShieldCheck} onPress={verify} loading={busy} disabled={code.length !== 6} />
            <Pressable
              accessibilityRole="button"
              disabled={cooldown > 0 || busy}
              onPress={sendCode}
              style={{ minHeight: 48, alignItems: 'center', justifyContent: 'center', marginTop: 8 }}
            >
              <Text style={{ fontFamily: fonts.semibold, color: cooldown > 0 ? c.faint : c.accent }}>
                {cooldown > 0 ? `Kodu yeniden gönder (${cooldown} sn)` : 'Kodu yeniden gönder'}
              </Text>
            </Pressable>
          </>
        ) : null}

        {step === 3 ? (
          <>
            <PasswordFields
              value={pw}
              confirm={pw2}
              onChange={(v) => {
                setPw(v);
                setError(null);
              }}
              onConfirmChange={(v) => {
                setPw2(v);
                setError(null);
              }}
              error={error}
              onSubmit={save}
            />
            <Button title="Şifreyi kaydet" icon={KeyRound} onPress={save} loading={busy} />
          </>
        ) : null}
      </Screen>
    </KeyboardAvoidingView>
  );
}
