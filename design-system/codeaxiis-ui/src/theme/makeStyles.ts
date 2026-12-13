import { StyleSheet, type ImageStyle, type TextStyle, type ViewStyle } from 'react-native';
import type { Theme } from './createTheme';

type NamedStyles = Record<string, ViewStyle | TextStyle | ImageStyle>;

/** Theme-dependent `StyleSheet.create`, computed once per theme object. */
export const makeStyles = <T extends NamedStyles>(factory: (theme: Theme) => T) => {
  const cache = new WeakMap<Theme, T>();
  return (theme: Theme): T => {
    let styles = cache.get(theme);
    if (!styles) {
      styles = StyleSheet.create(factory(theme)) as T;
      cache.set(theme, styles);
    }
    return styles;
  };
};
