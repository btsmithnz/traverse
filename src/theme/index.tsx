import { createContext, ReactNode, useContext, useMemo } from 'react';
import { TextStyle, useColorScheme } from 'react-native';

import { useRecorder } from '@/recording/recorder';
import { useSettings } from '@/state/settings';

/**
 * Traverse design tokens.
 *
 * Dark is true OLED black — pixels off, so it saves battery and doesn't glow
 * at dawn. The accent is a turf-marker chartreuse: it reads in direct sun and
 * on black, and it's the colour of "on target". Light mode is a high-contrast
 * daylight palette, not a pastel one, because it exists for bright sun.
 */
export type Palette = {
  scheme: 'dark' | 'light';
  bg: string;
  surface: string;
  surfaceHi: string;
  line: string;
  lineStrong: string;
  text: string;
  textDim: string;
  textFaint: string;
  accent: string;
  /** Accent used as text/icon on `bg` (accessible contrast in both schemes). */
  accentInk: string;
  onAccent: string;
  accentSoft: string;
  rec: string;
  recSoft: string;
  warn: string;
  warnSoft: string;
  danger: string;
  /** Map path colours (drawn over satellite imagery in both schemes). */
  path: string;
  swath: string;
};

export const dark: Palette = {
  scheme: 'dark',
  bg: '#000000',
  surface: '#0D0E0C',
  surfaceHi: '#171915',
  line: '#1F221C',
  lineStrong: '#2E322A',
  text: '#F3F6EE',
  textDim: '#9BA294',
  textFaint: '#5E6458',
  accent: '#C8F031',
  accentInk: '#C8F031',
  onAccent: '#0A0C05',
  accentSoft: 'rgba(200,240,49,0.14)',
  rec: '#FF4B3E',
  recSoft: 'rgba(255,75,62,0.16)',
  warn: '#FFB224',
  warnSoft: 'rgba(255,178,36,0.16)',
  danger: '#FF4B3E',
  path: '#C8F031',
  swath: 'rgba(200,240,49,0.32)',
};

export const light: Palette = {
  scheme: 'light',
  bg: '#F3F4EF',
  surface: '#FFFFFF',
  surfaceHi: '#E9EBE4',
  line: '#DFE2D8',
  lineStrong: '#C9CDC0',
  text: '#0B0C0A',
  textDim: '#50554A',
  textFaint: '#8A8F82',
  accent: '#C8F031',
  accentInk: '#3F6A00',
  onAccent: '#0A0C05',
  accentSoft: 'rgba(110,160,0,0.12)',
  rec: '#E0281B',
  recSoft: 'rgba(224,40,27,0.10)',
  warn: '#B86E00',
  warnSoft: 'rgba(184,110,0,0.12)',
  danger: '#D2261A',
  path: '#C8F031',
  swath: 'rgba(200,240,49,0.36)',
};

export const font = {
  regular: 'Barlow_400Regular',
  medium: 'Barlow_500Medium',
  semibold: 'Barlow_600SemiBold',
  bold: 'Barlow_700Bold',
  /** Condensed numerals for read-outs. */
  numMedium: 'BarlowCondensed_500Medium',
  num: 'BarlowCondensed_600SemiBold',
  numBold: 'BarlowCondensed_700Bold',
} as const;

export const type = {
  title: { fontFamily: font.bold, fontSize: 30, letterSpacing: -0.4 } as TextStyle,
  heading: { fontFamily: font.semibold, fontSize: 19, letterSpacing: -0.1 } as TextStyle,
  body: { fontFamily: font.regular, fontSize: 16, lineHeight: 22 } as TextStyle,
  bodyStrong: { fontFamily: font.semibold, fontSize: 16, lineHeight: 22 } as TextStyle,
  small: { fontFamily: font.regular, fontSize: 14, lineHeight: 19 } as TextStyle,
  label: {
    fontFamily: font.semibold,
    fontSize: 12,
    letterSpacing: 1.4,
    textTransform: 'uppercase',
  } as TextStyle,
};

export const radius = { sm: 10, md: 16, lg: 22, pill: 999 };
export const space = (n: number) => n * 4;

const ThemeContext = createContext<Palette>(dark);

export function useEffectiveScheme(): 'dark' | 'light' {
  const system = useColorScheme();
  const pref = useSettings((s) => s.theme);
  const darkWhileRecording = useSettings((s) => s.darkWhileRecording);
  const recording = useRecorder((s) => s.status !== 'idle');
  if (recording && darkWhileRecording) return 'dark';
  if (pref === 'system') return system === 'light' ? 'light' : 'dark';
  return pref;
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const scheme = useEffectiveScheme();
  const palette = useMemo(() => (scheme === 'dark' ? dark : light), [scheme]);
  return <ThemeContext.Provider value={palette}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  return useContext(ThemeContext);
}
