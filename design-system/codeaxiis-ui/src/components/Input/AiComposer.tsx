import { isValidElement, useEffect, useRef, type ReactNode } from 'react';
import { Animated, Easing, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme, withAlpha } from '../../theme';
import { ArrowUp, PlusIcon, WaveformIcon } from '../../utils/icons';
import { USE_NATIVE_DRIVER } from '../../utils/motion';
import { focusRingStyle, interactiveStyles, useInteraction, webOnly } from '../../utils/useInteraction';
import type { ButtonIcon } from '../BaseButton/BaseButton';

/** Springy "back" easing used throughout the composer (cubic-bezier(0.175, 0.885, 0.32, 1.05)). */
const COMPOSER_EASE = Easing.bezier(0.175, 0.885, 0.32, 1.05);
const SEND_GRADIENT = 'linear-gradient(to top right, #9147ff, #ff4141)';

export interface AttachAction {
  icon: ButtonIcon;
  label: string;
  onPress: () => void;
}

const renderGlyph = (icon: ButtonIcon, color: string, size: number): ReactNode =>
  typeof icon === 'function' ? icon({ color, size }) : isValidElement(icon) ? icon : null;

/** Loops `make()` while mounted and `active`. */
const useLoop = (active: boolean, make: () => Animated.CompositeAnimation, deps: unknown[] = []) => {
  useEffect(() => {
    if (!active) return undefined;
    const loop = Animated.loop(make());
    loop.start();
    return () => loop.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, ...deps]);
};

const loopValue = (value: Animated.Value, duration: number, easing = Easing.linear) =>
  Animated.timing(value, { toValue: 1, duration, easing, useNativeDriver: USE_NATIVE_DRIVER });

/** A soft colour blob orbiting the centre of the orb while pulsing in size. */
const Blob = ({
  size,
  color,
  gradient,
  duration,
  offset,
  opacity = 1,
}: {
  size: number;
  color: string;
  gradient?: string;
  duration: number;
  offset: number;
  opacity?: number;
}) => {
  const turn = useRef(new Animated.Value(0)).current;
  useLoop(true, () => loopValue(turn, duration));
  return (
    <Animated.View
      style={[
        styles.center,
        {
          transform: [
            { rotate: turn.interpolate({ inputRange: [0, 1], outputRange: [`${offset}deg`, `${offset + 360}deg`] }) },
          ],
        },
      ]}
    >
      <Animated.View
        style={[
          {
            width: size,
            height: size,
            borderRadius: size / 2,
            backgroundColor: color,
            opacity,
            transform: [
              { translateX: size / 2 },
              { scale: turn.interpolate({ inputRange: [0, 0.25, 0.5, 0.75, 1], outputRange: [0.9, 1.6, 0.8, 1.2, 0.9] }) },
            ],
          },
          gradient ? webOnly({ backgroundImage: gradient }) : null,
        ]}
      />
    </Animated.View>
  );
};

/** Ring spinning in 3D around the orb. */
const Ring = ({ size, duration, phase, color }: { size: number; duration: number; phase: number; color: string }) => {
  const turn = useRef(new Animated.Value(0)).current;
  useLoop(true, () => loopValue(turn, duration, Easing.inOut(Easing.ease)));
  const angle = turn.interpolate({ inputRange: [0, 1], outputRange: [`${phase}deg`, `${phase + 360}deg`] });
  return (
    <Animated.View
      style={[
        StyleSheet.absoluteFill,
        {
          borderRadius: size / 2,
          borderWidth: Math.max(3, size * 0.04),
          borderColor: color,
          opacity: 0.9,
          transform: [{ perspective: 176 }, { rotateY: angle }, { rotateX: angle }, { rotateZ: angle }],
        },
      ]}
    />
  );
};

/** Expanding glow ring around the orb ("listening" pulse). */
const Wave = ({ size, delay }: { size: number; delay: number }) => {
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(loopValue(t, 1500));
    const timer = setTimeout(() => loop.start(), delay);
    return () => {
      clearTimeout(timer);
      loop.stop();
    };
  }, [t, delay]);
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.wave,
        { width: size, height: size, borderRadius: size / 2 },
        Platform.OS === 'web'
          ? webOnly({ boxShadow: '0 0 30px rgba(234, 170, 255, 0.9)' })
          : { shadowColor: '#eaaaff', shadowOpacity: 0.9, shadowRadius: 15, shadowOffset: { width: 0, height: 0 } },
        {
          opacity: t.interpolate({ inputRange: [0, 0.35, 0.7, 1], outputRange: [0, 1, 0, 0] }),
          transform: [{ scale: t.interpolate({ inputRange: [0, 0.35, 0.7, 1], outputRange: [1, 1.3, 1.6, 1.6] }) }],
        },
      ]}
    />
  );
};

