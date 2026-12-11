import { router, Stack, useLocalSearchParams } from 'expo-router';
import { Archive, ArchiveRestore, Check } from 'lucide-react-native';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, View } from 'react-native';

import { ActivityRow } from '@/components/ActivityRow';
import { useToast } from '@/components/Toast';
import {
  Button,
  Card,
  ErrorState,
  Field,
  levelOf,
  Loading,
  ProgressBar,
  Screen,
  SectionHeader,
  Segmented,
  Text,
  TextField,
} from '@/components/ui';
import { useArchiveAroma, useAroma, useAromaLogs, useAromaMovement } from '@/features/api';
import { QUEUED_NOTE, useOutbox } from '@/features/offline/OutboxProvider';
import { applyPendingToAromas, toPendingActivity } from '@/features/offline/pending';
import { useAuth } from '@/features/auth/AuthProvider';
import { useSignedForm } from '@/features/forms/useSignedForm';
import type { ActivityItem, Aroma, AromaLog } from '@/lib/database.types';
import { toUserMessage } from '@/lib/errors';
import { formatAmount, formatNumber, parseAmount, roundTo, sanitizeAmountInput, unitLabel } from '@/lib/format';
import { useSignatureUrls } from '@/lib/signatures';
import { fonts, useTheme } from '@/theme';

type Mode = 'USE' | 'RESTOCK';

const toActivity = (l: AromaLog, a: Aroma): ActivityItem => ({
  id: l.id,
  kind: 'AROMA',
  action: l.action_type,
  subject_code: a.id,
  subject: l.action_type === 'USED' ? 'Harcama' : l.action_type === 'RESTOCKED' ? 'Stok eklendi' : 'Tanımlandı',
  amount: l.amount,
  unit: a.unit,
  remaining_after: l.remaining_after,
  occurred_at: l.action_date,
  actor_name: l.user_name,
  signature_path: l.signature_path,
  created_by: l.created_by,
  created_at: l.created_at,
});

export default function AromaDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const aroma = useAroma(id);
  const logs = useAromaLogs(id);
  const { items: queued } = useOutbox();
  // Bekleyen işlemler dahil güncel hâl; çevrimdışı tanımlanan malzeme de burada bulunur.
  const view = applyPendingToAromas(aroma.data ? [aroma.data] : [], queued).find((a) => a.id === id);
  const pendingLogs = queued
    .filter((i) => (i.kind === 'AROMA_USE' || i.kind === 'AROMA_RESTOCK' ? i.aromaId === id : i.kind === 'AROMA_CREATE' && i.id === id))
    .map(toPendingActivity)
    .reverse();

  return (
    <>
      <Stack.Screen options={{ title: view?.name ?? '' }} />
      {!view && aroma.isPending ? (
        <Loading />
      ) : !view ? (
        <View style={{ padding: 16 }}>
          <ErrorState message={aroma.isError ? toUserMessage(aroma.error) : 'Malzeme bulunamadı.'} onRetry={() => void aroma.refetch()} />
        </View>
      ) : (
        <Detail aroma={view} pendingLogs={pendingLogs} logs={logs.data ?? []} logsLoading={logs.isPending && !pendingLogs.length} onRefresh={() => {
          void aroma.refetch();
          void logs.refetch();
        }} refreshing={aroma.isRefetching || logs.isRefetching} />
      )}
    </>
  );
}

