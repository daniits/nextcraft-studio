import type { ComponentType } from 'react';
import { Platform, type ViewStyle } from 'react-native';
import { getContrastText } from '../../theme';
import { BaseButton, type BaseButtonProps } from '../BaseButton/BaseButton';

/** Shape of `LinearGradient` from expo-linear-gradient / react-native-linear-gradient. */
export type LinearGradientComponent = ComponentType<{
  colors: readonly [string, string, ...string[]];
  start: { x: number; y: number };
  end: { x: number; y: number };
  style?: ViewStyle;
}>;

export interface GradientButtonProps extends Omit<BaseButtonProps, 'variant' | 'color' | 'background' | 'foregroundColor'> {
  /** Two or more colours, from start to end. */
  colors: readonly [string, string, ...string[]];
  /** CSS-style angle in degrees: 90 = left → right, 180 = top → bottom. */
  angle?: number;
  /** Text / icon colour. Defaults to whichever of white or near-black reads better on the first colour. */
  textColor?: string;
  /**
   * Optional gradient component for native apps on React Native < 0.79 or the old architecture,
   * e.g. `LinearGradient` from expo-linear-gradient. Without it, native uses
   * `experimental_backgroundImage` and the web uses CSS `background-image`.
   */
  GradientComponent?: LinearGradientComponent;
}

const FILL: ViewStyle = { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 };

/** Converts a CSS gradient angle into start/end points in the unit square. */
const anglePoints = (angle: number) => {
  const rad = ((angle - 90) * Math.PI) / 180;
  const dx = Math.cos(rad) / 2;
  const dy = Math.sin(rad) / 2;
  return { start: { x: 0.5 - dx, y: 0.5 - dy }, end: { x: 0.5 + dx, y: 0.5 + dy } };
};

export const GradientButton = ({
  colors,
  angle = 90,
  textColor,
  GradientComponent,
  style,
  ...rest
}: GradientButtonProps) => {
  const gradient = `linear-gradient(${angle}deg, ${colors.join(', ')})`;
  const useComponent = GradientComponent != null && Platform.OS !== 'web';
  const surface: ViewStyle = {
    // Solid first colour underneath, in case the platform can't draw the gradient.
    backgroundColor: colors[0],
    borderColor: 'transparent',
    ...(useComponent
      ? null
      : Platform.OS === 'web'
        ? ({ backgroundImage: gradient } as ViewStyle)
        : { experimental_backgroundImage: gradient }),
  };

  return (
    <BaseButton
      {...rest}
      variant="filled"
      foregroundColor={textColor ?? getContrastText(colors[0])}
      background={
        useComponent ? <GradientComponent colors={colors} {...anglePoints(angle)} style={FILL} /> : undefined
      }
      style={[surface, style]}
    />
  );
};
