import { useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Platform,
  Pressable,
  StyleSheet,
  View,
  type GestureResponderEvent,
  type LayoutChangeEvent,
  type StyleProp,
  type TextStyle,
  type PressableProps,
  type ViewStyle,
} from 'react-native';
import { spacing, useTheme, withAlpha, type ThemeFontWeight, type ThemeRadius, type ThemeSize } from '../../theme';
import { focusRingStyle, interactiveStyles, useInteraction } from '../../utils/useInteraction';
import { BUTTON_SIZES } from '../BaseButton/BaseButton';
import { useReducedMotion } from '../../utils/useReducedMotion';

export type DeleteButtonVariant = 'filled' | 'outlined';

export interface DeleteButtonProps extends Omit<PressableProps, 'style' | 'children' | 'onPress'> {
  text?: string;
  variant?: DeleteButtonVariant;
  size?: ThemeSize;
  rounded?: ThemeRadius;
  fontWeight?: ThemeFontWeight;
  disabled?: boolean;
  /** Called once the trash animation has finished (immediately when "reduce motion" is on). */
  onDelete?: () => void;
  /** Called on press, before the animation starts. */
  onPress?: (event: GestureResponderEvent) => void;
  /** Remove the button from the layout after the animation. Set false to keep it (e.g. to re-show on undo). */
  hideOnComplete?: boolean;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
}

const USE_NATIVE_DRIVER = Platform.OS !== 'web';

const timing = (value: Animated.Value, toValue: number, duration: number, easing = Easing.out(Easing.quad)) =>
  Animated.timing(value, { toValue, duration, easing, useNativeDriver: USE_NATIVE_DRIVER });

/** Trash can drawn from Views (no icon dependency). `lid` 0 → closed, 1 → open. */
const TrashIcon = ({ size, color, lid }: { size: number; color: string; lid: Animated.Value }) => {
  const stroke = Math.max(1.5, size * 0.1);
  const lidWidth = size * 0.86;
  const lidRotate = lid.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '-40deg'] });

  return (
    <View style={{ width: size, height: size, alignItems: 'center' }}>
      {/* Lid hinges on its left edge: shift pivot left, rotate, shift back. */}
      <Animated.View
        style={{
          alignItems: 'center',
          transform: [{ translateX: -lidWidth / 2 }, { rotate: lidRotate }, { translateX: lidWidth / 2 }],
        }}
      >
        <View
          style={{
            width: size * 0.34,
            height: stroke * 1.3,
            borderWidth: stroke * 0.8,
            borderBottomWidth: 0,
            borderColor: color,
            borderTopLeftRadius: stroke,
            borderTopRightRadius: stroke,
          }}
        />
        <View style={{ width: lidWidth, height: stroke, backgroundColor: color, borderRadius: stroke }} />
      </Animated.View>
      <View
        style={{
          marginTop: stroke * 0.6,
          width: size * 0.66,
          flex: 1,
          borderWidth: stroke,
          borderTopWidth: 0,
          borderColor: color,
          borderBottomLeftRadius: stroke * 1.5,
          borderBottomRightRadius: stroke * 1.5,
          flexDirection: 'row',
          justifyContent: 'space-evenly',
          paddingTop: stroke,
          paddingBottom: stroke * 0.8,
        }}
      >
        <View style={{ width: stroke * 0.7, backgroundColor: color, borderRadius: stroke }} />
        <View style={{ width: stroke * 0.7, backgroundColor: color, borderRadius: stroke }} />
      </View>
    </View>
  );
};

