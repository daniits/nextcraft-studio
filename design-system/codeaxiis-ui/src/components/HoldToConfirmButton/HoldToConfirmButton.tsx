import { isValidElement, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  Text,
  View,
  type AccessibilityActionEvent,
  type PressableProps,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { useTheme, withAlpha } from '../../theme';
import { focusRingStyle, interactiveStyles, useInteraction } from '../../utils/useInteraction';
import {
  BUTTON_SIZES,
  getButtonForeground,
  type ButtonColor,
  type ButtonIcon,
  type ButtonRounded,
  type ButtonSize,
} from '../BaseButton/BaseButton';

export interface HoldToConfirmButtonProps
  extends Omit<PressableProps, 'style' | 'children' | 'onPress' | 'onLongPress'> {
  text?: string;
  /** Shown briefly after confirming. */
  confirmedText?: string;
  /** How long to hold, in ms. */
  holdDuration?: number;
  onConfirm: () => void;
  variant?: 'filled' | 'tonal' | 'outlined';
  color?: ButtonColor;
  size?: ButtonSize;
  rounded?: ButtonRounded;
  fullWidth?: boolean;
  disabled?: boolean;
  renderLeftIcon?: ButtonIcon;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
}

const RESET_AFTER = 1500;

/**
 * Press and hold to confirm a destructive action; a fill sweeps across while held and
 * releasing early cancels. Screen-reader users confirm with the standard activate gesture.
 */
export const HoldToConfirmButton = ({
  text = 'Hold to confirm',
  confirmedText = 'Done',
  holdDuration = 1500,
  onConfirm,
  variant = 'filled',
  color = 'danger',
  size = 'md',
  rounded = 'md',
  fullWidth = false,
  disabled = false,
  renderLeftIcon,
  style,
  textStyle,
  onPressIn,
  onPressOut,
  ...rest
}: HoldToConfirmButtonProps) => {
  const theme = useTheme();
  const [confirmed, setConfirmed] = useState(false);
  const progress = useRef(new Animated.Value(0)).current;
  const resetTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inactive = disabled || confirmed;

  const foreground = getButtonForeground(theme, variant, color);
  const palette = theme.palette[color];
  const radius = theme.borderRadius[rounded];
  const dims = BUTTON_SIZES[size];

  useEffect(() => () => {
    if (resetTimer.current) clearTimeout(resetTimer.current);
  }, []);

  const confirm = () => {
    setConfirmed(true);
    progress.setValue(1);
    AccessibilityInfo.announceForAccessibility(confirmedText);
    onConfirm();
    resetTimer.current = setTimeout(() => {
      progress.setValue(0);
      setConfirmed(false);
    }, RESET_AFTER);
  };

  const interaction = useInteraction({
    ...rest,
    onPressIn: (event) => {
      onPressIn?.(event);
      if (inactive) return;
      progress.stopAnimation((value) => {
        Animated.timing(progress, {
          toValue: 1,
          duration: holdDuration * (1 - value),
          easing: Easing.linear,
          // Animates width, which the native driver can't do.
          useNativeDriver: false,
        }).start(({ finished }) => finished && confirm());
      });
    },
    onPressOut: (event) => {
      onPressOut?.(event);
      if (confirmed) return;
      progress.stopAnimation((value) => {
        if (value < 1) Animated.timing(progress, { toValue: 0, duration: 250, useNativeDriver: false }).start();
      });
    },
  });

  const onAccessibilityAction = (event: AccessibilityActionEvent) => {
    if (event.nativeEvent.actionName === 'activate' && !inactive) confirm();
  };

  const icon =
    typeof renderLeftIcon === 'function'
      ? renderLeftIcon({ color: foreground, size: dims.icon })
      : isValidElement(renderLeftIcon)
        ? renderLeftIcon
        : null;
  const seconds = Math.round(holdDuration / 100) / 10;

  return (
    <Pressable
      {...rest}
      {...interaction.handlers}
      disabled={disabled}
      role="button"
      aria-label={confirmed ? confirmedText : text}
      aria-disabled={inactive}
      accessibilityHint={`Press and hold for ${seconds} seconds to confirm`}
      accessibilityActions={[{ name: 'activate' }]}
      onAccessibilityAction={onAccessibilityAction}
      style={[
        styles.base,
        interactiveStyles.base,
        { minHeight: dims.height, paddingHorizontal: dims.paddingHorizontal, borderRadius: radius },
        variant === 'filled' && { backgroundColor: palette, borderColor: palette },
        variant === 'tonal' && { backgroundColor: withAlpha(palette, theme.mode === 'dark' ? 0.22 : 0.14) },
        variant === 'outlined' && { borderColor: palette },
        fullWidth && styles.fullWidth,
        disabled && [styles.disabled, interactiveStyles.inactive],
        interaction.focusVisible && focusRingStyle(theme.colors.focusRing),
        style,
      ]}
    >
      <Animated.View
        pointerEvents="none"
        style={[
          styles.fill,
          {
            backgroundColor: withAlpha(foreground, 0.25),
            width: progress.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }),
          },
        ]}
      />
      {interaction.hovered && !inactive && (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: withAlpha(foreground, 0.06) }]} />
      )}
      <View style={styles.content}>
        {icon != null && <View style={styles.icon}>{icon as ReactNode}</View>}
        <Text
          numberOfLines={1}
          style={[
            { color: foreground, fontSize: theme.fontSize[size], fontWeight: theme.fontWeight.medium },
            textStyle,
          ]}
        >
          {confirmed ? confirmedText : text}
        </Text>
      </View>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  base: {
    alignSelf: 'flex-start',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'transparent',
    // Clips the fill to the rounded shape.
    overflow: 'hidden',
  },
  fill: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  icon: {
    marginRight: 8,
  },
  fullWidth: {
    alignSelf: 'stretch',
  },
  disabled: {
    opacity: 0.5,
  },
});
