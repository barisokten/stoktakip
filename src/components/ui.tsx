import type { LucideIcon } from 'lucide-react-native';
import { forwardRef, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text as RNText,
  TextInput,
  View,
  type PressableProps,
  type ScrollViewProps,
  type StyleProp,
  type TextInputInstance,
  type TextInputProps,
  type TextProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { fonts, radius, TOUCH, useTheme } from '@/theme';
import { SyncBanner } from './SyncBanner';

/* ------------------------------- Metin ------------------------------- */

type Variant = 'display' | 'title' | 'heading' | 'body' | 'label' | 'caption' | 'number' | 'bigNumber';

const variantStyle: Record<Variant, TextStyle> = {
  display: { fontFamily: fonts.display, fontSize: 30, lineHeight: 34, letterSpacing: -0.4 },
  title: { fontFamily: fonts.heading, fontSize: 22, lineHeight: 28, letterSpacing: -0.2 },
  heading: { fontFamily: fonts.heading, fontSize: 17, lineHeight: 22 },
  body: { fontFamily: fonts.body, fontSize: 16, lineHeight: 23 },
  label: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 18 },
  caption: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 18 },
  number: { fontFamily: fonts.semibold, fontSize: 16, fontVariant: ['tabular-nums'] },
  bigNumber: { fontFamily: fonts.display, fontSize: 36, lineHeight: 40, fontVariant: ['tabular-nums'], letterSpacing: -0.5 },
};

export function Text({
  variant = 'body',
  tone = 'ink',
  style,
  ...rest
}: TextProps & { variant?: Variant; tone?: 'ink' | 'muted' | 'primary' | 'accent' | 'danger' | 'onPrimary' }) {
  const { c } = useTheme();
  const color = {
    ink: c.ink, muted: c.muted, primary: c.primaryText, accent: c.accent, danger: c.danger, onPrimary: c.onPrimary,
  }[tone];
  return <RNText maxFontSizeMultiplier={1.4} style={[variantStyle[variant], { color }, style]} {...rest} />;
}

/* ------------------------------- Ekran ------------------------------- */

export function Screen({
  children,
  refreshing,
  onRefresh,
  contentStyle,
  scrollEnabled = true,
  header,
  ...rest
}: ScrollViewProps & {
  refreshing?: boolean;
  onRefresh?: () => void;
  contentStyle?: StyleProp<ViewStyle>;
  header?: ReactNode;
}) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      {header}
      <ScrollView
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        automaticallyAdjustKeyboardInsets
        scrollEnabled={scrollEnabled}
        contentContainerStyle={[{ padding: 16, paddingBottom: 32 + insets.bottom * 0 }, contentStyle]}
        refreshControl={
          onRefresh ? (
            <RefreshControl refreshing={Boolean(refreshing)} onRefresh={onRefresh} tintColor={c.primaryText} colors={[c.primary]} />
          ) : undefined
        }
        {...rest}
      >
        {children}
      </ScrollView>
    </View>
  );
}

/** Sekme ekranlarının üst başlığı (güvenli alan dahil). */
export function TopBar({ title, subtitle, right, left }: { title: string; subtitle?: string; right?: ReactNode; left?: ReactNode }) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ backgroundColor: c.bg }}>
    <View style={[styles.topbar, { paddingTop: insets.top + 12 }]}>
      {left}
      <View style={{ flex: 1 }}>
        <Text variant="title" accessibilityRole="header" numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text variant="caption" tone="muted" numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {right}
    </View>
    <SyncBanner />
    </View>
  );
}

/* ------------------------------- Kart ------------------------------- */

export function Card({ children, style, padded = true }: { children: ReactNode; style?: StyleProp<ViewStyle>; padded?: boolean }) {
  const { c, isDark } = useTheme();
  return (
    <View
      style={[
        styles.card,
        { backgroundColor: c.card, borderColor: c.line, padding: padded ? 16 : 0 },
        !isDark && styles.shadow,
        style,
      ]}
    >
      {children}
    </View>
  );
}

export function SectionHeader({ title, right }: { title: string; right?: ReactNode }) {
  return (
    <View style={styles.section}>
      <Text variant="heading" accessibilityRole="header">
        {title}
      </Text>
      {typeof right === 'string' ? (
        <Text variant="caption" tone="muted">
          {right}
        </Text>
      ) : (
        right
      )}
    </View>
  );
}

/* ------------------------------- Buton ------------------------------- */

type ButtonProps = Omit<PressableProps, 'style' | 'children'> & {
  title: string;
  icon?: LucideIcon;
  variant?: 'primary' | 'accent' | 'soft' | 'danger' | 'dangerSoft' | 'ghost';
  size?: 'lg' | 'md';
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
  full?: boolean;
};

