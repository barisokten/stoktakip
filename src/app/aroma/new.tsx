import { router } from 'expo-router';
import { Check } from 'lucide-react-native';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, View } from 'react-native';

import { useToast } from '@/components/Toast';
import { Button, Field, Screen, Segmented, TextField } from '@/components/ui';
import { useAromas, useCreateAroma } from '@/features/api';
import { QUEUED_NOTE, useOutbox } from '@/features/offline/OutboxProvider';
import { applyPendingToAromas } from '@/features/offline/pending';
import { useSignedForm } from '@/features/forms/useSignedForm';
import type { AmountUnit } from '@/lib/database.types';
import { toUserMessage } from '@/lib/errors';
import { parseAmount, roundTo, sanitizeAmountInput, unitLabel } from '@/lib/format';

export default function NewAromaScreen() {
  const toast = useToast();
  const create = useCreateAroma();
  const form = useSignedForm();
  const existing = useAromas(true);
  const { items: queued } = useOutbox();
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [unit, setUnit] = useState<AmountUnit>('L');
  const [errors, setErrors] = useState<{ name?: string; amount?: string }>({});

  const submit = async () => {
    const n = name.trim().replace(/\s+/g, ' ');
    const a = roundTo(parseAmount(amount), 3);
    const e: typeof errors = {};
    if (n.length < 2) e.name = 'Malzeme adını girin.';
    else if (
      applyPendingToAromas(existing.data ?? [], queued).some(
        (x) => x.name.toLocaleLowerCase('tr-TR') === n.toLocaleLowerCase('tr-TR'),
      )
    )
      e.name = 'Bu adla tanımlı bir malzeme zaten var.';
    if (!(a > 0)) e.amount = 'Başlangıç miktarı sıfırdan büyük olmalı.';
    setErrors(e);
    if (e.name || e.amount) return;
    const signed = await form.collect();
    if (!signed) return;
    try {
      const r = await create.mutateAsync({ ...signed, name: n, amount: a, unit });
      toast.success(r.status === 'synced' ? `${n} tanımlandı.` : `${n} tanımlandı. ${QUEUED_NOTE}`);
      router.back();
    } catch (err) {
      const msg = toUserMessage(err, 'Malzeme tanımlanamadı.');
      if ((err as { hint?: string }).hint === 'DUPLICATE_NAME') setErrors({ name: msg });
      else toast.error(msg);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen scrollEnabled={form.scrollEnabled}>
        <Field label="İlaç / aroma adı" error={errors.name}>
          <TextField
            value={name}
            onChangeText={(t) => {
              setName(t);
              setErrors((x) => ({ ...x, name: undefined }));
            }}
            placeholder="Örn. Karamel Aroması"
            autoCapitalize="words"
            maxLength={120}
            invalid={Boolean(errors.name)}
            autoFocus
          />
        </Field>
        <Field label="Birim">
          <Segmented
            label="Birim"
            value={unit}
            onChange={setUnit}
            options={[
              { value: 'L', label: 'Litre (L)' },
              { value: 'KG', label: 'Kilogram (kg)' },
            ]}
          />
        </Field>
        <Field label="Başlangıç toplam miktarı" error={errors.amount}>
          <TextField
            value={amount}
            onChangeText={(t) => {
              setAmount(sanitizeAmountInput(t, 3));
              setErrors((x) => ({ ...x, amount: undefined }));
            }}
            placeholder="0,000"
            keyboardType="decimal-pad"
            suffix={unitLabel(unit)}
            numeric
            invalid={Boolean(errors.amount)}
          />
        </Field>
        {form.fields('Tanımlayan (ad soyad)')}
        <View style={{ marginTop: 4 }}>
          <Button title="Tanımla ve kaydet" icon={Check} onPress={submit} loading={create.isPending} />
        </View>
      </Screen>
    </KeyboardAvoidingView>
  );
}
