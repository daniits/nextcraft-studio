import { useEffect, useRef } from 'react';
import {
  Animated,
  Easing,
  Platform,
  Pressable,
  StyleSheet,
  type PressableProps,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { getContrastText, useTheme } from '../../theme';
import { EASE_OUT, USE_NATIVE_DRIVER } from '../../utils/motion';
import { focusRingStyle, interactiveStyles, useInteraction } from '../../utils/useInteraction';
import { useReducedMotion } from '../../utils/useReducedMotion';
import type { ButtonColor } from '../BaseButton/BaseButton';

export type GlowButtonSize = 'sm' | 'md' | 'lg';

export interface GlowButtonProps extends Omit<PressableProps, 'style' | 'children'> {
  text: string;
  size?: GlowButtonSize;
  /** Palette colour it fills with on hover / press. */
  color?: ButtonColor;
  /** Any colour instead of a palette one. */
  accentColor?: string;
  /** Resting background. Defaults to the theme surface (white in light mode). */
  backgroundColor?: string;
  /** Resting text colour. Defaults to the theme text colour. */
  textColor?: string;
  uppercase?: boolean;
  fullWidth?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
}

const SIZES: Record<GlowButtonSize, { paddingVertical: number; paddingHorizontal: number; fontSize: number; press: number }> = {
  sm: { paddingVertical: 11, paddingHorizontal: 26, fontSize: 13, press: 6 },
  md: { paddingVertical: 17, paddingHorizontal: 40, fontSize: 15, press: 10 },
  lg: { paddingVertical: 21, paddingHorizontal: 52, fontSize: 17, press: 12 },
};

// Only transform/opacity may use the native driver; colours and letter spacing run on JS.
const HOVER_MS = 500;
const PRESS_MS = 100;

/**
 * Pill button that fills with the accent colour on hover, spreads its letters out and glows;
 * pressing pushes it down and the glow collapses.
 */
export const GlowButton = ({
  text,
  size = 'md',
  color = 'primary',
  accentColor,
  backgroundColor,
  textColor,
  uppercase = true,
  fullWidth = false,
  disabled = false,
  style,
  textStyle,
  ...rest
}: GlowButtonProps) => {
  const theme = useTheme();
  const reducedMotion = useReducedMotion();
  const interaction = useInteraction(rest);
  const hover = useRef(new Animated.Value(0)).current;
  const press = useRef(new Animated.Value(0)).current;

  const accent = accentColor ?? theme.palette[color];
  const restingBg = backgroundColor ?? theme.colors.surface;
  const restingText = textColor ?? theme.colors.text;
  const activeText = getContrastText(accent);
  const dims = SIZES[size];

  const active = !disabled && (interaction.hovered || interaction.pressed || interaction.focusVisible);
  const pressed = !disabled && interaction.pressed;

  useEffect(() => {
    Animated.timing(hover, {
      toValue: active ? 1 : 0,
      duration: reducedMotion ? 0 : HOVER_MS,
      easing: EASE_OUT,
      useNativeDriver: false,
    }).start();
  }, [active, hover, reducedMotion]);

  useEffect(() => {
    Animated.timing(press, {
      toValue: pressed ? 1 : 0,
      // Snap down quickly, ease back up.
      duration: reducedMotion ? 0 : pressed ? PRESS_MS : 260,
      easing: pressed ? Easing.out(Easing.quad) : EASE_OUT,
      useNativeDriver: USE_NATIVE_DRIVER,
    }).start();
  }, [pressed, press, reducedMotion]);

  const glow: ViewStyle =
    Platform.OS === 'web'
      ? ({
          boxShadow: pressed
            ? `${accent} 0px 0px 0px 0px`
            : active
              ? `${accent} 0px 7px 29px 0px`
              : 'rgba(0, 0, 0, 0.05) 0px 0px 8px',
          transitionProperty: 'box-shadow',
          transitionDuration: pressed ? `${PRESS_MS}ms` : `${HOVER_MS}ms`,
          transitionTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)',
        } as unknown as ViewStyle)
      : {
          shadowColor: active ? accent : '#000',
          shadowOffset: { width: 0, height: active && !pressed ? 7 : 0 },
          shadowOpacity: pressed ? 0 : active ? 0.55 : 0.08,
          shadowRadius: active ? 16 : 8,
          elevation: pressed ? 0 : active ? 10 : 2,
        };

  return (
    <Pressable
      {...rest}
      {...interaction.handlers}
      disabled={disabled}
      role="button"
      aria-label={text}
      aria-disabled={disabled}
      style={[
        styles.root,
        interactiveStyles.base,
        fullWidth && styles.fullWidth,
        disabled && [styles.disabled, interactiveStyles.inactive],
        interaction.focusVisible && focusRingStyle(theme.colors.focusRing),
        { borderRadius: 999 },
        style,
      ]}
    >
      <Animated.View
        style={{ transform: [{ translateY: press.interpolate({ inputRange: [0, 1], outputRange: [0, dims.press] }) }] }}
      >
        <Animated.View
          style={[
            styles.body,
            {
              paddingVertical: dims.paddingVertical,
              paddingHorizontal: dims.paddingHorizontal,
              backgroundColor: hover.interpolate({ inputRange: [0, 1], outputRange: [restingBg, accent] }),
              // A hairline keeps the resting pill visible on dark backgrounds.
              borderColor: theme.mode === 'dark' ? theme.colors.border : 'transparent',
            },
            glow,
          ]}
        >
          <Animated.Text
            numberOfLines={1}
            style={[
              {
                fontSize: dims.fontSize,
                color: hover.interpolate({ inputRange: [0, 1], outputRange: [restingText, activeText] }),
                letterSpacing: hover.interpolate({ inputRange: [0, 1], outputRange: [1.5, 3] }),
                textTransform: uppercase ? 'uppercase' : 'none',
              },
              textStyle,
            ]}
          >
            {text}
          </Animated.Text>
        </Animated.View>
      </Animated.View>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  root: {
    alignSelf: 'flex-start',
  },
  body: {
    borderRadius: 999,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fullWidth: {
    alignSelf: 'stretch',
  },
  disabled: {
    opacity: 0.5,
  },
});
