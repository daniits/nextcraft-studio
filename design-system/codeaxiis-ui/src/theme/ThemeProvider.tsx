import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';
import { createTheme, lightTheme, type Theme, type ThemeInput } from './createTheme';

const ThemeContext = createContext<Theme>(lightTheme);

export interface ThemeProviderProps {
  /** `system` follows the device / browser setting. */
  mode?: 'light' | 'dark' | 'system';
  /** Brand overrides applied in both modes, e.g. `{ palette: { primary: '#E2B65E' } }`. */
  theme?: ThemeInput;
  /** Extra overrides applied only in dark mode (on top of `theme`). */
  darkTheme?: ThemeInput;
  children: ReactNode;
}

export const ThemeProvider = ({ mode = 'light', theme, darkTheme, children }: ThemeProviderProps) => {
  const scheme = useColorScheme();
  const resolvedMode = mode === 'system' ? (scheme === 'dark' ? 'dark' : 'light') : mode;
  const extra = resolvedMode === 'dark' ? darkTheme : undefined;
  // Keyed on content so inline override objects don't rebuild the theme (and its style sheets) every render.
  const key = JSON.stringify([resolvedMode, theme, extra]);
  const value = useMemo(
    () =>
      createTheme(resolvedMode, {
        palette: { ...theme?.palette, ...extra?.palette },
        onPalette: { ...theme?.onPalette, ...extra?.onPalette },
        colors: { ...theme?.colors, ...extra?.colors },
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key],
  );
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
};

/** The current theme (the default light theme when there is no ThemeProvider). */
export const useTheme = () => useContext(ThemeContext);
