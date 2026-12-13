import { useState } from 'react';
import { Platform, StyleSheet, type ViewStyle, type NativeSyntheticEvent, type TargetedEvent, type GestureResponderEvent, type MouseEvent } from 'react-native';

// react-native-web's Animated calls `global.cancelAnimationFrame` whenever an animation is stopped
// (a quick re-press, releasing a hold, unmounting mid-animation). Browsers have no `global` and
// bundlers like Vite don't define one, so those calls would throw.
if (Platform.OS === 'web' && typeof (globalThis as { global?: unknown }).global === 'undefined') {
  (globalThis as { global?: unknown }).global = globalThis;
}

// Focus-visible heuristic (like the :focus-visible polyfill): a focus that follows a key press
// shows the ring, a focus caused by a click or tap doesn't.
let lastInputWasKeyboard = true;
if (Platform.OS === 'web' && typeof document !== 'undefined') {
  const onKey = (e: KeyboardEvent) => {
    if (!e.metaKey && !e.altKey && !e.ctrlKey) lastInputWasKeyboard = true;
  };
  const onPointer = () => {
    lastInputWasKeyboard = false;
  };
  document.addEventListener('keydown', onKey, true);
  document.addEventListener('mousedown', onPointer, true);
  document.addEventListener('pointerdown', onPointer, true);
  document.addEventListener('touchstart', onPointer, true);
}

type FocusEvent = NativeSyntheticEvent<TargetedEvent>;

export interface InteractionHandlers {
  onPressIn?: ((event: GestureResponderEvent) => void) | null;
  onPressOut?: ((event: GestureResponderEvent) => void) | null;
  onHoverIn?: ((event: MouseEvent) => void) | null;
  onHoverOut?: ((event: MouseEvent) => void) | null;
  onFocus?: ((event: FocusEvent) => void) | null;
  onBlur?: ((event: FocusEvent) => void) | null;
}

/** Tracks hover / press / keyboard-focus for a Pressable, chaining the caller's own handlers. */
export const useInteraction = (handlers: InteractionHandlers) => {
  const [pressed, setPressed] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [focusVisible, setFocusVisible] = useState(false);

  return {
    pressed,
    hovered,
    focusVisible,
    handlers: {
      onPressIn: (event: GestureResponderEvent) => {
        setPressed(true);
        handlers.onPressIn?.(event);
      },
      onPressOut: (event: GestureResponderEvent) => {
        setPressed(false);
        handlers.onPressOut?.(event);
      },
      onHoverIn: (event: MouseEvent) => {
        setHovered(true);
        handlers.onHoverIn?.(event);
      },
      onHoverOut: (event: MouseEvent) => {
        setHovered(false);
        handlers.onHoverOut?.(event);
      },
      onFocus: (event: FocusEvent) => {
        setFocusVisible(Platform.OS !== 'web' || lastInputWasKeyboard);
        handlers.onFocus?.(event);
      },
      onBlur: (event: FocusEvent) => {
        setFocusVisible(false);
        handlers.onBlur?.(event);
      },
    },
  };
};

/** Web-only outline shown for keyboard focus (browsers round it to match the border radius). */
export const focusRingStyle = (color: string) =>
  Platform.OS === 'web' ? { outlineColor: color, outlineWidth: 2, outlineStyle: 'solid' as const, outlineOffset: 2 } : null;

// `outlineStyle: 'none'` (hide the browser's own ring) and `not-allowed` are web-only CSS values
// that React Native's types don't include.
export const webOnly = (style: Record<string, string>): ViewStyle => (Platform.OS === 'web' ? (style as unknown as ViewStyle) : {});

export const interactiveStyles: { base: ViewStyle; inactive: ViewStyle } = StyleSheet.create({
  base: webOnly({ cursor: 'pointer', outlineStyle: 'none' }),
  inactive: webOnly({ cursor: 'not-allowed' }),
});
