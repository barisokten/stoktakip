import { Check, PackageOpen } from 'lucide-react-native';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, View } from 'react-native';

import { ActivityRow } from '@/components/ActivityRow';
import { useToast } from '@/components/Toast';
import { Button, Card, Chip, EmptyState, ErrorState, Field, Loading, Screen, SectionHeader, Segmented, Text, TextField, TopBar } from '@/components/ui';
import { useRecordTobacco, useTobaccoStock, useTobaccoTransactions } from '@/features/api';
import { useSignedForm } from '@/features/forms/useSignedForm';
import type { ActivityItem, MovementType, TobaccoTransaction, TobaccoType } from '@/lib/database.types';
import { toUserMessage } from '@/lib/errors';
import { formatNumber, parseAmount, roundTo, sanitizeAmountInput } from '@/lib/format';
import { useSignatureUrls } from '@/lib/signatures';
import { fonts, useTheme } from '@/theme';

const TYPE_LABEL: Record<TobaccoType, string> = { CHOPPED: 'Doğranmış', LEAF: 'Yaprak' };

const toActivity = (t: TobaccoTransaction): ActivityItem => ({
  id: t.id,
  kind: 'TOBACCO',
  action: t.movement_type,
  subject_code: t.tobacco_type,
  subject: `${TYPE_LABEL[t.tobacco_type]} tütün`,
  amount: t.amount_kg,
  unit: 'KG',
  remaining_after: null,
  occurred_at: t.transaction_date,
  actor_name: t.receiver_name,
  signature_path: t.signature_path,
  created_by: t.created_by,
  created_at: t.created_at,
});

export default function TobaccoScreen() {
  const { c } = useTheme();
  const toast = useToast();
  const [movement, setMovement] = useState<MovementType>('IN');
  const [type, setType] = useState<TobaccoType>('CHOPPED');
  const [amount, setAmount] = useState('');
  const [amountError, setAmountError] = useState<string | null>(null);
  const [formKey, setFormKey] = useState(0);

  const stock = useTobaccoStock();
  const list = useTobaccoTransactions(movement, type);
  const record = useRecordTobacco();
  const form = useSignedForm();
  const sigs = useSignatureUrls((list.data ?? []).map((t) => t.signature_path));

  const out = movement === 'OUT';
  const available = stock.data?.[type].net_kg ?? 0;

  const submit = async () => {
    const kg = roundTo(parseAmount(amount), 2);
    if (!(kg > 0)) {
      setAmountError('Geçerli bir miktar girin (örn. 125,50).');
      return;
    }
    if (out && stock.data && kg > available) {
      setAmountError(`Depoda yalnızca ${formatNumber(available)} kg ${TYPE_LABEL[type].toLocaleLowerCase('tr-TR')} tütün var.`);
      return;
    }
    const signed = await form.collect();
    if (!signed) return;
    try {
      await record.mutateAsync({ ...signed, movement, type, amountKg: kg });
      toast.success(`${formatNumber(kg)} kg ${TYPE_LABEL[type].toLocaleLowerCase('tr-TR')} tütün ${out ? 'çıkışı' : 'girişi'} kaydedildi.`);
      setAmount('');
      form.reset();
      setFormKey((k) => k + 1);
    } catch (e) {
      toast.error(toUserMessage(e, 'Kayıt yapılamadı. Lütfen tekrar deneyin.'));
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen
        header={<TopBar title="Tütün" subtitle="Stok ve sevkiyat kayıtları" />}
        scrollEnabled={form.scrollEnabled}
        refreshing={stock.isRefetching || list.isRefetching}
        onRefresh={() => {
          void stock.refetch();
          void list.refetch();
        }}
        contentStyle={{ paddingTop: 4 }}
      >
        <Segmented
          label="Hareket türü"
          value={movement}
          onChange={(v) => {
            setMovement(v);
            setAmountError(null);
          }}
          options={[
            { value: 'IN', label: 'Stok (Gelen)' },
            { value: 'OUT', label: 'Giden Ürün' },
          ]}
        />
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 12, flexWrap: 'wrap' }} accessibilityRole="radiogroup">
          {(['CHOPPED', 'LEAF'] as const).map((t) => (
            <Chip
              key={t}
              label={`${TYPE_LABEL[t]} Tütün`}
              selected={type === t}
              onPress={() => {
                setType(t);
                setAmountError(null);
              }}
            />
          ))}
        </View>

        <View style={styles.tiles}>
          {(['CHOPPED', 'LEAF'] as const).map((t) => {
            const on = t === type;
            return (
              <View
                key={t}
                style={[styles.tile, { backgroundColor: on ? c.primarySoft : c.card, borderColor: on ? c.primary : c.line }]}
              >
                <Text variant="caption" tone="muted">
                  {TYPE_LABEL[t]} · depoda
                </Text>
                <Text style={{ fontFamily: fonts.heading, fontSize: 21, fontVariant: ['tabular-nums'] }} numberOfLines={1} adjustsFontSizeToFit>
                  {stock.data ? `${formatNumber(stock.data[t].net_kg)} kg` : '—'}
                </Text>
              </View>
            );
          })}
        </View>

        <Card key={formKey}>
          <Text variant="heading" style={{ fontSize: 18, marginBottom: 16 }}>
            {out ? 'Sevk / üretime çıkış' : 'Depoya giriş'} · {TYPE_LABEL[type]}
          </Text>
          <Field
            label="Tütün miktarı"
            error={amountError}
            hint={out && stock.data ? `Çıkışa uygun: ${formatNumber(available)} kg` : undefined}
          >
            <TextField
              value={amount}
              onChangeText={(t) => {
                setAmount(sanitizeAmountInput(t, 2));
                setAmountError(null);
              }}
              placeholder="0,00"
              keyboardType="decimal-pad"
              suffix="kg"
              numeric
              invalid={Boolean(amountError)}
              accessibilityLabel="Tütün miktarı, kilogram"
            />
          </Field>
          {form.fields(out ? 'İşlemi yapan (ad soyad)' : 'Teslim alan (ad soyad)', out ? 'İşlem tarihi ve saati' : 'Geliş tarihi ve saati')}
          <Button
            title="Kaydet"
            icon={Check}
            variant={out ? 'accent' : 'primary'}
            onPress={submit}
            loading={record.isPending}
          />
        </Card>

        <SectionHeader
          title={out ? 'Son çıkışlar' : 'Son girişler'}
          right={list.data ? `${list.data.length} kayıt` : undefined}
        />
        {list.isPending ? (
          <Loading />
        ) : list.isError ? (
          <ErrorState message={toUserMessage(list.error)} onRetry={() => void list.refetch()} />
        ) : list.data.length === 0 ? (
          <Card>
            <EmptyState icon={PackageOpen} title="Henüz kayıt yok" text="İlk kaydı yukarıdaki formdan ekleyin." />
          </Card>
        ) : (
          <Card style={{ paddingVertical: 4 }}>
            {list.data.map((t, i) => (
              <ActivityRow key={t.id} item={toActivity(t)} first={i === 0} signatureUrl={sigs.data?.[t.signature_path]} />
            ))}
          </Card>
        )}
      </Screen>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  tiles: { flexDirection: 'row', gap: 10, marginVertical: 14 },
  tile: { flex: 1, borderRadius: 16, borderWidth: 1.5, paddingHorizontal: 14, paddingVertical: 12 },
});