export function Button({ title, icon: Icon, variant = 'primary', size = 'lg', loading, disabled, style, full = true, ...rest }: ButtonProps) {
  const { c } = useTheme();
  const pal = {
    primary: [c.primary, c.onPrimary],
    accent: [c.accent, '#FFFFFF'],
    soft: [c.primarySoft, c.primaryText],
    danger: [c.danger, '#FFFFFF'],
    dangerSoft: [c.dangerSoft, c.danger],
    ghost: ['transparent', c.accent],
  }[variant] as [string, string];
  const isDisabled = disabled || loading;
  const off = isDisabled && !loading;
  const [bg, fg] = off ? [c.segment, c.faint] : pal;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: Boolean(isDisabled), busy: Boolean(loading) }}
      disabled={isDisabled}
      hitSlop={6}
      style={({ pressed }) => [
        styles.btn,
        {
          backgroundColor: bg,
          minHeight: size === 'lg' ? 54 : TOUCH,
          paddingHorizontal: size === 'lg' ? 20 : 14,
          alignSelf: full ? 'stretch' : 'flex-start',
          transform: [{ scale: pressed ? 0.985 : 1 }],
        },
        style,
      ]}
      {...rest}
    >
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <>
          {Icon ? <Icon size={20} color={fg} strokeWidth={2.2} /> : null}
          <Text style={{ color: fg, fontFamily: fonts.bold, fontSize: size === 'lg' ? 16 : 14 }}>{title}</Text>
        </>
      )}
    </Pressable>
  );
}

export function IconButton({
  icon: Icon,
  label,
  onPress,
  tone = 'soft',
}: {
  icon: LucideIcon;
  label: string;
  onPress: () => void;
  tone?: 'soft' | 'primary';
}) {
  const { c } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={4}
      style={({ pressed }) => [
        styles.iconBtn,
        { backgroundColor: tone === 'primary' ? c.primary : c.primarySoft, opacity: pressed ? 0.7 : 1 },
      ]}
    >
      <Icon size={22} color={tone === 'primary' ? c.onPrimary : c.primaryText} strokeWidth={2.1} />
    </Pressable>
  );
}

/* ------------------------------- Form ------------------------------- */

export function Field({ label, error, hint, children }: { label: string; error?: string | null; hint?: string; children: ReactNode }) {
  return (
    <View style={{ marginBottom: 16 }}>
      <Text variant="label" tone="muted" style={{ marginBottom: 6 }}>
        {label}
      </Text>
      {children}
      {error ? (
        <Text variant="caption" tone="danger" style={{ marginTop: 6 }} accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : hint ? (
        <Text variant="caption" tone="muted" style={{ marginTop: 6 }}>
          {hint}
        </Text>
      ) : null}
    </View>
  );
}

export const TextField = forwardRef<TextInputInstance, TextInputProps & { suffix?: string; invalid?: boolean; numeric?: boolean }>(
  function TextField({ suffix, invalid, numeric, style, onFocus, onBlur, ...rest }, ref) {
    const { c } = useTheme();
    const [focused, setFocused] = useState(false);
    return (
      <View
        style={[
          styles.inputWrap,
          { backgroundColor: c.field, borderColor: invalid ? c.danger : focused ? c.primaryText : c.line },
        ]}
      >
        <TextInput
          ref={ref}
          placeholderTextColor={c.faint}
          selectionColor={c.primaryText}
          style={[
            styles.input,
            { color: c.ink, fontFamily: numeric ? fonts.semibold : fonts.body, fontSize: numeric ? 20 : 16 },
            numeric && { fontVariant: ['tabular-nums'] },
            Platform.OS === 'web' && ({ outlineStyle: 'none' } as object),
            style,
          ]}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          {...rest}
        />
        {suffix ? (
          <Text variant="label" tone="muted" style={{ marginLeft: 8, fontSize: 15 }}>
            {suffix}
          </Text>
        ) : null}
      </View>
    );
  },
);

/* --------------------------- Seçim kontrolleri --------------------------- */

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
}) {
  const { c } = useTheme();
  return (
    <View accessibilityRole="tablist" accessibilityLabel={label} style={[styles.segment, { backgroundColor: c.segment }]}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => onChange(o.value)}
            style={[styles.segBtn, on && [{ backgroundColor: c.segmentOn }, styles.shadow]]}
          >
            <Text style={{ fontFamily: fonts.bold, fontSize: 14, color: on ? c.ink : c.muted }} numberOfLines={1}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Chip({ label, selected, onPress, icon: Icon }: { label: string; selected?: boolean; onPress: () => void; icon?: LucideIcon }) {
  const { c } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: Boolean(selected) }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        {
          borderColor: selected ? c.accent : c.line,
          backgroundColor: selected ? c.accentSoft : c.card,
          opacity: pressed ? 0.75 : 1,
        },
      ]}
    >
      {Icon ? <Icon size={16} color={selected ? c.accent : c.muted} /> : null}
      <Text style={{ fontFamily: fonts.semibold, fontSize: 14, color: selected ? c.accent : c.ink }}>{label}</Text>
    </Pressable>
  );
}

/* --------------------------- Göstergeler --------------------------- */

export type Level = 'ok' | 'low' | 'critical';
export const levelOf = (remaining: number, initial: number): Level => {
  const r = initial > 0 ? remaining / initial : 0;
  return r < 0.2 ? 'critical' : r < 0.4 ? 'low' : 'ok';
};