/** Animated "AI" orb: orbiting colour blobs inside a glass sphere, 3D rings and pulsing waves. */
export const AiOrb = ({ size = 150 }: { size?: number }) => {
  const breathe = useRef(new Animated.Value(0)).current;
  useLoop(true, () =>
    Animated.sequence([
      Animated.timing(breathe, { toValue: 1, duration: 2500, easing: Easing.inOut(Easing.ease), useNativeDriver: USE_NATIVE_DRIVER }),
      Animated.timing(breathe, { toValue: 0, duration: 2500, easing: Easing.inOut(Easing.ease), useNativeDriver: USE_NATIVE_DRIVER }),
    ]),
  );
  return (
    <Animated.View
      style={{
        width: size,
        height: size,
        alignItems: 'center',
        justifyContent: 'center',
        transform: [{ scale: breathe.interpolate({ inputRange: [0, 1], outputRange: [0.97, 1] }) }],
      }}
    >
      <Wave size={size} delay={0} />
      <Wave size={size} delay={400} />
      <View style={[styles.sphere, { width: size, height: size, borderRadius: size / 2 }]}>
        <Blob size={size * 2} color="#6d67c8" duration={5200} offset={270} />
        <Blob size={size * 1.33} color="#a79ae2" gradient="radial-gradient(50% 50% at center, #c979ee, #74bcd6)" duration={5500} offset={0} />
        <Blob size={size * 0.67} color="#f0b0bd" gradient="radial-gradient(50% 50% at center, #ef788c, #e7e7fb)" duration={6000} offset={90} />
        <Blob size={size} color="#eb7fc6" gradient="radial-gradient(50% 50% at center, #eb7fc6, transparent)" duration={4800} offset={180} opacity={0.6} />
        <Ring size={size} duration={10000} phase={180} color="rgba(255, 255, 255, 0.85)" />
        <Ring size={size} duration={10000} phase={90} color="rgba(190, 160, 255, 0.85)" />
      </View>
      {/* Glass highlight over the sphere */}
      <View
        pointerEvents="none"
        style={[
          styles.glass,
          { width: size + 8, height: size + 8, borderRadius: (size + 8) / 2 },
          Platform.OS === 'web'
            ? webOnly({
                backgroundImage: `radial-gradient(${size / 2}px at 70% 30%, rgba(255, 255, 255, 0.7), transparent)`,
                boxShadow: '0 0 50px rgba(255, 255, 255, 0.3), 0 50px 50px rgba(0, 0, 0, 0.3), 0 0 25px rgba(255, 255, 255, 1)',
              })
            : { borderWidth: 1, borderColor: 'rgba(255, 255, 255, 0.6)' },
        ]}
      >
        {Platform.OS !== 'web' && (
          <View style={[styles.nativeShine, { width: size * 0.35, height: size * 0.35, borderRadius: size, top: size * 0.12, right: size * 0.18 }]} />
        )}
      </View>
    </Animated.View>
  );
};

