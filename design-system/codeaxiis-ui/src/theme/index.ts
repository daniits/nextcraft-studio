import { lightTheme } from './createTheme';

export * from './tokens';
export * from './color';
export * from './createTheme';
export * from './ThemeProvider';
export * from './makeStyles';

/** Default light-theme values, for use outside components. Inside components prefer `useTheme()`. */
export const theme = lightTheme;
export const palette = lightTheme.palette;
export const onPalette = lightTheme.onPalette;
export const colors = {
  ...lightTheme.palette,
  ...lightTheme.colors,
  gray: '#9ca3af',
  transparent: 'transparent',
} as const;
export type ThemeColor = keyof typeof colors;