export function ProgressBar({ ratio, level = 'ok', height = 10 }: { ratio: number; level?: Level; height?: number }) {
  const { c } = useTheme();
  const color = level === 'critical' ? c.danger : level === 'low' ? c.accent : c.primary;
  const pct = Math.max(0, Math.min(1, ratio)) * 100;
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: Math.round(pct) }}
      style={{ height, borderRadius: 99, backgroundColor: c.track, overflow: 'hidden' }}
    >
      <View style={{ width: `${pct}%`, height: '100%', borderRadius: 99, backgroundColor: color }} />
    </View>
  );
}

export function Badge({ label, tone = 'primary' }: { label: string; tone?: 'primary' | 'accent' | 'danger' | 'muted' }) {
  const { c } = useTheme();
  const [bg, fg] = {
    primary: [c.primarySoft, c.primaryText],
    accent: [c.accentSoft, c.accent],
    danger: [c.dangerSoft, c.danger],
    muted: [c.segment, c.muted],
  }[tone];
  return (
    <View style={{ backgroundColor: bg, borderRadius: 99, paddingHorizontal: 10, paddingVertical: 4, alignSelf: 'flex-start' }}>
      <Text style={{ color: fg, fontFamily: fonts.bold, fontSize: 12 }}>{label}</Text>
    </View>
  );
}

export function IconBox({ icon: Icon, tone = 'primary', size = 44 }: { icon: LucideIcon; tone?: 'primary' | 'accent' | 'danger'; size?: number }) {
  const { c } = useTheme();
  const [bg, fg] = { primary: [c.primarySoft, c.primaryText], accent: [c.accentSoft, c.accent], danger: [c.dangerSoft, c.danger] }[tone];
  return (
    <View style={{ width: size, height: size, borderRadius: 14, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
      <Icon size={size * 0.5} color={fg} strokeWidth={2} />
    </View>
  );
}

export function Avatar({ name, admin, size = 44 }: { name: string; admin?: boolean; size?: number }) {
  const { c } = useTheme();
  const initialsText = name
    .trim()
    .split(/\s+/)
    .map((w) => w[0] ?? '')
    .slice(0, 2)
    .join('')
    .toLocaleUpperCase('tr-TR');
  return (
    <View
      style={{
        width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center',
        backgroundColor: admin ? c.primary : c.accentSoft,
      }}
    >
      <Text style={{ fontFamily: fonts.bold, fontSize: size * 0.34, color: admin ? c.onPrimary : c.accent }}>{initialsText}</Text>
    </View>
  );
}

export function Loading({ label = 'Yükleniyor…' }: { label?: string }) {
  const { c } = useTheme();
  return (
    <View style={{ paddingVertical: 32, alignItems: 'center', gap: 10 }} accessibilityLabel={label}>
      <ActivityIndicator color={c.primaryText} />
      <Text variant="caption" tone="muted">
        {label}
      </Text>
    </View>
  );
}

export function EmptyState({ icon: Icon, title, text, action }: { icon: LucideIcon; title: string; text?: string; action?: ReactNode }) {
  const { c } = useTheme();
  return (
    <View style={{ alignItems: 'center', paddingVertical: 28, paddingHorizontal: 16, gap: 8 }}>
      <View style={{ width: 56, height: 56, borderRadius: 18, backgroundColor: c.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
        <Icon size={26} color={c.primaryText} />
      </View>
      <Text variant="heading" style={{ textAlign: 'center' }}>
        {title}
      </Text>
      {text ? (
        <Text variant="caption" tone="muted" style={{ textAlign: 'center', maxWidth: 280 }}>
          {text}
        </Text>
      ) : null}
      {action}
    </View>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  const { c } = useTheme();
  return (
    <View style={{ padding: 16, borderRadius: radius.lg, backgroundColor: c.dangerSoft, gap: 10 }}>
      <Text tone="danger" style={{ fontFamily: fonts.semibold }}>
        {message}
      </Text>
      <Button title="Tekrar dene" variant="dangerSoft" size="md" full={false} onPress={onRetry} />
    </View>
  );
}

const styles = StyleSheet.create({
  topbar: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingBottom: 10 },
  card: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth * 2 },
  shadow: { shadowColor: '#0B1A12', shadowOpacity: 0.06, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 1 },
  section: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginTop: 24, marginBottom: 10, marginHorizontal: 2 },
  btn: { borderRadius: radius.md + 2, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  iconBtn: { width: TOUCH, height: TOUCH, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  inputWrap: { minHeight: 54, borderWidth: 1.5, borderRadius: radius.md, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14 },
  input: { flex: 1, minWidth: 0, minHeight: 52, paddingVertical: 0 },
  segment: { flexDirection: 'row', padding: 4, borderRadius: radius.lg, gap: 4 },
  segBtn: { flex: 1, minHeight: 46, borderRadius: radius.md - 2, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  chip: { minHeight: 44, borderRadius: 99, borderWidth: 1.5, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 6 },
});
