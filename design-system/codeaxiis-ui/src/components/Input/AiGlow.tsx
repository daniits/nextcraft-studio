import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Platform, Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { withAlpha } from '../../theme';
import { ArrowUp } from '../../utils/icons';
import { EASE_OUT, USE_NATIVE_DRIVER } from '../../utils/motion';
import { focusRingStyle, interactiveStyles, useInteraction, webOnly } from '../../utils/useInteraction';

/** Gemini / Apple Intelligence style blue, violet, pink, amber. */
export const DEFAULT_GLOW_COLORS: readonly string[] = ['#4f8cff', '#a66cff', '#ff6fa8', '#ffb547'];
/** Thickness of the glowing border. */
export const GLOW_BORDER = 2;

// Spin speeds in degrees per millisecond: one turn in 8 s idle, 4 s active, 1.2 s while loading.
const SPEED = { idle: 360 / 8000, active: 360 / 4000, loading: 360 / 1200 };

const gradientOf = (colors: readonly string[], web: boolean) => {
  const stops = [...colors, colors[0]].join(', ');
  // Native only draws linear gradients; spinning a big square of one still reads as a moving glow.
  return web ? `conic-gradient(from 0deg, ${stops})` : `linear-gradient(90deg, ${stops})`;
};

/**
 * Coloured border that keeps spinning around the field, plus a blurred halo behind it (web).
 * The speed eases between states instead of jumping, so the colours never skip.
 */
export const GlowLayers = ({
  colors,
  radius,
  active,
  loading,
  reducedMotion,
}: {
  colors: readonly string[];
  radius: number;
  active: boolean;
  loading: boolean;
  reducedMotion: boolean;
}) => {
  const angle = useRef(new Animated.Value(0)).current;
  const halo = useRef(new Animated.Value(0.35)).current;
  const speed = useRef(SPEED.idle);
  const target = useRef(SPEED.idle);
  const [side, setSide] = useState(0);
  target.current = loading ? SPEED.loading : active ? SPEED.active : SPEED.idle;

  useEffect(() => {
    if (reducedMotion) return undefined;
    let frame = 0;
    let last: number | null = null;
    let deg = 0;
    const tick = (now: number) => {
      if (last != null) {
        speed.current += (target.current - speed.current) * 0.04;
        deg = (deg + (now - last) * speed.current) % 360;
        angle.setValue(deg);
      }
      last = now;
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [angle, reducedMotion]);

  useEffect(() => {
    Animated.timing(halo, {
      toValue: loading ? 0.95 : active ? 0.7 : 0.35,
      duration: reducedMotion ? 0 : 400,
      easing: EASE_OUT,
      useNativeDriver: false,
    }).start();
  }, [active, loading, halo, reducedMotion]);

  // The spinning square must cover the frame's diagonal so no corner is ever left uncoloured.
  const measure = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setSide(Math.ceil(Math.hypot(width, height)));
  };

  const web = Platform.OS === 'web';
  const spinner = (
    <Animated.View
      style={[
        styles.square,
        { width: side, height: side, marginLeft: -side / 2, marginTop: -side / 2 },
        { backgroundColor: colors[0], transform: [{ rotate: angle.interpolate({ inputRange: [0, 360], outputRange: ['0deg', '360deg'] }) }] },
        web ? webOnly({ backgroundImage: gradientOf(colors, true) }) : { experimental_backgroundImage: gradientOf(colors, false) },
      ]}
    />
  );

  return (
    <>
      {web && (
        <Animated.View
          pointerEvents="none"
          aria-hidden
          style={[styles.layer, { borderRadius: radius, opacity: halo }, webOnly({ filter: 'blur(14px)' })]}
        >
          {side > 0 && spinner}
        </Animated.View>
      )}
      <View pointerEvents="none" aria-hidden onLayout={measure} style={[styles.layer, { borderRadius: radius }]}>
        {side > 0 && spinner}
      </View>
    </>
  );
};

/** Hints that take turns in the empty field, each sliding up and out as the next slides in. */
export const RotatingPlaceholder = ({
  items,
  color,
  fontSize,
  top,
  reducedMotion,
  interval = 3000,
}: {
  items: readonly string[];
  color: string;
  fontSize: number;
  top: number;
  reducedMotion: boolean;
  interval?: number;
}) => {
  const [index, setIndex] = useState(0);
  // 0 below (entering), 1 in place, 2 above (leaving).
  const t = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (items.length < 2) return undefined;
    const timer = setInterval(() => {
      if (reducedMotion) {
        setIndex((i) => (i + 1) % items.length);
        return;
      }
      Animated.timing(t, { toValue: 2, duration: 250, easing: Easing.in(Easing.quad), useNativeDriver: USE_NATIVE_DRIVER }).start(() => {
        setIndex((i) => (i + 1) % items.length);
        t.setValue(0);
        Animated.timing(t, { toValue: 1, duration: 350, easing: EASE_OUT, useNativeDriver: USE_NATIVE_DRIVER }).start();
      });
    }, interval);
    return () => clearInterval(timer);
  }, [items.length, interval, reducedMotion, t]);

  return (
    <View pointerEvents="none" aria-hidden style={[styles.placeholder, { paddingTop: top }]}>
      <Animated.Text
        numberOfLines={1}
        style={{
          color,
          fontSize,
          opacity: t.interpolate({ inputRange: [0, 1, 2], outputRange: [0, 1, 0] }),
          transform: [{ translateY: t.interpolate({ inputRange: [0, 1, 2], outputRange: [10, 0, -10] }) }],
        }}
      >
        {items[index % items.length]}
      </Animated.Text>
    </View>
  );
};