function Detail({
  aroma: a,
  pendingLogs,
  logs,
  logsLoading,
  onRefresh,
  refreshing,
}: {
  aroma: Aroma & { pendingCount?: number };
  pendingLogs: ReturnType<typeof toPendingActivity>[];
  logs: AromaLog[];
  logsLoading: boolean;
  onRefresh: () => void;
  refreshing: boolean;
}) {
  const { c } = useTheme();
  const toast = useToast();
  const { isAdmin } = useAuth();
  const form = useSignedForm();
  const move = useAromaMovement();
  const archive = useArchiveAroma();
  const sigs = useSignatureUrls(logs.map((l) => l.signature_path));
  const [mode, setMode] = useState<Mode>('USE');
  const [amount, setAmount] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [formKey, setFormKey] = useState(0);

  const u = unitLabel(a.unit);
  const typed = parseAmount(amount);
  const value = Number.isFinite(typed) ? typed : 0;
  const after = roundTo(mode === 'USE' ? a.remaining_amount - value : a.remaining_amount + value, 3);
  const over = mode === 'USE' && after < 0;

  const submit = async () => {
    const v = roundTo(parseAmount(amount), 3);
    if (!(v > 0)) return setError(mode === 'USE' ? 'Harcanan miktarı girin.' : 'Eklenen miktarı girin.');
    if (mode === 'USE' && v > a.remaining_amount) return setError(`Kalan miktar yalnızca ${formatAmount(a.remaining_amount, a.unit, 3)}.`);
    const signed = await form.collect();
    if (!signed) return;
    try {
      const expected = roundTo(mode === 'USE' ? a.remaining_amount - v : a.remaining_amount + v, 3);
      const r = await move.mutateAsync({ ...signed, aroma: a, amount: v, kind: mode });
      const msg =
        mode === 'USE'
          ? `${formatNumber(v, 3)} ${u} düşüldü. Kalan: ${formatNumber(expected, 3)} ${u}`
          : `${formatNumber(v, 3)} ${u} eklendi. Yeni stok: ${formatNumber(expected, 3)} ${u}`;
      toast.success(r.status === 'synced' ? msg : `${msg}. ${QUEUED_NOTE}`);
      setAmount('');
      form.reset();
      setFormKey((k) => k + 1);
    } catch (e) {
      toast.error(toUserMessage(e, 'Kayıt yapılamadı.'));
    }
  };

  const toggleArchive = async () => {
    try {
      await archive.mutateAsync({ aromaId: a.id, archived: !a.is_archived });
      toast.success(a.is_archived ? 'Malzeme arşivden çıkarıldı.' : 'Malzeme arşivlendi. Geçmiş kayıtları korunur.');
      if (!a.is_archived) router.back();
    } catch (e) {
      toast.error(toUserMessage(e));
    }
  };

  const ratio = a.initial_amount > 0 ? a.remaining_amount / a.initial_amount : 0;

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen scrollEnabled={form.scrollEnabled} refreshing={refreshing} onRefresh={onRefresh}>
        <View style={{ marginBottom: 14, gap: 8 }}>
          <ProgressBar ratio={ratio} level={levelOf(a.remaining_amount, a.initial_amount)} />
          <Text variant="caption" tone="muted">
            Başlangıç {formatAmount(a.initial_amount, a.unit, 3)} · %{Math.round(ratio * 100)} kaldı
          </Text>
        </View>

        {a.is_archived ? (
          <Card style={{ marginBottom: 14 }}>
            <Text tone="muted">Bu malzeme arşivde. Yeni hareket girmek için önce arşivden çıkarın.</Text>
          </Card>
        ) : (
          <>
            <View style={[styles.calc, { backgroundColor: c.primarySoft }]} accessibilityLiveRegion="polite">
              <View style={styles.calcRow}>
                <Cell label="Mevcut" value={formatNumber(a.remaining_amount, 3)} />
                <Text style={{ color: c.muted, fontSize: 22 }}>{mode === 'USE' ? '−' : '+'}</Text>
                <Cell label={mode === 'USE' ? 'Harcanan' : 'Eklenen'} value={formatNumber(value, 3)} />
              </View>
              <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: c.line, marginVertical: 10 }} />
              <Text variant="caption" tone="muted" style={{ textAlign: 'center' }}>
                {mode === 'USE' ? 'Harcama sonrası kalan' : 'Ekleme sonrası stok'}
              </Text>
              <Text
                variant="bigNumber"
                style={{ textAlign: 'center', color: over ? c.danger : c.ink }}
                numberOfLines={1}
                adjustsFontSizeToFit
              >
                {formatNumber(after, 3)} {u}
              </Text>
            </View>

            <Card key={formKey}>
              <Field label="İşlem">
                <Segmented
                  label="İşlem türü"
                  value={mode}
                  onChange={(m) => {
                    setMode(m);
                    setError(null);
                  }}
                  options={[
                    { value: 'USE', label: 'Harcama' },
                    { value: 'RESTOCK', label: 'Stok ekle' },
                  ]}
                />
              </Field>
              <Field label={mode === 'USE' ? 'Harcanan miktar' : 'Eklenen miktar'} error={error ?? (over ? 'Kalan miktardan fazla harcanamaz.' : null)}>
                <TextField
                  value={amount}
                  onChangeText={(t) => {
                    setAmount(sanitizeAmountInput(t, 3));
                    setError(null);
                  }}
                  placeholder="0,000"
                  keyboardType="decimal-pad"
                  suffix={u}
                  numeric
                  invalid={Boolean(error) || over}
                />
              </Field>
              {form.fields('İşlemi yapan (ad soyad)')}
              <Button
                title={mode === 'USE' ? 'Harcamayı kaydet' : 'Stok eklemeyi kaydet'}
                icon={Check}
                variant={mode === 'USE' ? 'accent' : 'primary'}
                onPress={submit}
                loading={move.isPending}
                disabled={over}
              />
            </Card>
          </>
        )}

        <SectionHeader title="Hareket kaydı" right={`${logs.length + pendingLogs.length} işlem`} />
        {pendingLogs.length ? (
          <Card style={{ paddingVertical: 4, marginBottom: 12 }}>
            {pendingLogs.map((p, i) => (
              <ActivityRow key={p.id} item={p} first={i === 0} />
            ))}
          </Card>
        ) : null}
        {logsLoading ? (
          <Loading />
        ) : logs.length === 0 ? null : (
          <Card style={{ paddingVertical: 4 }}>
            {logs.map((l, i) => (
              <ActivityRow key={l.id} item={toActivity(l, a)} first={i === 0} signatureUrl={sigs.data?.[l.signature_path]} />
            ))}
          </Card>
        )}

        {isAdmin ? (
          <Button
            title={a.is_archived ? 'Arşivden çıkar' : 'Malzemeyi arşivle'}
            icon={a.is_archived ? ArchiveRestore : Archive}
            variant={a.is_archived ? 'soft' : 'dangerSoft'}
            onPress={toggleArchive}
            loading={archive.isPending}
            style={{ marginTop: 20 }}
          />
        ) : null}
      </Screen>
    </KeyboardAvoidingView>
  );
}

function Cell({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flex: 1, alignItems: 'center' }}>
      <Text variant="caption" tone="muted">
        {label}
      </Text>
      <Text style={{ fontFamily: fonts.heading, fontSize: 20, fontVariant: ['tabular-nums'] }} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  calc: { borderRadius: 18, padding: 14, marginBottom: 14 },
  calcRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});
