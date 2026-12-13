import { getContrastText } from './color';
import { borderRadius, fontSize, fontWeight, spacing } from './tokens';

export type ThemeMode = 'light' | 'dark';
export type PaletteColor = 'primary' | 'secondary' | 'success' | 'warning' | 'danger' | 'info' | 'light' | 'dark';
export type Palette = Record<PaletteColor, string>;

export interface ThemeColors {
  text: string;
  textMuted: string;
  textInverse: string;
  /** Page background. */
  background: string;
  /** Cards, menus, elevated buttons. */
  surface: string;
  border: string;
  /** Keyboard focus outline. */
  focusRing: string;
  /** Dimmed layer behind menus and dialogs. */
  backdrop: string;
}

export interface Theme {
  mode: ThemeMode;
  palette: Palette;
  /** Readable text colour on each palette colour, derived from contrast unless overridden. */
  onPalette: Palette;
  colors: ThemeColors;
  spacing: typeof spacing;
  borderRadius: typeof borderRadius;
  fontSize: typeof fontSize;
  fontWeight: typeof fontWeight;
}

export interface ThemeInput {
  palette?: Partial<Palette>;
  onPalette?: Partial<Palette>;
  colors?: Partial<ThemeColors>;
}

export const lightPalette: Palette = {
  primary: '#0070f3',
  secondary: '#64748b',
  success: '#16a34a',
  warning: '#f59e0b',
  danger: '#dc2626',
  info: '#0ea5e9',
  light: '#f3f4f6',
  dark: '#111827',
};

export const darkPalette: Palette = {
  primary: '#3b8bff',
  secondary: '#94a3b8',
  success: '#22c55e',
  warning: '#fbbf24',
  danger: '#f05252',
  info: '#38bdf8',
  light: '#f3f4f6',
  dark: '#374151',
};

const lightColors: ThemeColors = {
  text: '#111827',
  textMuted: '#6b7280',
  textInverse: '#ffffff',
  background: '#ffffff',
  surface: '#ffffff',
  border: '#e5e7eb',
  focusRing: '#2563eb',
  backdrop: 'rgba(0, 0, 0, 0.2)',
};

const darkColors: ThemeColors = {
  text: '#f3f4f6',
  textMuted: '#9ca3af',
  textInverse: '#111827',
  background: '#0b0f19',
  surface: '#1f2937',
  border: '#374151',
  focusRing: '#60a5fa',
  backdrop: 'rgba(0, 0, 0, 0.5)',
};

/** Builds a complete theme from a mode and optional brand overrides. */
export const createTheme = (mode: ThemeMode = 'light', input: ThemeInput = {}): Theme => {
  const palette = { ...(mode === 'dark' ? darkPalette : lightPalette), ...input.palette };
  const onPalette = Object.fromEntries(
    (Object.keys(palette) as PaletteColor[]).map((key) => [key, input.onPalette?.[key] ?? getContrastText(palette[key])]),
  ) as Palette;
  return {
    mode,
    palette,
    onPalette,
    colors: { ...(mode === 'dark' ? darkColors : lightColors), ...input.colors },
    spacing,
    borderRadius,
    fontSize,
    fontWeight,
  };
};

export const lightTheme = createTheme('light');
export const darkTheme = createTheme('dark');