/** Round gradient "ask" button; dim while the field is empty, a spinning ring while loading. */
export const GlowSubmit = ({
  colors,
  label,
  active,
  loading,
  onPress,
  size,
  reducedMotion,
  focusRing,
}: {
  colors: readonly string[];
  label: string;
  active: boolean;
  loading: boolean;
  onPress: () => void;
  size: number;
  reducedMotion: boolean;
  focusRing: string;
}) => {
  const interaction = useInteraction({});
  const spin = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!loading || reducedMotion) {
      spin.setValue(0);
      return undefined;
    }
    const loop = Animated.loop(Animated.timing(spin, { toValue: 1, duration: 800, easing: Easing.linear, useNativeDriver: USE_NATIVE_DRIVER }));
    loop.start();
    return () => loop.stop();
  }, [loading, reducedMotion, spin]);

  const box = size + 14;
  const gradient = `linear-gradient(135deg, ${colors.join(', ')})`;
  const enabled = active && !loading;
  return (
    <Pressable
      {...interaction.handlers}
      onPress={onPress}
      disabled={!enabled}
      role="button"
      aria-label={loading ? 'Thinking' : label}
      aria-busy={loading}
      aria-disabled={!enabled}
      hitSlop={6}
      style={[
        styles.submit,
        { width: box, height: box, borderRadius: box / 2, backgroundColor: colors[1] ?? colors[0] },
        Platform.OS === 'web'
          ? webOnly({
              backgroundImage: gradient,
              boxShadow: enabled && interaction.hovered ? `0 4px 14px ${withAlpha(colors[1] ?? colors[0], 0.55)}` : '0 0 0 rgba(0, 0, 0, 0)',
              transitionProperty: 'box-shadow, opacity, transform',
              transitionDuration: '200ms',
            })
          : { experimental_backgroundImage: gradient },
        interactiveStyles.base,
        !active && !loading && styles.dim,
        enabled && interaction.hovered && styles.lift,
        interaction.pressed && enabled && styles.pressed,
        interaction.focusVisible && focusRingStyle(focusRing),
      ]}
    >
      {loading ? (
        <Animated.View
          style={[
            styles.ring,
            { width: size * 0.8, height: size * 0.8, borderRadius: size },
            { transform: [{ rotate: spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }] },
          ]}
        />
      ) : (
        <ArrowUp color="#ffffff" size={size * 0.9} />
      )}
    </Pressable>
  );
};

const styles = StyleSheet.create({
  layer: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    overflow: 'hidden',
  },
  square: {
    position: 'absolute',
    left: '50%',
    top: '50%',
  },
  placeholder: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    justifyContent: 'center',
    overflow: 'hidden',
  },
  submit: {
    marginLeft: 8,
    marginRight: -4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dim: {
    opacity: 0.4,
  },
  lift: {
    transform: [{ scale: 1.06 }],
  },
  pressed: {
    transform: [{ scale: 0.92 }],
  },
  ring: {
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.95)',
    borderTopColor: 'transparent',
  },
});
