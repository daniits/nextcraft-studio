import { isValidElement, useRef, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Animated,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type PressableProps,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import {
  makeStyles,
  useTheme,
  withAlpha,
  type PaletteColor,
  type Theme,
  type ThemeFontWeight,
  type ThemeRadius,
  type ThemeSize,
} from '../../theme';
import { focusRingStyle, interactiveStyles, useInteraction } from '../../utils/useInteraction';
import { useReducedMotion } from '../../utils/useReducedMotion';

/**
 * - `filled`: solid colour
 * - `tonal`: soft tinted background
 * - `outlined`: border only
 * - `text`: no background or border (ghost)
 * - `elevated`: surface colour with a shadow
 * - `link`: inline underlined text
 * - `icon-only`: ghost icon button (any other variant also becomes an icon button when it has an icon and no text)
 */
export type ButtonVariant = 'filled' | 'tonal' | 'outlined' | 'text' | 'elevated' | 'link' | 'icon-only';
export type ButtonColor = PaletteColor;
export type ButtonSize = ThemeSize;
export type ButtonTextSize = ThemeSize;
export type ButtonRounded = ThemeRadius;
export type ButtonFontWeight = ThemeFontWeight;
/** `scale`: shrinks slightly on press and springs back on release. */
export type ButtonAnimation = 'none' | 'scale';

/** Passed to icon render functions so icons can match the button's foreground. */
export interface ButtonIconRenderProps {
  color: string;
  size: number;
}

/** An element (`<Icon />`) or a function that receives the button's icon color and size. */
export type ButtonIcon = ReactNode | ((props: ButtonIconRenderProps) => ReactNode);

export interface BaseButtonProps extends Omit<PressableProps, 'style' | 'children'> {
  /** Label text. Leave out (with an icon) for an icon button. */
  text?: string;
  variant?: ButtonVariant;
  color?: ButtonColor;
  /** Height, padding, font and icon size. */
  size?: ButtonSize;
  /** Corner radius. Defaults to `md`, or `full` (circle) for icon buttons. */
  rounded?: ButtonRounded;
  /** Stretch to the parent's width. */
  fullWidth?: boolean;
  /** Add a drop shadow (always on for `elevated`). */
  shadow?: boolean;
  /** Override the font size set by `size`. */
  textSize?: ButtonTextSize;
  fontWeight?: ButtonFontWeight;
  loading?: boolean;
  disabled?: boolean;
  /** For icon buttons, the left icon (or the right one if no left icon is given) is the content. */
  renderLeftIcon?: ButtonIcon;
  renderRightIcon?: ButtonIcon;
  /** Count or text in a bubble on the top-right corner; `true` shows a dot. Hidden for 0 / false. */
  badge?: number | string | boolean;
  badgeColor?: ButtonColor;
  /** Numbers above this show as `max+`. */
  badgeMax?: number;
  animation?: ButtonAnimation;
  /** Override the text / icon / spinner colour. */
  foregroundColor?: string;
  /** Rendered behind the content, clipped to the button's shape (e.g. a gradient). */
  background?: ReactNode;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
}

// Metro, Vite and Next.js all replace process.env.NODE_ENV; `__DEV__` exists only in React Native.
declare const process: { env: { NODE_ENV?: string } };
const isDev = process.env.NODE_ENV !== 'production';

const PRESSED_SCALE = 0.95;
// The native driver doesn't exist on web; react-native-web runs the JS driver instead.
const USE_NATIVE_DRIVER = Platform.OS !== 'web';
const BORDER_WIDTH = 1;

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export const BUTTON_SIZES: Record<ButtonSize, { height: number; paddingHorizontal: number; icon: number }> = {
  xs: { height: 28, paddingHorizontal: 10, icon: 14 },
  sm: { height: 34, paddingHorizontal: 12, icon: 16 },
  md: { height: 42, paddingHorizontal: 16, icon: 18 },
  lg: { height: 50, paddingHorizontal: 22, icon: 20 },
  xl: { height: 58, paddingHorizontal: 28, icon: 22 },
};

const VARIANTS: ButtonVariant[] = ['filled', 'tonal', 'outlined', 'text', 'elevated', 'link', 'icon-only'];

/** Text/icon colour for a variant + colour pair in a theme. */
export const getButtonForeground = (theme: Theme, variant: ButtonVariant, color: ButtonColor): string => {
  if (variant === 'filled') return theme.onPalette[color];
  // `light`/`dark` as a text colour would vanish on a same-coloured background.
  if (color === 'light' || color === 'dark') return theme.colors.text;
  return theme.palette[color];
};

const renderIcon = (icon: ButtonIcon | undefined, props: ButtonIconRenderProps): ReactNode => {
  if (icon == null || icon === false) return null;
  if (typeof icon === 'function') return icon(props);
  return isValidElement(icon) || typeof icon !== 'object' ? icon : null;
};

export const BaseButton = ({
  text,
  variant = 'filled',
  color = 'primary',
  size = 'md',
  rounded,
  fullWidth = false,
  shadow = false,
  textSize,
  fontWeight: weight = 'medium',
  loading = false,
  disabled = false,
  renderLeftIcon,
  renderRightIcon,
  badge,
  badgeColor = 'danger',
  badgeMax = 99,
  style,
  textStyle,
  animation = 'none',
  foregroundColor,
  background,
  onPressIn,
  onPressOut,
  onHoverIn,
  onHoverOut,
  onFocus,
  onBlur,
  role,
  'aria-label': ariaLabel,
  accessibilityLabel,
  accessibilityState,
  ...rest
}: BaseButtonProps) => {
  const theme = useTheme();
  const themed = useThemedStyles(theme);
  const hasIcon = renderLeftIcon != null || renderRightIcon != null;
  const isIconOnly = variant === 'icon-only' || (text == null && hasIcon);
  const isLink = variant === 'link';
  const isInactive = disabled || loading;
  const foreground = foregroundColor ?? getButtonForeground(theme, variant, color);
  const iconProps: ButtonIconRenderProps = { color: foreground, size: BUTTON_SIZES[size].icon };
  const radius = theme.borderRadius[rounded ?? (isIconOnly ? 'full' : 'md')];
  // A plain `icon-only` button is a ghost; other variants keep their surface.
  const surface = variant === 'icon-only' ? 'text' : variant;

  const showBadge = badge != null && badge !== false && badge !== 0 && badge !== '';
  const badgeText = typeof badge === 'number' && badge > badgeMax ? `${badgeMax}+` : badge === true ? '' : String(badge);
  const baseLabel = ariaLabel ?? accessibilityLabel ?? text;
  const label = showBadge && badge !== true && baseLabel ? `${baseLabel}, ${badgeText}` : baseLabel;

  const scale = useRef(new Animated.Value(1)).current;
  const reducedMotion = useReducedMotion();
  const animateScale = animation === 'scale' && !reducedMotion;

  const interaction = useInteraction({
    onPressIn: (event) => {
      if (animateScale) springTo(PRESSED_SCALE);
      onPressIn?.(event);
    },
    onPressOut: (event) => {
      if (animateScale) springTo(1);
      onPressOut?.(event);
    },
    onHoverIn,
    onHoverOut,
    onFocus,
    onBlur,
  });

  if (isDev && isIconOnly && !baseLabel) {
    console.warn('codeaxiis-ui: icon-only <Button> needs an accessibilityLabel for screen readers.');
  }

  function springTo(toValue: number) {
    Animated.spring(scale, {
      toValue,
      useNativeDriver: USE_NATIVE_DRIVER,
      speed: 40,
      bounciness: toValue === 1 ? 10 : 0,
    }).start();
  }

  // Hover / press feedback: a translucent layer of the foreground colour (links dim instead).
  const stateLayerAlpha = isInactive ? 0 : interaction.pressed ? 0.16 : interaction.hovered ? 0.08 : 0;
  const innerRadius = Math.max(0, radius - BORDER_WIDTH);

  const content = isIconOnly ? (
    renderIcon(renderLeftIcon ?? renderRightIcon, iconProps)
  ) : (
    <>
      {renderLeftIcon != null && <View style={styles.leftIcon}>{renderIcon(renderLeftIcon, iconProps)}</View>}
      {text != null && (
        <Text
          numberOfLines={1}
          style={[
            styles.text,
            { color: foreground, fontSize: theme.fontSize[textSize ?? size], fontWeight: theme.fontWeight[weight] },
            isLink && styles.linkText,
            textStyle,
          ]}
        >
          {text}
        </Text>
      )}
      {renderRightIcon != null && <View style={styles.rightIcon}>{renderIcon(renderRightIcon, iconProps)}</View>}
    </>
  );

  return (
    <AnimatedPressable
      {...rest}
      {...interaction.handlers}
      disabled={isInactive}
      // aria-* props work on React Native 0.71+ and are the only ones react-native-web reads;
      // accessibilityState is kept for older React Native versions.
      role={role ?? (isLink ? 'link' : 'button')}
      aria-label={label}
      aria-disabled={isInactive}
      aria-busy={loading}
      accessibilityState={{ ...accessibilityState, disabled: isInactive, busy: loading }}
      style={[
        styles.base,
        interactiveStyles.base,
        isLink ? styles.link : isIconOnly ? iconSizeStyles[size] : sizeStyles[size],
        { borderRadius: radius },
        themed[`${surface}_${color}`],
        (shadow || variant === 'elevated') && themed.shadow,
        fullWidth && styles.fullWidth,
        disabled && styles.disabled,
        isInactive && interactiveStyles.inactive,
        isLink && interaction.pressed && styles.linkPressed,
        interaction.focusVisible && focusRingStyle(theme.colors.focusRing),
        style,
        animateScale && { transform: [{ scale }] },
      ]}
    >
      {background != null && (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.clip, { borderRadius: innerRadius }]}>
          {background}
        </View>
      )}
      {stateLayerAlpha > 0 && !isLink && (
        <View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, { borderRadius: innerRadius, backgroundColor: withAlpha(foreground, stateLayerAlpha) }]}
        />
      )}
      {/* Content stays laid out (just hidden) while loading so the button keeps its width. */}
      <View style={[styles.content, loading && styles.hidden]}>{content}</View>
      {loading && <ActivityIndicator size="small" color={foreground} style={styles.spinner} />}
      {showBadge && (
        <View
          pointerEvents="none"
          style={[
            badge === true ? styles.badgeDot : styles.badge,
            isIconOnly ? styles.badgeOnIcon : styles.badgeOnButton,
            { backgroundColor: theme.palette[badgeColor], borderColor: theme.colors.background },
          ]}
        >
          {badge !== true && (
            <Text style={[styles.badgeText, { color: theme.onPalette[badgeColor] }]} numberOfLines={1}>
              {badgeText}
            </Text>
          )}
        </View>
      )}
    </AnimatedPressable>
  );
};

