import type { ReactNode } from 'react';
import { Text, View } from 'react-native';
import { useTheme } from '../../theme';
import { BaseButton, type ButtonIcon, type ButtonIconRenderProps, type BaseButtonProps } from '../BaseButton/BaseButton';

export type SocialProvider = 'google' | 'apple' | 'facebook' | 'microsoft' | 'github' | 'x';

export interface SocialButtonProps
  extends Omit<BaseButtonProps, 'variant' | 'color' | 'foregroundColor' | 'renderLeftIcon' | 'renderRightIcon' | 'text'> {
  provider: SocialProvider;
  /** Defaults to "Continue with <Provider>". */
  text?: string;
  /**
   * The provider's logo. Built-in marks are simple stand-ins; brand guidelines (Google, Apple)
   * require the official logo, e.g. from @expo/vector-icons or an SVG.
   */
  icon?: ButtonIcon;
}

interface Brand {
  name: string;
  background: string;
  foreground: string;
  border?: string;
  mark?: (props: ButtonIconRenderProps) => ReactNode;
}

const letterMark =
  (letter: string, color?: string) =>
  ({ color: fg, size }: ButtonIconRenderProps) => (
    <Text style={{ color: color ?? fg, fontSize: size, lineHeight: size + 2, fontWeight: '700' }}>{letter}</Text>
  );

const FacebookMark = ({ size }: ButtonIconRenderProps) => (
  <View
    style={{
      width: size,
      height: size,
      borderRadius: size / 2,
      backgroundColor: '#ffffff',
      alignItems: 'center',
      justifyContent: 'flex-end',
      overflow: 'hidden',
    }}
  >
    <Text style={{ color: '#1877F2', fontSize: size * 0.95, lineHeight: size * 1.02, fontWeight: '700' }}>f</Text>
  </View>
);

const MicrosoftMark = ({ size }: ButtonIconRenderProps) => {
  const tile = size * 0.45;
  const gap = size * 0.1;
  return (
    <View style={{ width: size, height: size, flexDirection: 'row', flexWrap: 'wrap', gap }}>
      {['#F25022', '#7FBA00', '#00A4EF', '#FFB900'].map((c) => (
        <View key={c} style={{ width: tile, height: tile, backgroundColor: c }} />
      ))}
    </View>
  );
};

const brands = (dark: boolean): Record<SocialProvider, Brand> => ({
  google: dark
    ? { name: 'Google', background: '#131314', foreground: '#e3e3e3', border: '#8e918f', mark: letterMark('G', '#8ab4f8') }
    : { name: 'Google', background: '#ffffff', foreground: '#1f1f1f', border: '#747775', mark: letterMark('G', '#4285F4') },
  apple: dark
    ? { name: 'Apple', background: '#ffffff', foreground: '#000000' }
    : { name: 'Apple', background: '#000000', foreground: '#ffffff' },
  facebook: { name: 'Facebook', background: '#1877F2', foreground: '#ffffff', mark: FacebookMark },
  microsoft: dark
    ? { name: 'Microsoft', background: '#2f2f2f', foreground: '#ffffff', border: '#8c8c8c', mark: MicrosoftMark }
    : { name: 'Microsoft', background: '#ffffff', foreground: '#5e5e5e', border: '#8c8c8c', mark: MicrosoftMark },
  github: { name: 'GitHub', background: '#24292f', foreground: '#ffffff', border: dark ? '#57606a' : undefined },
  x: { name: 'X', background: '#000000', foreground: '#ffffff', border: dark ? '#536471' : undefined, mark: letterMark('𝕏') },
});

/** "Continue with Google / Apple / ..." sign-in button in the provider's colours. */
export const SocialButton = ({ provider, text, icon, style, ...rest }: SocialButtonProps) => {
  const theme = useTheme();
  const brand = brands(theme.mode === 'dark')[provider];

  return (
    <BaseButton
      {...rest}
      text={text ?? `Continue with ${brand.name}`}
      variant="filled"
      foregroundColor={brand.foreground}
      renderLeftIcon={icon ?? brand.mark}
      style={[{ backgroundColor: brand.background, borderColor: brand.border ?? brand.background }, style]}
    />
  );
};