/** Big card shown while a voice conversation is active; pressing it ends the conversation. */
export const AiConversationCard = ({
  visible,
  onCancel,
  size = 300,
  title = 'Conversation Started',
  subtitle = 'Press to cancel the conversation',
}: {
  visible: boolean;
  onCancel: () => void;
  size?: number;
  title?: string;
  subtitle?: string;
}) => {
  const theme = useTheme();
  const open = useRef(new Animated.Value(0)).current;
  const shimmer = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(open, { toValue: visible ? 1 : 0, duration: 500, easing: COMPOSER_EASE, useNativeDriver: USE_NATIVE_DRIVER }).start();
  }, [visible, open]);

  useLoop(visible, () =>
    Animated.sequence([
      Animated.timing(shimmer, { toValue: 1, duration: 1500, useNativeDriver: false }),
      Animated.timing(shimmer, { toValue: 0, duration: 1500, useNativeDriver: false }),
    ]),
  );

  const scale = open.interpolate({ inputRange: [0, 1], outputRange: [0.12, 1] });
  const dark = theme.mode === 'dark';

  return (
    <Animated.View
      pointerEvents={visible ? 'auto' : 'none'}
      style={[
        styles.card,
        {
          width: size,
          height: size,
          top: -size / 2,
          backgroundColor: dark ? '#262626' : '#e9e9e9',
          opacity: open,
          // Grow out of the voice button on the right edge.
          transform: [{ translateX: open.interpolate({ inputRange: [0, 1], outputRange: [(size * (1 - 0.12)) / 2, 0] }) }, { scale }],
        },
        Platform.OS === 'web'
          ? webOnly({ boxShadow: '0 10px 40px rgba(0, 0, 60, 0.25), inset 0 0 10px rgba(255, 255, 255, 0.5)' })
          : { shadowColor: '#00003c', shadowOpacity: 0.25, shadowRadius: 20, shadowOffset: { width: 0, height: 10 }, elevation: 12 },
      ]}
    >
      <Pressable onPress={onCancel} role="button" aria-label={subtitle} style={styles.cardInner}>
        <Animated.Text
          style={[
            styles.cardTitle,
            { color: shimmer.interpolate({ inputRange: [0, 0.5, 1], outputRange: ['#959595', '#e770cd', '#959595'] }) },
          ]}
        >
          {title}
        </Animated.Text>
        {visible && <AiOrb size={size * 0.5} />}
        <Text style={[styles.cardSubtitle, { color: dark ? '#d4d4d4' : '#2b2b2b' }]}>{subtitle}</Text>
      </Pressable>
    </Animated.View>
  );
};

/**
 * Left side of the AI composer, outside the pill: quick attach actions while idle, replaced by a
 * single + button once the box is focused or has text.
 */
export const AiAttachArea = ({
  expanded,
  hidden,
  actions,
  onPlus,
  plusLabel,
  background,
}: {
  expanded: boolean;
  hidden: boolean;
  actions: readonly AttachAction[];
  onPlus?: () => void;
  plusLabel: string;
  background: string;
}) => {
  const theme = useTheme();
  const t = useRef(new Animated.Value(expanded ? 1 : 0)).current;
  const muted = theme.mode === 'dark' ? '#8a8a8a' : '#aaaaaa';

  useEffect(() => {
    Animated.timing(t, { toValue: expanded || actions.length === 0 ? 1 : 0, duration: 500, easing: COMPOSER_EASE, useNativeDriver: false }).start();
  }, [expanded, actions.length, t]);

  const idleWidth = actions.length * 34;
  const plusWidth = onPlus ? 44 : 0;

  return (
    <Animated.View
      style={[
        styles.attachArea,
        { width: t.interpolate({ inputRange: [0, 1], outputRange: [idleWidth, plusWidth] }), opacity: hidden ? 0 : 1 },
      ]}
      pointerEvents={hidden ? 'none' : 'auto'}
    >
      {actions.length > 0 && (
        <Animated.View
          pointerEvents={expanded ? 'none' : 'auto'}
          style={[styles.actions, { opacity: t.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) }]}
        >
          {actions.map((action) => (
            <ActionIcon key={action.label} action={action} color={muted} />
          ))}
        </Animated.View>
      )}
      {onPlus && (
        <Animated.View
          pointerEvents={expanded || actions.length === 0 ? 'auto' : 'none'}
          style={{ opacity: t, transform: [{ translateX: t.interpolate({ inputRange: [0, 1], outputRange: [-20, 0] }) }] }}
        >
          <Pressable
            onPress={onPlus}
            role="button"
            aria-label={plusLabel}
            style={[styles.plus, { backgroundColor: background }, interactiveStyles.base]}
          >
            <PlusIcon color={muted} size={20} />
          </Pressable>
        </Animated.View>
      )}
    </Animated.View>
  );
};