const styles = StyleSheet.create({
  base: {
    alignSelf: 'flex-start',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: BORDER_WIDTH,
    borderColor: 'transparent',
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: {
    textAlign: 'center',
  },
  link: {
    borderWidth: 0,
  },
  linkText: {
    textDecorationLine: 'underline',
  },
  linkPressed: {
    opacity: 0.6,
  },
  leftIcon: {
    marginRight: 8,
  },
  rightIcon: {
    marginLeft: 8,
  },
  hidden: {
    opacity: 0,
  },
  spinner: {
    position: 'absolute',
  },
  clip: {
    overflow: 'hidden',
  },
  fullWidth: {
    alignSelf: 'stretch',
  },
  disabled: {
    opacity: 0.5,
  },
  badge: {
    position: 'absolute',
    minWidth: 20,
    height: 20,
    paddingHorizontal: 5,
    borderRadius: 10,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeDot: {
    position: 'absolute',
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 2,
  },
  badgeOnButton: {
    top: -9,
    right: -9,
  },
  badgeOnIcon: {
    top: -3,
    right: -3,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '700',
    lineHeight: 14,
  },
});

const sizeStyles = StyleSheet.create(
  Object.fromEntries(
    Object.entries(BUTTON_SIZES).map(([key, s]) => [key, { minHeight: s.height, paddingHorizontal: s.paddingHorizontal }]),
  ) as Record<ButtonSize, ViewStyle>,
);

const iconSizeStyles = StyleSheet.create(
  Object.fromEntries(
    Object.entries(BUTTON_SIZES).map(([key, s]) => [key, { width: s.height, height: s.height }]),
  ) as Record<ButtonSize, ViewStyle>,
);

const variantStyle = (theme: Theme, variant: ButtonVariant, color: ButtonColor): ViewStyle => {
  const c = theme.palette[color];
  switch (variant) {
    case 'filled':
      return { backgroundColor: c, borderColor: c };
    case 'tonal':
      return { backgroundColor: color === 'light' ? c : withAlpha(c, theme.mode === 'dark' ? 0.22 : 0.14) };
    case 'outlined':
      return { backgroundColor: 'transparent', borderColor: color === 'light' || color === 'dark' ? theme.colors.border : c };
    case 'elevated':
      return { backgroundColor: theme.colors.surface, borderColor: theme.colors.surface };
    default:
      return { backgroundColor: 'transparent' };
  }
};

const useThemedStyles = makeStyles((theme) => ({
  ...(Object.fromEntries(
    VARIANTS.flatMap((v) =>
      (Object.keys(theme.palette) as ButtonColor[]).map((c) => [`${v}_${c}`, variantStyle(theme, v, c)]),
    ),
  ) as Record<`${ButtonVariant}_${ButtonColor}`, ViewStyle>),
  shadow: Platform.select<ViewStyle>({
    web: { boxShadow: theme.mode === 'dark' ? '0 2px 8px rgba(0, 0, 0, 0.6)' : '0 2px 6px rgba(0, 0, 0, 0.15)' },
    default: {
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: theme.mode === 'dark' ? 0.5 : 0.15,
      shadowRadius: 6,
      elevation: 3,
    },
  }),
}));
