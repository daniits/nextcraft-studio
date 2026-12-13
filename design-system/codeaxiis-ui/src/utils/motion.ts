import { Easing, Platform, type ViewStyle } from 'react-native';
import { withAlpha } from '../theme/color';

/** Soft "ease-out quint": starts quickly, settles gently. Used for hover/expand transitions. */
export const EASE_OUT = Easing.bezier(0.22, 1, 0.36, 1);

/** Transforms and opacity can run on the native thread except on web (react-native-web has no native driver). */
export const USE_NATIVE_DRIVER = Platform.OS !== 'web';

/** Springy press/hover scale settings shared by the animated buttons. */
export const SCALE_SPRING = { speed: 24, bounciness: 9 } as const;

/**
 * Coloured glow under a button. On the web the shadow eases in with a CSS transition;
 * on iOS the shadow takes the colour (Android elevation shadows stay neutral).
 */
export const glowStyle = (color: string, active: boolean, dark: boolean): ViewStyle =>
  Platform.OS === 'web'
    ? ({
        boxShadow: active ? `0 8px 22px ${withAlpha(color, 0.45)}` : dark ? '0 2px 10px rgba(0, 0, 0, 0.5)' : '2px 2px 10px rgba(0, 0, 0, 0.11)',
        transitionProperty: 'box-shadow',
        transitionDuration: '350ms',
        transitionTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)',
      } as unknown as ViewStyle)
    : {
        shadowColor: active ? color : '#000',
        shadowOffset: { width: 0, height: active ? 6 : 2 },
        shadowOpacity: active ? 0.45 : dark ? 0.5 : 0.12,
        shadowRadius: active ? 14 : 8,
        elevation: active ? 8 : 3,
      };