const ActionIcon = ({ action, color }: { action: AttachAction; color: string }) => {
  const theme = useTheme();
  const interaction = useInteraction({});
  const lit = interaction.hovered || interaction.focusVisible;
  return (
    <Pressable
      {...interaction.handlers}
      onPress={action.onPress}
      role="button"
      aria-label={action.label}
      style={[
        styles.action,
        interactiveStyles.base,
        { transform: [{ scale: lit ? 1.1 : 1 }] },
        interaction.focusVisible && focusRingStyle(theme.colors.focusRing),
      ]}
    >
      {renderGlyph(action.icon, lit ? theme.colors.text : color, 20)}
    </Pressable>
  );
};

/** Right side of the pill: a voice button while empty, swapped for a gradient send button once there is text. */
export const AiSendVoice = ({
  hasText,
  showVoice,
  onSend,
  onVoice,
  sendLabel,
  voiceLabel,
}: {
  hasText: boolean;
  showVoice: boolean;
  onSend: () => void;
  onVoice: () => void;
  sendLabel: string;
  voiceLabel: string;
}) => {
  const theme = useTheme();
  const t = useRef(new Animated.Value(hasText ? 1 : 0)).current;
  const voice = useInteraction({});

  useEffect(() => {
    Animated.timing(t, { toValue: hasText ? 1 : 0, duration: 500, easing: COMPOSER_EASE, useNativeDriver: USE_NATIVE_DRIVER }).start();
  }, [hasText, t]);

  return (
    <View style={styles.sendSlot}>
      {showVoice && (
        <Animated.View
          pointerEvents={hasText ? 'none' : 'auto'}
          style={[styles.slotLayer, { opacity: t.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }), transform: [{ scale: t.interpolate({ inputRange: [0, 1], outputRange: [1, 0.25] }) }] }]}
        >
          <Pressable
            {...voice.handlers}
            onPress={onVoice}
            role="button"
            aria-label={voiceLabel}
            style={[styles.slotButton, interactiveStyles.base, voice.focusVisible && focusRingStyle(theme.colors.focusRing)]}
          >
            <WaveformIcon color={voice.hovered ? theme.colors.text : '#959595'} size={22} />
          </Pressable>
        </Animated.View>
      )}
      <Animated.View
        pointerEvents={hasText ? 'auto' : 'none'}
        style={[styles.slotLayer, { opacity: t, transform: [{ scale: t.interpolate({ inputRange: [0, 1], outputRange: [0.25, 1] }) }] }]}
      >
        <Pressable
          onPress={onSend}
          disabled={!hasText}
          role="button"
          aria-label={sendLabel}
          style={({ pressed }) => [
            styles.slotButton,
            styles.sendButton,
            Platform.OS === 'web' ? webOnly({ backgroundImage: SEND_GRADIENT, boxShadow: 'inset 0 0 4px rgba(255, 255, 255, 0.5)' }) : null,
            interactiveStyles.base,
            pressed && { transform: [{ scale: 0.9 }] },
          ]}
        >
          <ArrowUp color="#e9e9e9" size={18} />
        </Pressable>
      </Animated.View>
    </View>
  );
};

/** Pill background of the AI composer. */
export const aiPillBackground = (dark: boolean) => (dark ? withAlpha('#ffffff', 0.1) : '#e9e9e9');

const styles = StyleSheet.create({
  center: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sphere: {
    overflow: 'hidden',
    backgroundColor: '#b6a9f8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  glass: {
    position: 'absolute',
  },
  nativeShine: {
    position: 'absolute',
    backgroundColor: 'rgba(255, 255, 255, 0.35)',
  },
  wave: {
    position: 'absolute',
    borderWidth: 2,
    borderColor: '#ffffff',
  },
  card: {
    position: 'absolute',
    right: 0,
    borderRadius: 48,
    zIndex: 50,
    overflow: 'hidden',
  },
  cardInner: {
    flex: 1,
    padding: 20,
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  cardTitle: {
    fontSize: 20,
    fontWeight: '500',
  },
  cardSubtitle: {
    fontSize: 12,
  },
  attachArea: {
    height: 44,
    justifyContent: 'center',
    overflow: 'hidden',
  },
  actions: {
    position: 'absolute',
    left: 0,
    flexDirection: 'row',
  },
  action: {
    width: 30,
    height: 30,
    margin: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  plus: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendSlot: {
    width: 36,
    height: 36,
    marginLeft: 6,
    marginRight: -6,
  },
  slotLayer: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  slotButton: {
    flex: 1,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendButton: {
    backgroundColor: '#9147ff',
  },
});
