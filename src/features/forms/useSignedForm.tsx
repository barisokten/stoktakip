import { useCallback, useRef, useState } from 'react';

import { DateTimeField } from '@/components/DateTimeField';
import { useEventTime } from '@/components/useEventTime';
import { PersonPicker } from '@/components/PersonPicker';
import { SignaturePad, type SignaturePadHandle } from '@/components/SignaturePad';
import { Field } from '@/components/ui';
import { usePeopleNames, type SignedInput } from '@/features/api';
import { useAuth } from '@/features/auth/AuthProvider';

/**
 * Her denetim kaydında ortak olan alanlar: tarih-saat, işlemi yapan kişi ve dijital imza.
 * `scrollEnabled` imza atılırken sayfanın kaymasını engellemek için ScrollView'a verilir.
 */
export function useSignedForm() {
  const { profile } = useAuth();
  const people = usePeopleNames();
  const time = useEventTime();
  const [personName, setPersonName] = useState(profile?.full_name ?? '');
  const padRef = useRef<SignaturePadHandle>(null);
  const [signatureError, setSignatureError] = useState<string | null>(null);
  const [scrollEnabled, setScrollEnabled] = useState(true);

  const onDrawingChange = useCallback((drawing: boolean) => setScrollEnabled(!drawing), []);
  const onSignatureChange = useCallback((empty: boolean) => {
    if (!empty) setSignatureError(null);
  }, []);

  /** Ortak alanları doğrular; eksikse null döner ve hatayı gösterir. */
  const collect = useCallback(async (): Promise<SignedInput | null> => {
    if (!profile) return null;
    const base64 = await padRef.current?.toBase64();
    if (!base64) {
      setSignatureError('Kaydetmeden önce imza atın.');
      return null;
    }
    return { userId: profile.id, signatureBase64: base64, date: time.resolve(), personName: personName.trim() };
  }, [personName, profile, time]);

  const reset = useCallback(() => {
    padRef.current?.clear();
    time.reset();
    setSignatureError(null);
  }, [time]);

  const names = people.data.length ? people.data : profile ? [profile.full_name] : [];

  const fields = (personLabel: string, timeLabel = 'İşlem tarihi ve saati') => (
    <>
      <Field label={timeLabel}>
        <DateTimeField time={time} />
      </Field>
      <Field label={personLabel}>
        <PersonPicker value={personName} onChange={setPersonName} names={names} label={personLabel} />
      </Field>
      <Field label="Dijital imza" error={signatureError}>
        <SignaturePad
          ref={padRef}
          onDrawingChange={onDrawingChange}
          onChange={onSignatureChange}
          invalid={Boolean(signatureError)}
        />
      </Field>
    </>
  );

  return { fields, collect, reset, scrollEnabled };
}
