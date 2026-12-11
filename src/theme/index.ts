import { useColorScheme } from 'react-native';

/** "Warm Slate & Deep Tobacco" paleti. */
const light = {
  bg: '#F8F9FA',
  card: '#FFFFFF',
  ink: '#14201A',
  muted: '#5E6A64',
  faint: '#8A958F',
  line: '#E4E8E6',
  field: '#FFFFFF',
  primary: '#1B4332', // buton zemini
  primaryText: '#1B4332', // zemin üstü yeşil metin
  onPrimary: '#FFFFFF',
  primarySoft: '#EAF2EC',
  accent: '#9C6644',
  accentSoft: '#F6EDE6',
  danger: '#D90429',
  dangerSoft: '#FDE8EB',
  track: '#EDF0EE',
  segment: '#ECEFED',
  segmentOn: '#FFFFFF',
  overlay: 'rgba(10,20,15,0.45)',
};

const dark: typeof light = {
  bg: '#0F1311',
  card: '#181E1B',
  ink: '#E8EDEA',
  muted: '#9BA7A1',
  faint: '#6F7A74',
  line: '#28312C',
  field: '#141917',
  primary: '#2D6A4F',
  primaryText: '#7FD1A6',
  onPrimary: '#FFFFFF',
  primarySoft: '#1C2A23',
  accent: '#D29A70',
  accentSoft: '#2A211B',
  danger: '#FF5C74',
  dangerSoft: '#33171C',
  track: '#222A26',
  segment: '#202824',
  segmentOn: '#34403A',
  overlay: 'rgba(0,0,0,0.6)',
};

export type Colors = typeof light;

export const fonts = {
  display: 'PlusJakartaSans_800ExtraBold',
  heading: 'PlusJakartaSans_700Bold',
  headingSemi: 'PlusJakartaSans_600SemiBold',
  body: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
} as const;

export const radius = { sm: 10, md: 14, lg: 18, xl: 24, pill: 999 } as const;
export const space = (n: number) => n * 4;
/** Tek elle kullanım: en küçük dokunma alanı. */
export const TOUCH = 48;

export function useTheme() {
  const scheme = useColorScheme();
  const isDark = scheme === 'dark';
  return { c: isDark ? dark : light, isDark };
}