export const DeleteButton = ({
  text = 'Delete',
  variant = 'filled',
  size = 'md',
  rounded = 'md',
  fontWeight: weight = 'medium',
  disabled = false,
  onDelete,
  onPress,
  hideOnComplete = true,
  style,
  textStyle,
  accessibilityLabel,
  accessibilityState,
  ...rest
}: DeleteButtonProps) => {
  const theme = useTheme();
  const interaction = useInteraction(rest);
  const [animating, setAnimating] = useState(false);
  const [gone, setGone] = useState(false);
  const reducedMotion = useReducedMotion();

  const binScale = useRef(new Animated.Value(1)).current;
  const binWobble = useRef(new Animated.Value(0)).current;
  const lid = useRef(new Animated.Value(0)).current;
  const fly = useRef(new Animated.Value(0)).current;
  const vanish = useRef(new Animated.Value(0)).current;

  const iconSize = BUTTON_SIZES[size].icon + 2;
  const danger = theme.palette.danger;
  const foreground = variant === 'filled' ? theme.onPalette.danger : danger;
  const radius = theme.borderRadius[rounded];
  const stateLayerAlpha = disabled || animating ? 0 : interaction.pressed ? 0.16 : interaction.hovered ? 0.08 : 0;
  // Distance from the label's centre to the bin's centre.
  const [flyDistance, setFlyDistance] = useState(0);

  const onTextLayout = (event: LayoutChangeEvent) =>
    setFlyDistance(event.nativeEvent.layout.width / 2 + spacing.sm + iconSize / 2);

  const finish = () => {
    if (hideOnComplete) setGone(true);
    setAnimating(false);
    onDelete?.();
  };

  const handlePress = (event: GestureResponderEvent) => {
    onPress?.(event);
    if (reducedMotion) {
      finish();
      return;
    }
    setAnimating(true);
    Animated.sequence([
      // 1. Bin grows and opens.
      Animated.parallel([timing(binScale, 1.35, 180), timing(lid, 1, 180)]),
      // 2. Label flies into the bin.
      timing(fly, 1, 380, Easing.in(Easing.quad)),
      // 3. Lid shuts, bin settles with a wobble.
      Animated.parallel([
        timing(lid, 0, 140),
        Animated.spring(binScale, { toValue: 1, bounciness: 12, speed: 20, useNativeDriver: USE_NATIVE_DRIVER }),
        Animated.sequence([
          timing(binWobble, 1, 60),
          timing(binWobble, -1, 90),
          timing(binWobble, 0, 60),
        ]),
      ]),
      Animated.delay(120),
      // 4. Whole button disappears.
      timing(vanish, 1, 220, Easing.in(Easing.quad)),
    ]).start(({ finished }) => finished && finish());
  };

  if (gone) return null;

  const labelStyle = {
    opacity: fly.interpolate({ inputRange: [0, 0.75, 1], outputRange: [1, 0.9, 0] }),
    transform: [
      { translateX: fly.interpolate({ inputRange: [0, 1], outputRange: [0, -flyDistance] }) },
      // Small arc: rise, then drop into the bin.
      { translateY: fly.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, -iconSize * 0.6, 0] }) },
      { scale: fly.interpolate({ inputRange: [0, 1], outputRange: [1, 0.1] }) },
    ],
  };

  const binStyle = {
    transform: [
      { scale: binScale },
      { rotate: binWobble.interpolate({ inputRange: [-1, 1], outputRange: ['-10deg', '10deg'] }) },
    ],
  };

  const containerStyle = {
    opacity: vanish.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
    transform: [{ scale: vanish.interpolate({ inputRange: [0, 1], outputRange: [1, 0.6] }) }],
  };

  return (
    <Animated.View style={[styles.wrapper, containerStyle]}>
      <Pressable
        {...rest}
        {...interaction.handlers}
        onPress={handlePress}
        disabled={disabled || animating}
        role="button"
        aria-label={accessibilityLabel ?? text}
        aria-disabled={disabled || animating}
        aria-busy={animating}
        accessibilityState={{ ...accessibilityState, disabled: disabled || animating, busy: animating }}
        style={[
          styles.base,
          { minHeight: BUTTON_SIZES[size].height, paddingHorizontal: BUTTON_SIZES[size].paddingHorizontal },
          { borderRadius: radius, borderColor: danger, backgroundColor: variant === 'filled' ? danger : 'transparent' },
          interactiveStyles.base,
          (disabled || animating) && interactiveStyles.inactive,
          disabled && styles.disabled,
          interaction.focusVisible && focusRingStyle(theme.colors.focusRing),
          style,
        ]}
      >
        {stateLayerAlpha > 0 && (
          <View
            pointerEvents="none"
            style={[
              StyleSheet.absoluteFill,
              { borderRadius: Math.max(0, radius - 1), backgroundColor: withAlpha(foreground, stateLayerAlpha) },
            ]}
          />
        )}
        <Animated.View style={[styles.bin, binStyle]}>
          <TrashIcon size={iconSize} color={foreground} lid={lid} />
        </Animated.View>
        <Animated.Text
          numberOfLines={1}
          onLayout={onTextLayout}
          style={[
            { color: foreground, fontSize: theme.fontSize[size], fontWeight: theme.fontWeight[weight] },
            textStyle,
            labelStyle,
          ]}
        >
          {text}
        </Animated.Text>
      </Pressable>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    alignSelf: 'flex-start',
  },
  base: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  bin: {
    marginRight: spacing.sm,
    // Keep the bin drawn above the label flying into it.
    zIndex: 1,
  },
  disabled: {
    opacity: 0.5,
  },
});
