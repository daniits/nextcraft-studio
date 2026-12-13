import { isValidElement, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  View,
  type LayoutChangeEvent,
  type PressableProps,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { getContrastText, useTheme, type ThemeRadius } from '../../theme';
import { PaperPlane } from '../../utils/icons';
import { SCALE_SPRING, USE_NATIVE_DRIVER } from '../../utils/motion';
import { focusRingStyle, interactiveStyles, useInteraction } from '../../utils/useInteraction';
import { useReducedMotion } from '../../utils/useReducedMotion';
import type { ButtonColor, ButtonIcon } from '../BaseButton/BaseButton';

export type SendButtonSize = 'sm' | 'md' | 'lg';

export interface SendButtonProps extends Omit<PressableProps, 'style' | 'children'> {
  text?: string;
  /** Replaces the paper plane. */
  icon?: ButtonIcon;
  size?: SendButtonSize;
  color?: ButtonColor;
  /** Any colour instead of a palette one. */
  accentColor?: string;
  /** Defaults to whichever of white / near-black reads better on the background. */
  textColor?: string;
  rounded?: ThemeRadius;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
}

const FONT: Record<SendButtonSize, number> = { sm: 15, md: 20, lg: 24 };
const EASE_IN_OUT = Easing.bezier(0.42, 0, 0.58, 1);

/**
 * "Send" button: on hover (press on touch screens) the label slides out, the paper plane
 * turns to point forward, moves to the centre and bobs as if flying.
 */
export const SendButton = ({
  text = 'Send',
  icon,
  size = 'md',
  color = 'primary',
  accentColor,
  textColor,
  rounded = 'xl',
  disabled = false,
  style,
  textStyle,
  ...rest
}: SendButtonProps) => {
  const theme = useTheme();
  const reducedMotion = useReducedMotion();
  const interaction = useInteraction(rest);
  const [width, setWidth] = useState(0);

  const hover = useRef(new Animated.Value(0)).current;
  // 0.5 is the resting midpoint of the float (no vertical offset).
  const bob = useRef(new Animated.Value(0.5)).current;
  const scale = useRef(new Animated.Value(1)).current;
  const bobLoop = useRef<Animated.CompositeAnimation | null>(null);

  const background = accentColor ?? theme.palette[color];
  const foreground = textColor ?? getContrastText(background);
  const em = FONT[size];
  const iconSize = em * 1.2;
  const paddingLeft = em * 0.9;

  const active = !disabled && (interaction.hovered || interaction.pressed || interaction.focusVisible);

  useEffect(() => {
    Animated.timing(hover, {
      toValue: active ? 1 : 0,
      duration: reducedMotion ? 0 : 300,
      easing: EASE_IN_OUT,
      useNativeDriver: USE_NATIVE_DRIVER,
    }).start();

    bobLoop.current?.stop();
    if (active && !reducedMotion) {
      // Gentle up-and-down float while active, like the CSS `alternate` keyframes.
      bob.setValue(0);
      bobLoop.current = Animated.loop(
        Animated.sequence([
          Animated.timing(bob, { toValue: 1, duration: 600, easing: EASE_IN_OUT, useNativeDriver: USE_NATIVE_DRIVER }),
          Animated.timing(bob, { toValue: 0, duration: 600, easing: EASE_IN_OUT, useNativeDriver: USE_NATIVE_DRIVER }),
        ]),
      );
      bobLoop.current.start();
    } else {
      Animated.timing(bob, { toValue: 0.5, duration: 200, useNativeDriver: USE_NATIVE_DRIVER }).start();
    }
    return () => bobLoop.current?.stop();
  }, [active, hover, bob, reducedMotion]);

  useEffect(() => {
    Animated.spring(scale, {
      toValue: interaction.pressed && !disabled && !reducedMotion ? 0.95 : 1,
      ...SCALE_SPRING,
      useNativeDriver: USE_NATIVE_DRIVER,
    }).start();
  }, [interaction.pressed, disabled, reducedMotion, scale]);

  const onLayout = (event: LayoutChangeEvent) => {
    const w = event.nativeEvent.layout.width;
    if (Math.abs(w - width) > 0.5) setWidth(w);
  };

  // Distance that puts the icon in the middle of the button once the label has gone.
  const toCentre = width > 0 ? width / 2 - (paddingLeft + iconSize / 2) : em * 1.2;

  const customIcon =
    typeof icon === 'function' ? icon({ color: foreground, size: iconSize }) : isValidElement(icon) ? icon : null;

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
        { borderRadius: theme.borderRadius[rounded] },
        disabled && [styles.disabled, interactiveStyles.inactive],
        interaction.focusVisible && focusRingStyle(theme.colors.focusRing),
        style,
      ]}
    >
      <Animated.View
        onLayout={onLayout}
        style={[
          styles.body,
          {
            backgroundColor: background,
            borderRadius: theme.borderRadius[rounded],
            paddingVertical: em * 0.7,
            paddingLeft,
            paddingRight: em,
            transform: [{ scale }],
          },
        ]}
      >
        {/* Outer wrapper floats up and down; inner one moves, turns and grows. */}
        <Animated.View
          style={{
            transform: [{ translateY: bob.interpolate({ inputRange: [0, 1], outputRange: [em * 0.1, -em * 0.1] }) }],
          }}
        >
          <Animated.View
            style={[
              styles.icon,
              { width: iconSize, height: iconSize },
              {
                transform: [
                  { translateX: hover.interpolate({ inputRange: [0, 1], outputRange: [0, toCentre] }) },
                  // The plane rests pointing up-right and turns to point straight ahead.
                  { rotate: hover.interpolate({ inputRange: [0, 1], outputRange: customIcon ? ['0deg', '45deg'] : ['-45deg', '0deg'] }) },
                  { scale: hover.interpolate({ inputRange: [0, 1], outputRange: [1, 1.1] }) },
                ],
              },
            ]}
          >
            {customIcon != null ? (customIcon as ReactNode) : <PaperPlane color={foreground} size={iconSize * 0.8} />}
          </Animated.View>
        </Animated.View>
        <Animated.Text
          numberOfLines={1}
          style={[
            {
              color: foreground,
              fontSize: em,
              marginLeft: em * 0.3,
              transform: [{ translateX: hover.interpolate({ inputRange: [0, 1], outputRange: [0, em * 5] }) }],
            },
            textStyle,
          ]}
        >
          {text}
        </Animated.Text>
      </Animated.View>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  root: {
    alignSelf: 'flex-start',
  },
  body: {
    flexDirection: 'row',
    alignItems: 'center',
    overflow: 'hidden',
  },
  icon: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabled: {
    opacity: 0.5,
  },
});
