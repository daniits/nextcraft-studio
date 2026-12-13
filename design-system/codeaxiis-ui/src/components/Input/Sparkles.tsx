import { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { USE_NATIVE_DRIVER } from '../../utils/motion';

// Three four-point stars (✦): position (fraction of the box), size, and how they "pop".
const STARS = [
  { top: 0.02, left: 0.4, size: 0.24, delay: 240, rotate: 20, scale: 1.5 },
  { top: 0.2, left: 0.02, size: 0.34, delay: 120, rotate: 10, scale: 1.4 },
  { top: 0.36, left: 0.24, size: 0.62, delay: 0, rotate: 0, scale: 1.25 },
] as const;

/**
 * Sparkles icon for the `gradient` variant. Each time `active` turns on (hover / focus) the stars
 * pop one after another: they grow and twist, then settle.
 */
export const Sparkles = ({ color, size, active, reducedMotion }: { color: string; size: number; active: boolean; reducedMotion: boolean }) => {
  const pops = useRef(STARS.map(() => new Animated.Value(0))).current;

  useEffect(() => {
    if (!active || reducedMotion) return;
    const half = (value: Animated.Value, toValue: number) =>
      Animated.timing(value, { toValue, duration: 250, easing: Easing.inOut(Easing.quad), useNativeDriver: USE_NATIVE_DRIVER });
    Animated.parallel(
      pops.map((value, i) => Animated.sequence([Animated.delay(STARS[i].delay), half(value, 1), half(value, 0)])),
    ).start();
  }, [active, pops, reducedMotion]);

  return (
    <View style={{ width: size, height: size }}>
      {STARS.map((star, i) => (
        <Animated.Text
          key={i}
          style={[
            styles.star,
            {
              color,
              top: star.top * size,
              left: star.left * size,
              fontSize: star.size * size * 1.25,
              lineHeight: star.size * size * 1.25,
              transform: [
                { scale: pops[i].interpolate({ inputRange: [0, 1], outputRange: [1, star.scale] }) },
                { rotate: pops[i].interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${star.rotate}deg`] }) },
              ],
            },
          ]}
        >
          ✦
        </Animated.Text>
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  star: {
    position: 'absolute',
    includeFontPadding: false,
  },
});
