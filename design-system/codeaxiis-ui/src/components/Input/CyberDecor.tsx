import { useEffect, useRef, type ReactNode } from 'react';
import { Animated, Easing, Platform, StyleSheet, View } from 'react-native';
import { withAlpha } from '../../theme';
import { USE_NATIVE_DRIVER } from '../../utils/motion';
import { webOnly } from '../../utils/useInteraction';

export const CYBER_PRIMARY = '#00f2ea';
export const CYBER_SECONDARY = '#a855f7';
export const CYBER_BACKGROUND = 'rgba(13, 13, 13, 0.7)';
export const CYBER_FONT = Platform.select({
  ios: 'Menlo',
  android: 'monospace',
  default: '"Fira Code", Consolas, "Courier New", monospace',
});

const BARS = 10;
const CORNERS = [
  { top: -5, left: -5, borderRightWidth: 0, borderBottomWidth: 0 },
  { top: -5, right: -5, borderLeftWidth: 0, borderBottomWidth: 0 },
  { bottom: -5, left: -5, borderRightWidth: 0, borderTopWidth: 0 },
  { bottom: -5, right: -5, borderLeftWidth: 0, borderTopWidth: 0 },
] as const;

/** Runs `make()` as a loop while `active`, and resets `value` when it stops. */
const useLoop = (active: boolean, value: Animated.Value, make: () => Animated.CompositeAnimation, reset = 0) => {
  useEffect(() => {
    if (!active) {
      value.setValue(reset);
      return undefined;
    }
    const loop = Animated.loop(make());
    loop.start();
    return () => loop.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, value]);
};

/** One bar of the "data stream": pulses up and down, growing from the bottom edge. */
const StreamBar = ({ index, active, color, height }: { index: number; active: boolean; color: string; height: number }) => {
  const pulse = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!active) {
      pulse.setValue(0);
      return undefined;
    }
    const step = (toValue: number) =>
      Animated.timing(pulse, { toValue, duration: 1000, easing: Easing.inOut(Easing.quad), useNativeDriver: USE_NATIVE_DRIVER });
    const loop = Animated.loop(Animated.sequence([step(1), step(0)]));
    // Offset only the first start (like CSS animation-delay) so the bars keep their stagger.
    const timer = setTimeout(() => loop.start(), index * 100);
    return () => {
      clearTimeout(timer);
      loop.stop();
    };
  }, [active, index, pulse]);
  const scale = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.2, 1] });
  return (
    <Animated.View
      style={{
        flex: 1,
        height,
        backgroundColor: color,
        opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.3, 0.8] }),
        // Scale about the bottom edge: shift down by the part that shrank away.
        transform: [{ translateY: pulse.interpolate({ inputRange: [0, 1], outputRange: [(height * (1 - 0.2)) / 2, 0] }) }, { scaleY: scale }],
      }}
    />
  );
};

/**
 * Decorative layers of the `cyber` variant: corner brackets, a thin frame, a radial glow,
 * a scan line sweeping down and a pulsing data stream along the bottom. All inert to touches.
 */
export const CyberDecor = ({
  focused,
  accent,
  fieldHeight,
  reducedMotion,
}: {
  focused: boolean;
  accent: string;
  fieldHeight: number;
  reducedMotion: boolean;
}) => {
  const focus = useRef(new Animated.Value(focused ? 1 : 0)).current;
  const scan = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(focus, { toValue: focused ? 1 : 0, duration: reducedMotion ? 0 : 300, useNativeDriver: false }).start();
  }, [focused, focus, reducedMotion]);

  useLoop(focused && !reducedMotion, scan, () =>
    Animated.timing(scan, { toValue: 1, duration: 4000, easing: Easing.linear, useNativeDriver: USE_NATIVE_DRIVER }),
  );

  const cornerSize = focus.interpolate({ inputRange: [0, 1], outputRange: [16, 20] });
  const cornerWidth = focus.interpolate({ inputRange: [0, 1], outputRange: [2, 3] });
  const cornerOpacity = focus.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1] });

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {/* Frame */}
      <Animated.View
        style={[
          styles.fill,
          {
            borderWidth: 1,
            borderColor: focus.interpolate({ inputRange: [0, 1], outputRange: [withAlpha(accent, 0.2), withAlpha(accent, 0.5)] }),
            opacity: focus.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1] }),
          },
        ]}
      />
      {/* Glow */}
      <Animated.View
        style={[
          styles.fill,
          Platform.OS === 'web'
            ? webOnly({ backgroundImage: `radial-gradient(ellipse at center, ${withAlpha(accent, 0.2)} 0%, transparent 70%)` })
            : { backgroundColor: withAlpha(accent, 0.07) },
          { opacity: focus },
        ]}
      />
      {/* Scan line, clipped to the field */}
      <View style={[styles.fill, styles.clip]}>
        <Animated.View
          style={[
            styles.fill,
            Platform.OS === 'web'
              ? webOnly({
                  backgroundImage: `linear-gradient(to bottom, transparent 0%, ${withAlpha(accent, 0.1)} 48%, ${withAlpha(accent, 0.3)} 50%, ${withAlpha(accent, 0.1)} 52%, transparent 100%)`,
                })
              : null,
            {
              opacity: focused ? scan.interpolate({ inputRange: [0, 0.25, 0.75, 1], outputRange: [0, 0.5, 0.5, 0] }) : 0,
              transform: [{ translateY: scan.interpolate({ inputRange: [0, 1], outputRange: [-fieldHeight, fieldHeight] }) }],
            },
          ]}
        >
          {Platform.OS !== 'web' && <View style={[styles.nativeScan, { backgroundColor: withAlpha(accent, 0.3) }]} />}
        </Animated.View>
      </View>
      {/* Data stream */}
      <Animated.View style={[styles.stream, { opacity: focus }]}>
        {Array.from({ length: BARS }, (_, i) => (
          <StreamBar key={i} index={i} active={focused && !reducedMotion} color={accent} height={5} />
        ))}
      </Animated.View>
      {/* Corner brackets */}
      {CORNERS.map((corner, i) => (
        <Animated.View
          key={i}
          style={[
            styles.corner,
            { borderColor: accent, width: cornerSize, height: cornerSize, borderWidth: cornerWidth, opacity: cornerOpacity },
            corner,
          ]}
        />
      ))}
    </View>
  );
};

