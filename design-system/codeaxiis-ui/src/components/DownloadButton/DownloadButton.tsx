import { isValidElement, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  Text,
  View,
  type GestureResponderEvent,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { mixColors, useTheme } from '../../theme';
import { ArrowDown } from '../../utils/icons';
import { EASE_OUT, glowStyle, SCALE_SPRING, USE_NATIVE_DRIVER } from '../../utils/motion';
import { focusRingStyle, interactiveStyles, useInteraction } from '../../utils/useInteraction';
import { useReducedMotion } from '../../utils/useReducedMotion';
import { BUTTON_SIZES, type ButtonColor, type ButtonIcon, type ButtonSize } from '../BaseButton/BaseButton';

export type TooltipPlacement = 'right' | 'left' | 'top' | 'bottom';

export interface DownloadButtonProps extends Omit<PressableProps, 'style' | 'children'> {
  /** Tooltip text and accessible name. */
  tooltip?: string;
  tooltipPlacement?: TooltipPlacement;
  size?: ButtonSize;
  /** Palette colour the button turns on hover / press. */
  color?: ButtonColor;
  /** Any colour instead of a palette one. */
  accentColor?: string;
  /** Resting background. */
  backgroundColor?: string;
  /** Replace the arrow + tray with your own icon (it slides in on hover the same way). */
  icon?: ButtonIcon;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}

const TOOLTIP_GAP = 12;
const LONG_PRESS_TOOLTIP_MS = 1500;

/** Circular icon button (download by default) with a hover colour change, slide-in icon and tooltip. */
export const DownloadButton = ({
  tooltip = 'Download',
  tooltipPlacement = 'right',
  size = 'lg',
  color = 'primary',
  accentColor,
  backgroundColor = '#1b1b1b',
  icon,
  disabled = false,
  style,
  onLongPress,
  ...rest
}: DownloadButtonProps) => {
  const theme = useTheme();
  const reducedMotion = useReducedMotion();
  const interaction = useInteraction(rest);
  const [longPressTip, setLongPressTip] = useState(false);
  const tipTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const accent = accentColor ?? theme.palette[color];
  const idleIcon = mixColors(accent, '#ffffff', 0.45);
  const idleTray = mixColors(accent, '#ffffff', 0.2);
  const activeIcon = '#ffffff';
  const diameter = BUTTON_SIZES[size].height;
  const iconSize = BUTTON_SIZES[size].icon * 0.8;
  const dark = theme.mode === 'dark';

  const active = !disabled && (interaction.hovered || interaction.pressed || interaction.focusVisible);
  const showTooltip = !disabled && (interaction.hovered || interaction.focusVisible || longPressTip);

  const hover = useRef(new Animated.Value(0)).current;
  const slide = useRef(new Animated.Value(1)).current;
  const scale = useRef(new Animated.Value(1)).current;
  const tip = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    // Colours ease on the JS driver; the native driver can't animate them on every platform.
    Animated.timing(hover, {
      toValue: active ? 1 : 0,
      duration: reducedMotion ? 0 : 350,
      easing: EASE_OUT,
      useNativeDriver: false,
    }).start();
    if (active && !reducedMotion) {
      // Icon drops in from above each time the button becomes active.
      slide.setValue(0);
      Animated.timing(slide, {
        toValue: 1,
        duration: 550,
        easing: Easing.bezier(0.25, 0.46, 0.45, 0.94),
        useNativeDriver: USE_NATIVE_DRIVER,
      }).start();
    }
  }, [active, hover, slide, reducedMotion]);

  useEffect(() => {
    const target = disabled || reducedMotion ? 1 : interaction.pressed ? 0.92 : active ? 1.06 : 1;
    Animated.spring(scale, { toValue: target, ...SCALE_SPRING, useNativeDriver: USE_NATIVE_DRIVER }).start();
  }, [active, interaction.pressed, disabled, reducedMotion, scale]);

  useEffect(() => {
    Animated.timing(tip, {
      toValue: showTooltip ? 1 : 0,
      duration: reducedMotion ? 0 : 220,
      easing: EASE_OUT,
      useNativeDriver: USE_NATIVE_DRIVER,
    }).start();
  }, [showTooltip, tip, reducedMotion]);

  useEffect(() => () => {
    if (tipTimer.current) clearTimeout(tipTimer.current);
  }, []);

  // No hover on touch screens: a long press shows the tooltip for a moment instead.
  const handleLongPress = (event: GestureResponderEvent) => {
    setLongPressTip(true);
    if (tipTimer.current) clearTimeout(tipTimer.current);
    tipTimer.current = setTimeout(() => setLongPressTip(false), LONG_PRESS_TOOLTIP_MS);
    onLongPress?.(event);
  };

  const renderGlyph = (glyphColor: string): ReactNode =>
    typeof icon === 'function' ? (
      icon({ color: glyphColor, size: iconSize })
    ) : isValidElement(icon) ? (
      icon
    ) : (
      <ArrowDown color={glyphColor} size={iconSize} />
    );

  const slideStyle = {
    opacity: slide,
    transform: [{ translateY: slide.interpolate({ inputRange: [0, 1], outputRange: [-10, 0] }) }],
  };

  const tipShift = tip.interpolate({
    inputRange: [0, 1],
    outputRange: [tooltipPlacement === 'right' || tooltipPlacement === 'bottom' ? -6 : 6, 0],
  });
  const tipTransform =
    tooltipPlacement === 'left' || tooltipPlacement === 'right' ? [{ translateX: tipShift }] : [{ translateY: tipShift }];
  const tooltipBg = dark ? '#f3f4f6' : '#0c0c0c';

  return (
    <Pressable
      {...rest}
      {...interaction.handlers}
      onLongPress={handleLongPress}
      disabled={disabled}
      role="button"
      aria-label={tooltip}
      aria-disabled={disabled}
      style={[
        styles.base,
        interactiveStyles.base,
        { width: diameter, height: diameter, borderRadius: diameter / 2 },
        // Raise above neighbours so the tooltip stays on top.
        showTooltip && styles.raised,
        disabled && [styles.disabled, interactiveStyles.inactive],
        interaction.focusVisible && focusRingStyle(theme.colors.focusRing),
        style,
      ]}
    >
      {/* Everything that grows on hover and shrinks on press. */}
      <Animated.View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          styles.center,
          { borderRadius: diameter / 2 },
          glowStyle(accent, active, dark),
          { transform: [{ scale }] },
        ]}
      >
        <Animated.View
          style={[
            StyleSheet.absoluteFill,
            {
              borderRadius: diameter / 2,
              backgroundColor: hover.interpolate({ inputRange: [0, 1], outputRange: [backgroundColor, accent] }),
            },
          ]}
        />
        <Animated.View style={slideStyle}>
          {/* Idle and active colours cross-fade instead of switching abruptly. */}
          <Animated.View style={{ opacity: hover.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) }}>
            {renderGlyph(idleIcon)}
          </Animated.View>
          <Animated.View style={[StyleSheet.absoluteFill, styles.center, { opacity: hover }]}>
            {renderGlyph(activeIcon)}
          </Animated.View>
        </Animated.View>
        {icon == null && (
          <Animated.View
            style={{
              width: iconSize * 1.3,
              height: iconSize * 0.36,
              marginTop: 2,
              borderWidth: 2,
              borderTopWidth: 0,
              borderBottomLeftRadius: 2,
              borderBottomRightRadius: 2,
              borderColor: hover.interpolate({ inputRange: [0, 1], outputRange: [idleTray, activeIcon] }),
            }}
          />
        )}
      </Animated.View>
      <Animated.View
        pointerEvents="none"
        style={[
          styles.tooltipLane,
          laneStyles[tooltipPlacement],
          tooltipPlacement === 'right' && { left: diameter + TOOLTIP_GAP },
          tooltipPlacement === 'left' && { right: diameter + TOOLTIP_GAP },
          tooltipPlacement === 'top' && { bottom: diameter + TOOLTIP_GAP },
          tooltipPlacement === 'bottom' && { top: diameter + TOOLTIP_GAP },
          { opacity: tip, transform: tipTransform },
        ]}
      >
        <View style={[styles.tooltip, { backgroundColor: tooltipBg }]}>
          <View style={[styles.tooltipArrow, arrowStyles[tooltipPlacement], { backgroundColor: tooltipBg }]} />
          <Text numberOfLines={1} style={[styles.tooltipText, { color: dark ? '#111827' : '#ffffff' }]}>
            {tooltip}
          </Text>
        </View>
      </Animated.View>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  base: {
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'flex-start',
  },
  center: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  raised: {
    zIndex: 20,
  },
  disabled: {
    opacity: 0.5,
  },
  // Wide invisible lane the tooltip is centred in, so its text never wraps to the button's width.
  tooltipLane: {
    position: 'absolute',
    justifyContent: 'center',
  },
  tooltip: {
    paddingVertical: 6,
    paddingHorizontal: 11,
    borderRadius: 7,
    justifyContent: 'center',
  },
  tooltipText: {
    fontSize: 14,
    letterSpacing: 0.5,
  },
  tooltipArrow: {
    position: 'absolute',
    width: 10,
    height: 10,
    borderRadius: 2,
    transform: [{ rotate: '45deg' }],
  },
});

const laneStyles = StyleSheet.create({
  right: { top: 0, bottom: 0, width: 240, alignItems: 'flex-start' },
  left: { top: 0, bottom: 0, width: 240, alignItems: 'flex-end' },
  top: { left: -120, right: -120, alignItems: 'center' },
  bottom: { left: -120, right: -120, alignItems: 'center' },
});

const arrowStyles = StyleSheet.create({
  right: { left: -4, top: '50%', marginTop: -5 },
  left: { right: -4, top: '50%', marginTop: -5 },
  top: { bottom: -4, alignSelf: 'center' },
  bottom: { top: -4, alignSelf: 'center' },
});
