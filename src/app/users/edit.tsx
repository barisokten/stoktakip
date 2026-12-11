import * as Clipboard from 'expo-clipboard';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { Check, Copy, KeyRound, ShieldCheck, UserPlus } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, Switch, View } from 'react-native';

import { useToast } from '@/components/Toast';
import { Button, Card, Field, Loading, Screen, Segmented, Text, TextField } from '@/components/ui';
import { useAdminUsers, useUsers } from '@/features/api';
import { useAuth } from '@/features/auth/AuthProvider';
import type { AppUser, UserRole } from '@/lib/database.types';
import { toUserMessage } from '@/lib/errors';
import { generateTempPassword, suggestEmail } from '@/lib/format';
import { EMAIL_DOMAIN, isCompanyEmail } from '@/lib/supabase';
import { fonts, useTheme } from '@/theme';

export default function EditUserScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const users = useUsers();
  const user = useMemo(() => users.data?.find((u) => u.id === id), [users.data, id]);
  if (id && users.isPending) return <Loading />;
  return <UserForm key={user?.id ?? 'new'} user={user} />;
}

function UserForm({ user }: { user?: AppUser }) {
  const { c } = useTheme();
  const toast = useToast();
  const { profile } = useAuth();
  const api = useAdminUsers();
  const isNew = !user;
  const isSelf = user?.id === profile?.id;

  const [name, setName] = useState(user?.full_name ?? '');
  const [email, setEmail] = useState(user?.email ?? '');
  const [emailTouched, setEmailTouched] = useState(!isNew);
  const [role, setRole] = useState<UserRole>(user?.role ?? 'PERSONEL');
  const [active, setActive] = useState(user?.is_active ?? true);
  const [errors, setErrors] = useState<{ name?: string; email?: string }>({});
  const [issued, setIssued] = useState<{ email: string; password: string } | null>(null);

  const validate = () => {
    const e: typeof errors = {};
    const n = name.trim().replace(/\s+/g, ' ');
    if (n.split(' ').length < 2 || n.length < 3) e.name = 'Ad ve soyadı birlikte girin.';
    if (!isCompanyEmail(email)) e.email = `E-posta ad.soyad@${EMAIL_DOMAIN} biçiminde olmalı.`;
    setErrors(e);
    return e.name || e.email ? null : { full_name: n, email: email.trim().toLowerCase() };
  };

  const save = async () => {
    const v = validate();
    if (!v) return;
    try {
      if (isNew) {
        const password = generateTempPassword();
        await api.mutateAsync({ action: 'create', ...v, role, temp_password: password });
        setIssued({ email: v.email, password });
        toast.success(`${v.full_name} eklendi.`);
      } else {
        await api.mutateAsync({ action: 'update', id: user.id, ...v, role, is_active: active });
        toast.success(`${v.full_name} güncellendi.`);
        router.back();
      }
    } catch (e) {
      const msg = toUserMessage(e);
      if ((e as { code?: string }).code === 'EMAIL_TAKEN') setErrors({ email: msg });
      else toast.error(msg);
    }
  };

  const resetPassword = async () => {
    if (!user) return;
    const password = generateTempPassword();
    try {
      await api.mutateAsync({ action: 'reset_password', id: user.id, temp_password: password });
      setIssued({ email: user.email, password });
    } catch (e) {
      toast.error(toUserMessage(e));
    }
  };

  if (issued) {
    return (
      <Screen>
        <Stack.Screen options={{ title: 'Geçici şifre' }} />
        <Card>
          <ShieldCheck size={28} color={c.primaryText} />
          <Text variant="heading" style={{ marginTop: 10 }}>
            Giriş bilgilerini kişiye iletin
          </Text>
          <Text tone="muted" style={{ marginTop: 6, marginBottom: 16 }}>
            Bu şifre yalnızca şimdi gösterilir. Kullanıcı ilk girişte kendi şifresini belirlemek zorunda kalır.
          </Text>
          <Text variant="label" tone="muted">
            E-posta
          </Text>
          <Text style={{ fontFamily: fonts.semibold, marginBottom: 12 }} selectable>
            {issued.email}
          </Text>
          <Text variant="label" tone="muted">
            Geçici şifre
          </Text>
          <Text selectable style={{ fontFamily: fonts.display, fontSize: 30, letterSpacing: 2, color: c.ink, marginBottom: 16 }}>
            {issued.password}
          </Text>
          <Button
            title="Bilgileri kopyala"
            icon={Copy}
            variant="soft"
            onPress={async () => {
              await Clipboard.setStringAsync(`StokTakip girişi\nE-posta: ${issued.email}\nGeçici şifre: ${issued.password}`);
              toast.success('Panoya kopyalandı.');
            }}
          />
        </Card>
        <Button title="Tamam" icon={Check} onPress={() => router.back()} style={{ marginTop: 14 }} />
      </Screen>
    );
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Stack.Screen options={{ title: isNew ? 'Yeni personel' : 'Kullanıcıyı düzenle' }} />
      <Screen>
        <Field label="Ad soyad" error={errors.name}>
          <TextField
            value={name}
            onChangeText={(t) => {
              setName(t);
              if (!emailTouched) setEmail(suggestEmail(t, EMAIL_DOMAIN));
              setErrors((x) => ({ ...x, name: undefined }));
            }}
            placeholder="Örn. Can Öztürk"
            autoCapitalize="words"
            autoFocus={isNew}
            invalid={Boolean(errors.name)}
          />
        </Field>
        <Field label="Kurumsal e-posta" error={errors.email} hint={isNew ? 'Ad soyaddan otomatik önerilir; değiştirebilirsiniz.' : undefined}>
          <TextField
            value={email}
            onChangeText={(t) => {
              setEmail(t);
              setEmailTouched(true);
              setErrors((x) => ({ ...x, email: undefined }));
            }}
            placeholder={`ad.soyad@${EMAIL_DOMAIN}`}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            invalid={Boolean(errors.email)}
          />
        </Field>
        <Field
          label="Rol ve yetki"
          hint={
            role === 'YONETICI'
              ? 'Tüm modüller ve yönetim paneli: personel, stok özeti, imzalı geçmiş, malzeme arşivleme.'
              : 'Tütün ve aroma modüllerinde kayıt girebilir; yönetim paneline erişemez.'
          }
        >
          {isSelf ? (
            <Text tone="muted">Kendi rolünüzü değiştiremezsiniz.</Text>
          ) : (
            <Segmented
              label="Rol"
              value={role}
              onChange={setRole}
              options={[
                { value: 'PERSONEL', label: 'Personel' },
                { value: 'YONETICI', label: 'Yönetici' },
              ]}
            />
          )}
        </Field>

        {!isNew && !isSelf ? (
          <Card style={{ marginBottom: 16, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: fonts.semibold }}>Hesap aktif</Text>
              <Text variant="caption" tone="muted">
                Pasif kullanıcı giriş yapamaz; geçmiş kayıtları korunur.
              </Text>
            </View>
            <Switch
              value={active}
              onValueChange={setActive}
              trackColor={{ true: c.primary, false: c.line }}
              thumbColor="#FFFFFF"
              accessibilityLabel="Hesap aktif"
            />
          </Card>
        ) : null}

        {isNew ? (
          <Text variant="caption" tone="muted" style={{ marginBottom: 14 }}>
            Kaydettiğinizde geçici bir şifre oluşturulur ve size gösterilir. Kullanıcı ilk girişte kendi şifresini belirler.
          </Text>
        ) : null}

        <Button title={isNew ? 'Personeli ekle' : 'Değişiklikleri kaydet'} icon={isNew ? UserPlus : Check} onPress={save} loading={api.isPending} />

        {!isNew && !isSelf && active ? (
          <Button
            title="Geçici şifre oluştur"
            icon={KeyRound}
            variant="soft"
            onPress={resetPassword}
            disabled={api.isPending}
            style={{ marginTop: 10 }}
          />
        ) : null}
      </Screen>
    </KeyboardAvoidingView>
  );
}