/**
 * Label of the `cyber` variant: uppercase, rests inside the field, jumps above it when focused
 * or filled, and glitches (two offset colour copies jitter) as focus arrives.
 */
export const CyberLabel = ({
  children,
  floated,
  focused,
  restingTop,
  floatedTop,
  floatedLeft,
  fontSize,
  smallSize,
  textColor,
  accent,
  reducedMotion,
}: {
  children: ReactNode;
  floated: boolean;
  focused: boolean;
  restingTop: number;
  floatedTop: number;
  floatedLeft: number;
  fontSize: number;
  smallSize: number;
  textColor: string;
  accent: string;
  reducedMotion: boolean;
}) => {
  const float = useRef(new Animated.Value(floated ? 1 : 0)).current;
  const glitch = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    Animated.timing(float, { toValue: floated ? 1 : 0, duration: reducedMotion ? 0 : 300, easing: Easing.out(Easing.quad), useNativeDriver: false }).start();
  }, [floated, float, reducedMotion]);

  useEffect(() => {
    if (!focused || reducedMotion) return;
    glitch.setValue(0);
    Animated.timing(glitch, { toValue: 1, duration: 400, easing: Easing.bezier(0.25, 0.46, 0.45, 0.94), useNativeDriver: false }).start();
  }, [focused, glitch, reducedMotion]);

  const steps = [0, 0.2, 0.4, 0.6, 0.8, 1];
  const jitterX = [0, -3.2, 1.6, -2.4, 2.4, 0];
  const jitterY = [0, 1.6, -1.6, 1.6, -2.4, 0];
  const copyOpacity = glitch.interpolate({ inputRange: [0, 0.05, 0.9, 1], outputRange: [0, 1, 1, 0] });

  const base = {
    fontFamily: CYBER_FONT,
    textTransform: 'uppercase' as const,
    letterSpacing: float.interpolate({ inputRange: [0, 1], outputRange: [fontSize * 0.1, smallSize * 0.1] }),
    fontSize: float.interpolate({ inputRange: [0, 1], outputRange: [fontSize, smallSize] }),
  };

  return (
    <Animated.View
      pointerEvents="none"
      aria-hidden
      style={[
        styles.label,
        {
          top: float.interpolate({ inputRange: [0, 1], outputRange: [restingTop, floatedTop] }),
          left: float.interpolate({ inputRange: [0, 1], outputRange: [0, floatedLeft] }),
        },
      ]}
    >
      <Animated.Text
        numberOfLines={1}
        style={[
          base,
          {
            color: float.interpolate({ inputRange: [0, 1], outputRange: [textColor, accent] }),
            opacity: float.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }),
          },
        ]}
      >
        {children}
      </Animated.Text>
      {focused && (
        <>
          {/* Glitch copies: one runs the jitter forwards, the other in reverse. */}
          <Animated.Text
            numberOfLines={1}
            style={[
              base,
              styles.copy,
              {
                color: CYBER_SECONDARY,
                opacity: copyOpacity,
                transform: [
                  { translateX: glitch.interpolate({ inputRange: steps, outputRange: jitterX }) },
                  { translateY: glitch.interpolate({ inputRange: steps, outputRange: jitterY }) },
                ],
              },
            ]}
          >
            {children}
          </Animated.Text>
          <Animated.Text
            numberOfLines={1}
            style={[
              base,
              styles.copy,
              {
                color: accent,
                opacity: copyOpacity,
                transform: [
                  { translateX: glitch.interpolate({ inputRange: steps, outputRange: [...jitterX].reverse() }) },
                  { translateY: glitch.interpolate({ inputRange: steps, outputRange: [...jitterY].reverse() }) },
                ],
              },
            ]}
          >
            {children}
          </Animated.Text>
        </>
      )}
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  fill: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  clip: {
    overflow: 'hidden',
  },
  nativeScan: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: '50%',
    height: 2,
  },
  stream: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 2,
    height: 5,
    flexDirection: 'row',
    alignItems: 'flex-end',
  },
  corner: {
    position: 'absolute',
  },
  label: {
    position: 'absolute',
  },
  copy: {
    position: 'absolute',
    top: 0,
    left: 0,
  },
});
