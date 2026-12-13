import { isValidElement, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Animated,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type GestureResponderEvent,
  type LayoutChangeEvent,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { getContrastText, useTheme, withAlpha } from '../../theme';
import { ArrowUp } from '../../utils/icons';
import { EASE_OUT, glowStyle, SCALE_SPRING, USE_NATIVE_DRIVER } from '../../utils/motion';
import { focusRingStyle, interactiveStyles, useInteraction } from '../../utils/useInteraction';
import { useReducedMotion } from '../../utils/useReducedMotion';
import { BUTTON_SIZES, type ButtonColor, type ButtonIcon, type ButtonSize } from '../BaseButton/BaseButton';

export interface BackToTopButtonProps extends Omit<PressableProps, 'style' | 'children'> {
  /** Label revealed when the button expands; also the accessible name. */
  text?: string;
  /** Defaults to an up arrow. */
  icon?: ButtonIcon;
  size?: ButtonSize;
  /** Palette colour the button turns while expanded. */
  color?: ButtonColor;
  /** Any colour instead of a palette one. */
  accentColor?: string;
  /** Resting background. */
  backgroundColor?: string;
  /** Label colour when expanded. Defaults to whichever of white / near-black reads better on the accent. */
  textColor?: string;
  /** Show the soft ring around the button. */
  ring?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}

const RING = 4;
const DURATION = 420;

/**
 * Round icon button that stretches into a labelled pill on hover (press on touch screens):
 * the icon slides out the top, then the label rises in. With no `onPress`, on the web it
 * smooth-scrolls the page to the top.
 */
export const BackToTopButton = ({
  text = 'Back to Top',
  icon,
  size = 'lg',
  color = 'primary',
  accentColor,
  backgroundColor = '#141414',
  textColor,
  ring = true,
  disabled = false,
  style,
  onPress,
  ...rest
}: BackToTopButtonProps) => {
  const theme = useTheme();
  const reducedMotion = useReducedMotion();
  const interaction = useInteraction(rest);
  const [labelWidth, setLabelWidth] = useState(0);
  const progress = useRef(new Animated.Value(0)).current;
  const scale = useRef(new Animated.Value(1)).current;

  const accent = accentColor ?? theme.palette[color];
  const labelColor = textColor ?? getContrastText(accent);
  const diameter = BUTTON_SIZES[size].height;
  const iconSize = BUTTON_SIZES[size].icon * 0.75;
  const fontSize = Math.round(diameter * 0.27);
  const expandedWidth = Math.max(diameter, labelWidth + diameter * 0.9);

  const expanded = !disabled && (interaction.hovered || interaction.pressed || interaction.focusVisible);

  useEffect(() => {
    Animated.timing(progress, {
      toValue: expanded ? 1 : 0,
      duration: reducedMotion ? 0 : DURATION,
      easing: EASE_OUT,
      // Width and colours need the JS driver, and every part of the expand shares this one value.
      useNativeDriver: false,
    }).start();
  }, [expanded, progress, reducedMotion]);

  useEffect(() => {
    Animated.spring(scale, {
      toValue: interaction.pressed && !disabled && !reducedMotion ? 0.95 : 1,
      ...SCALE_SPRING,
      useNativeDriver: USE_NATIVE_DRIVER,
    }).start();
  }, [interaction.pressed, disabled, reducedMotion, scale]);

  const handlePress = (event: GestureResponderEvent) => {
    if (onPress) onPress(event);
    else if (Platform.OS === 'web' && typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const onLabelLayout = (event: LayoutChangeEvent) => {
    const width = Math.ceil(event.nativeEvent.layout.width);
    if (width !== labelWidth) setLabelWidth(width);
  };

  const customIcon =
    typeof icon === 'function' ? icon({ color: '#ffffff', size: iconSize }) : isValidElement(icon) ? icon : null;

  // Staggered: the icon leaves during the first half, the label arrives from about a third in.
  const at = <T extends number | string>(input: number[], output: T[]) =>
    progress.interpolate<T>({ inputRange: input, outputRange: output, extrapolate: 'clamp' });

  return (
    <Pressable
      {...rest}
      {...interaction.handlers}
      onPress={handlePress}
      disabled={disabled}
      role="button"
      aria-label={text}
      aria-disabled={disabled}
      style={[
        styles.root,
        interactiveStyles.base,
        { borderRadius: diameter },
        disabled && [styles.disabled, interactiveStyles.inactive],
        interaction.focusVisible && focusRingStyle(theme.colors.focusRing),
        style,
      ]}
    >
      <Animated.View style={{ transform: [{ scale }] }}>
        <Animated.View
          style={[
            {
              padding: ring ? RING : 0,
              borderRadius: diameter,
              backgroundColor: ring ? at([0, 1], [withAlpha(accent, 0.25), withAlpha(accent, 0.45)]) : 'transparent',
            },
            glowStyle(accent, expanded, theme.mode === 'dark'),
          ]}
        >
          <Animated.View
            style={[
              styles.body,
              {
                height: diameter,
                borderRadius: diameter / 2,
                width: at([0, 1], [diameter, expandedWidth]),
                backgroundColor: at([0, 1], [backgroundColor, accent]),
              },
            ]}
          >
            {/* Icon slides up and out of the clipped body. */}
            <Animated.View
              style={[
                styles.centered,
                {
                  opacity: at([0, 0.45], [1, 0]),
                  transform: [{ translateY: at([0, 0.5], [0, -diameter * 0.8]) }],
                },
              ]}
            >
              {customIcon != null ? (customIcon as ReactNode) : <ArrowUp color="#ffffff" size={iconSize} />}
            </Animated.View>
            {/* Label rises in from below and grows. */}
            <Animated.View
              pointerEvents="none"
              style={[
                styles.centered,
                styles.labelLane,
                {
                  opacity: at([0.35, 1], [0, 1]),
                  transform: [
                    { translateY: at([0.35, 1], [diameter * 0.4, 0]) },
                    { scale: at([0.35, 1], [0.6, 1]) },
                  ],
                },
              ]}
            >
              <Text numberOfLines={1} style={[styles.label, { color: labelColor, fontSize }]}>
                {text}
              </Text>
            </Animated.View>
          </Animated.View>
        </Animated.View>
      </Animated.View>
      {/* Off-screen copy of the label, measured at full size to know how wide to expand. */}
      <View style={styles.measure} pointerEvents="none" aria-hidden>
        <Text numberOfLines={1} onLayout={onLabelLayout} style={[styles.label, { fontSize }]}>
          {text}
        </Text>
      </View>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  root: {
    alignSelf: 'flex-start',
  },
  body: {
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  centered: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Wider than the body so the label is never ellipsised while the pill grows; the body clips it.
  labelLane: {
    left: -500,
    right: -500,
  },
  label: {
    fontWeight: '600',
    letterSpacing: 0.3,
  },
  measure: {
    position: 'absolute',
    opacity: 0,
    left: -10000,
    width: 1000,
    alignItems: 'flex-start',
  },
  disabled: {
    opacity: 0.5,
  },
});
