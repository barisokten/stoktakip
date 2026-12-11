import { KeyRound } from 'lucide-react-native';
import { useState } from 'react';

import { useToast } from '@/components/Toast';
import { Button } from '@/components/ui';
import { toUserMessage } from '@/lib/errors';
import { supabase } from '@/lib/supabase';
import { useAuth } from './AuthProvider';
import { isStrongPassword, PasswordFields } from './PasswordFields';

export function ChangePasswordForm({ onDone }: { onDone?: () => void }) {
  const toast = useToast();
  const { refreshProfile } = useAuth();
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    if (!isStrongPassword(pw)) return setError('Şifre kurallarını karşılamıyor.');
    if (pw !== pw2) return setError('Şifreler eşleşmiyor.');
    setBusy(true);
    setError(null);
    const { error: err } = await supabase.auth.updateUser({ password: pw });
    if (err) {
      setBusy(false);
      return setError(toUserMessage(err));
    }
    await supabase.rpc('mark_password_changed');
    await refreshProfile();
    setBusy(false);
    toast.success('Şifreniz güncellendi.');
    onDone?.();
  };

  return (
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
  );
}
