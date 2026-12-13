import {
  forwardRef,
  isValidElement,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type ComponentRef,
  type ForwardRefExoticComponent,
  type ReactNode,
  type RefAttributes,
} from 'react';
import {
  Animated,
  Easing,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { useTheme, withAlpha, type PaletteColor, type ThemeRadius } from '../../theme';
import { AttachIcon, ClearIcon, EyeIcon, MailIcon, MicIcon, PaperPlane, SearchIcon } from '../../utils/icons';
import { getSpeechRecognition, type SpeechRecognitionLike } from '../../utils/speech';
import { EASE_OUT, USE_NATIVE_DRIVER } from '../../utils/motion';

const MATERIAL_EASE = Easing.bezier(0.4, 0, 0.2, 1);
const NO_ACTIONS: readonly AttachAction[] = [];
// hsl(278, 44%, 73%) to hsl(35, 81%, 73%).
const DEFAULT_GRADIENT: readonly [string, string] = ['#c29cd8', '#f2c382'];
// Dips slightly before rising and overshoots before settling (easeInOutBack).
const BOUNCE_EASE = Easing.bezier(0.68, -0.55, 0.265, 1.55);
import { pickFiles, type WebFile } from '../../utils/files';
import { formatShortcut, listenForShortcut } from '../../utils/shortcut';
import { AiAttachArea, AiConversationCard, AiSendVoice, aiPillBackground, type AttachAction } from './AiComposer';
import { Sparkles } from './Sparkles';
import { DEFAULT_GLOW_COLORS, GLOW_BORDER, GlowLayers, GlowSubmit, RotatingPlaceholder } from './AiGlow';
import { SuggestionsPanel, type InputSuggestion, type InputSuggestionSection } from './Suggestions';
import { CYBER_BACKGROUND, CYBER_FONT, CYBER_PRIMARY, CyberDecor, CyberLabel } from './CyberDecor';
import { focusRingStyle, interactiveStyles, useInteraction, webOnly } from '../../utils/useInteraction';
import { useReducedMotion } from '../../utils/useReducedMotion';
import type { ButtonIcon, ButtonIconRenderProps } from '../BaseButton/BaseButton';

export type InputType = 'text' | 'password' | 'email' | 'number' | 'phone' | 'url' | 'search' | 'textarea' | 'message';

export type { WebFile } from '../../utils/files';
/**
 * - `wave`: underline field whose label letters float up one after another and whose bar grows from the centre
 * - `command`: soft filled field like a command palette; with `type="search"` the icon slides in once there is text
 * - `soft`: light borderless pill with a soft shadow on hover / focus; with `type="search"` the icon becomes a button on the right
 * - `notched`: Material-style outline; the label moves up onto the border, cutting a gap in the line
 * - `bounce`: underline field whose full-size label letters spring up one after another; the line lights up
 * - `pill`: white search-bar pill with a thin border; on hover / focus the border fades and a shadow lifts it
 * - `solid`: tinted pill that turns clear with an accent outline on focus; its clear button is an accent circle
 * - `card`: white card with a shadow that deepens on hover, a border that appears, and a left icon that spins
 * - `cyber`: dark monospace terminal field: corner brackets, glow, a sweeping scan line, a data stream
 *   and a glitching label (cyan by default; `color` changes it)
 * - `ai`: AI-chat composer for `type="message"`: quick attach actions outside the pill that turn into a +,
 *   a voice button that opens an animated "conversation" card, and a gradient send button once there is text
 * - `gradient`: gradient border with a deep shadow and a sparkles icon that pops on hover / focus
 * - `glow`: AI search bar: a multicolour border that keeps spinning (faster on focus, fastest while
 *   `loading`), a blurred halo, sparkles and a gradient ask button; pairs well with `placeholders`
 */
export type InputVariant =
  | 'outlined'
  | 'filled'
  | 'underline'
  | 'wave'
  | 'command'
  | 'soft'
  | 'notched'
  | 'bounce'
  | 'pill'
  | 'solid'
  | 'card'
  | 'cyber'
  | 'ai'
  | 'gradient'
  | 'glow';
export type InputSize = 'sm' | 'md' | 'lg';
export type InputRef = ComponentRef<typeof TextInput>;

export interface InputProps extends Omit<TextInputProps, 'style' | 'editable' | 'secureTextEntry' | 'multiline'> {
  /** Sets the keyboard, autofill and extras: `password` gets a show/hide toggle, `search` an icon and clear button. */
  type?: InputType;
  /** Floats above the text once the field is focused or filled. */
  label?: string;
  variant?: InputVariant;
  size?: InputSize;
  rounded?: ThemeRadius;
  /** Border / label colour while focused. */
  color?: PaletteColor;
  /**
   * `notched` variant: colour behind the floated label, so it cuts the border cleanly. Defaults to the
   * theme background; set it to the surface colour when the field sits on a card.
   */
  labelBackground?: string;
  /** Hint under the field. */
  helperText?: string;
  /** `true` for a red field, or a message to show instead of the helper text. */
  error?: boolean | string;
  required?: boolean;
  disabled?: boolean;
  readOnly?: boolean;
  /** Show an × that empties the field (on by default for `search`). */
  clearable?: boolean;
  /** Show `length / maxLength` under the field (needs `maxLength`). */
  showCount?: boolean;
  /** Visible lines for `textarea`. */
  rows?: number;
  renderLeftIcon?: ButtonIcon;
  renderRightIcon?: ButtonIcon;
  /**
   * Keyboard shortcut that focuses the field from anywhere on the page (web), shown as a key cap
   * until the field is focused or filled: `'/'`, `'k'`, `'mod+k'` (Cmd on Mac, Ctrl elsewhere).
   * Esc then leaves the field.
   */
  shortcut?: string;
  /**
   * Show a microphone button. On the web it uses the browser's speech recognition (Chrome, Edge,
   * Safari) to type what the user says, then calls `onSearch` for `type="search"`. Where that is not
   * available (native apps, Firefox) it calls `onVoicePress` instead, and is hidden if that is not set.
   */
  voice?: boolean;
  /** Speech recognition language, e.g. `'en-US'`, `'ur-PK'`. Defaults to the browser language. */
  voiceLang?: string;
  /** Called by the mic button where built-in speech recognition is not available. */
  onVoicePress?: () => void;
  /** Accessible name of the mic button. */
  voiceLabel?: string;
  /** `search` type: called with the text on Enter / the keyboard's Search key, and by the search button of the `soft` variant. */
  onSearch?: (text: string) => void;
  /** `message` type: called with the trimmed text when the user sends (button, Enter or the keyboard's Send key). */
  onSend?: (text: string) => void;
  /**
   * `message` type: shows an attach (+) button. On the web it opens the file picker and passes the
   * chosen files; on native it is called with no files so the app can open its own picker.
   */
  onAttach?: (files?: readonly WebFile[]) => void;
  /**
   * Dropdown shown under the field while it is focused: headed sections of `list` or `cards` items
   * (recent searches, results...). Choosing one fills the field and, for `type="search"`, calls `onSearch`.
   */
  suggestions?: readonly InputSuggestionSection[];
  /** Called when a suggestion is chosen. */
  onSuggestionPress?: (item: InputSuggestion) => void;
  /** Extra icon buttons on the right, e.g. search by image: `{ icon, label, onPress }[]`. */
  actions?: readonly AttachAction[];
  /** `soft` search: put the search button on the left instead of the right. */
  searchPosition?: 'left' | 'right';
  /**
   * Hints that take turns in the empty field (every 3 s), sliding up like an AI prompt box:
   * `['Ask anything...', 'Summarise this page', 'Plan a trip to Hunza']`. Replaces `placeholder`.
   */
  placeholders?: readonly string[];
  /** `glow` variant: the colours spinning around the border (2 or more). */
  glowColors?: readonly string[];
  /** `glow` variant: an answer is on its way; the border spins fast and the ask button shows a spinner. */
  loading?: boolean;
  /** `glow` variant: accessible name of the ask button (default `'Ask AI'`). */
  submitLabel?: string;
  /** `gradient` variant: the two border colours. */
  gradientColors?: readonly [string, string];
  /** `ai` variant: quick attach buttons shown left of the box while it is idle (e.g. camera, photo, file). */
  attachActions?: readonly AttachAction[];
  /** `ai` variant: called when the voice conversation card opens (`true`) and closes (`false`). */
  onVoiceChange?: (active: boolean) => void;
  /** File types the web picker offers (default images). */
  attachAccept?: string;
  /** Tooltip and accessible name of the attach button. */
  attachLabel?: string;
  /** Accessible name of the send button. */
  sendLabel?: string;
  /** Stretch to the parent's width (default). */
  fullWidth?: boolean;
  /** Start narrow and widen while focused or filled (turns off `fullWidth`). */
  expandOnFocus?: boolean;
  /** Width while collapsed, with `expandOnFocus`. */
  collapsedWidth?: number;
  /** Width while expanded, with `expandOnFocus`. */
  expandedWidth?: number;
  /** Outer container (border box). */
  style?: StyleProp<ViewStyle>;
  /** The text itself. */
  inputStyle?: StyleProp<TextStyle>;
}

const SIZES: Record<InputSize, { height: number; labelHeight: number; font: number; small: number; px: number; icon: number }> = {
  sm: { height: 40, labelHeight: 50, font: 14, small: 11, px: 10, icon: 16 },
  md: { height: 46, labelHeight: 56, font: 16, small: 12, px: 12, icon: 18 },
  lg: { height: 54, labelHeight: 64, font: 17, small: 13, px: 14, icon: 20 },
};

const BORDER = 1.5;

/** Keyboard / autofill settings per type. */
const TYPE_PROPS: Record<InputType, Partial<TextInputProps>> = {
  text: {},
  password: { autoCapitalize: 'none', autoCorrect: false, autoComplete: 'current-password', textContentType: 'password' },
  email: { keyboardType: 'email-address', inputMode: 'email', autoCapitalize: 'none', autoCorrect: false, autoComplete: 'email', textContentType: 'emailAddress' },
  number: { keyboardType: 'decimal-pad', inputMode: 'decimal' },
  phone: { keyboardType: 'phone-pad', inputMode: 'tel', autoComplete: 'tel', textContentType: 'telephoneNumber' },
  url: { keyboardType: 'url', inputMode: 'url', autoCapitalize: 'none', autoCorrect: false, textContentType: 'URL' },
  search: { inputMode: 'search', returnKeyType: 'search', autoCorrect: false },
  textarea: { textAlignVertical: 'top' },
  message: { returnKeyType: 'send' },
};

const renderIcon = (icon: ButtonIcon | undefined, props: ButtonIconRenderProps): ReactNode => {
  if (icon == null || icon === false) return null;
  if (typeof icon === 'function') return icon(props);
  return isValidElement(icon) ? icon : null;
};

/** Raised key look: gradient and inset shadow on the web, a flat tinted cap on native. */
const keycapStyle = (dark: boolean): ViewStyle =>
  Platform.OS === 'web'
    ? webOnly({
        backgroundImage: dark ? 'linear-gradient(-225deg, #343434, #5a5a5a)' : 'linear-gradient(-225deg, #f3f4f6, #ffffff)',
        boxShadow: dark
          ? 'inset 0 -2px 0 0 #3f3f3f, inset 0 0 1px 1px #5e5d5d, 0 1px 2px 1px rgba(28, 28, 29, 0.4)'
          : 'inset 0 -2px 0 0 #d1d5db, inset 0 0 1px 1px #ffffff, 0 1px 2px 0 rgba(0, 0, 0, 0.12)',
      })
    : { backgroundColor: dark ? '#3a3a3a' : '#f3f4f6' };

/** Soft variant: a diffuse shadow that eases in on hover / focus (web), a light lift on native. */
const softShadow = (active: boolean, dark: boolean): ViewStyle =>
  Platform.OS === 'web'
    ? webOnly({
        boxShadow: active ? (dark ? '0 0 16px rgba(0, 0, 0, 0.5)' : '0 0 16px rgba(0, 0, 0, 0.075)') : '0 0 0 rgba(0, 0, 0, 0)',
        transitionProperty: 'box-shadow, background-color',
        transitionDuration: '500ms',
        transitionTimingFunction: 'ease-in-out',
      })
    : active
      ? { shadowColor: '#000', shadowOffset: { width: 0, height: 0 }, shadowOpacity: dark ? 0.5 : 0.08, shadowRadius: 12, elevation: 3 }
      : {};

/** Solid variant: a small constant shadow; the background fades as it clears on focus (web). */
const solidShadow = (dark: boolean): ViewStyle =>
  Platform.OS === 'web'
    ? webOnly({
        boxShadow: dark ? '0 1px 4px rgba(0, 0, 0, 0.5)' : '0 1px 4px rgba(0, 0, 0, 0.16)',
        transitionProperty: 'background-color',
        transitionDuration: '250ms',
      })
    : { shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: dark ? 0.5 : 0.16, shadowRadius: 4, elevation: 2 };

/** Card variant: a large shadow that grows on hover, after a short delay (web). */
const cardShadow = (hovered: boolean, dark: boolean): ViewStyle =>
  Platform.OS === 'web'
    ? webOnly({
        boxShadow: hovered
          ? dark
            ? '0 20px 25px -5px rgba(0, 0, 0, 0.6), 0 8px 10px -6px rgba(0, 0, 0, 0.6)'
            : '0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 8px 10px -6px rgba(0, 0, 0, 0.1)'
          : dark
            ? '0 10px 15px -3px rgba(0, 0, 0, 0.5), 0 4px 6px -4px rgba(0, 0, 0, 0.5)'
            : '0 10px 15px -3px rgba(0, 0, 0, 0.1), 0 4px 6px -4px rgba(0, 0, 0, 0.1)',
        transitionProperty: 'box-shadow',
        transitionDuration: '300ms',
        transitionDelay: '200ms',
      })
    : { shadowColor: '#000', shadowOffset: { width: 0, height: hovered ? 10 : 6 }, shadowOpacity: dark ? 0.5 : 0.12, shadowRadius: hovered ? 18 : 12, elevation: hovered ? 8 : 5 };

/** Pill variant: a Google-style lift on hover / focus. */
const pillShadow = (active: boolean, dark: boolean): ViewStyle =>
  Platform.OS === 'web'
    ? webOnly({
        boxShadow: active ? (dark ? '0 1px 6px rgba(0, 0, 0, 0.6)' : '0 1px 6px rgba(32, 33, 36, 0.28)') : '0 0 0 rgba(0, 0, 0, 0)',
        transitionProperty: 'box-shadow',
        transitionDuration: '150ms',
      })
    : active
      ? { shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: dark ? 0.6 : 0.28, shadowRadius: 6, elevation: 4 }
      : {};

/** Extra icon button on the right (`actions` prop); muted until hovered, nudges down when pressed. */
const IconActionButton = ({ action, size, hoverColor, disabled }: { action: AttachAction; size: number; hoverColor: string; disabled: boolean }) => {
  const theme = useTheme();
  const interaction = useInteraction({});
  const lit = !disabled && (interaction.hovered || interaction.focusVisible);
  return (
    <Pressable
      {...interaction.handlers}
      onPress={action.onPress}
      disabled={disabled}
      role="button"
      aria-label={action.label}
      hitSlop={6}
      style={[
        styles.icon,
        styles.iconRight,
        interactiveStyles.base,
        interaction.pressed && styles.pressedDown,
        interaction.focusVisible && focusRingStyle(theme.colors.focusRing),
      ]}
    >
      {renderIcon(action.icon, { color: lit ? hoverColor : theme.colors.textMuted, size })}
    </Pressable>
  );
};

/** Gradient variant: the coloured frame (the field sits inside it) plus a deep shadow. */
const gradientFrame = (colors: readonly [string, string], radius: number, dark: boolean): ViewStyle => {
  const gradient = `linear-gradient(120deg, ${colors[0]}, ${colors[1]})`;
  return {
    padding: 4,
    borderRadius: radius,
    backgroundColor: colors[0],
    ...(Platform.OS === 'web'
      ? webOnly({
          backgroundImage: gradient,
          boxShadow: dark
            ? '0 20px 25px -5px rgba(0, 0, 0, 0.5), 0 8px 10px -6px rgba(0, 0, 0, 0.6)'
            : '0 20px 25px -5px rgba(0, 0, 0, 0.15), 0 8px 10px -6px rgba(0, 0, 0, 0.25)',
        })
      : {
          experimental_backgroundImage: gradient,
          shadowColor: '#000',
          shadowOpacity: dark ? 0.5 : 0.2,
          shadowRadius: 16,
          shadowOffset: { width: 0, height: 12 },
          elevation: 10,
        }),
  };
};

/** Microphone button; turns red and pulses a halo while listening. */
const MicButton = ({
  label,
  listening,
  onPress,
  size,
  disabled,
  hoverColor,
}: {
  label: string;
  listening: boolean;
  onPress: () => void;
  size: number;
  disabled: boolean;
  hoverColor: string;
}) => {
  const theme = useTheme();
  const interaction = useInteraction({});
  const pulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!listening) {
      pulse.setValue(0);
      return undefined;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 700, useNativeDriver: USE_NATIVE_DRIVER }),
        Animated.timing(pulse, { toValue: 0, duration: 700, useNativeDriver: USE_NATIVE_DRIVER }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [listening, pulse]);

  const box = size + 14;
  const color = listening ? theme.palette.danger : interaction.hovered ? hoverColor : theme.colors.textMuted;
  return (
    <Pressable
      {...interaction.handlers}
      onPress={onPress}
      disabled={disabled}
      role="button"
      aria-label={listening ? 'Stop listening' : label}
      aria-pressed={listening}
      hitSlop={6}
      style={[
        styles.sendButton,
        { width: box, height: box, borderRadius: box / 2 },
        interactiveStyles.base,
        interaction.focusVisible && focusRingStyle(theme.colors.focusRing),
      ]}
    >
      {listening && (
        <Animated.View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            {
              borderRadius: box / 2,
              backgroundColor: withAlpha(theme.palette.danger, 0.15),
              opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1] }),
              transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1.1] }) }],
            },
          ]}
        />
      )}
      <MicIcon color={color} size={size} />
    </Pressable>
  );
};

/** Magnifier button on the right of a soft search field. */
const SearchSubmitButton = ({ size, onPress, disabled, left = false }: { size: number; onPress: () => void; disabled: boolean; left?: boolean }) => {
  const theme = useTheme();
  const interaction = useInteraction({});
  const lit = !disabled && (interaction.hovered || interaction.pressed || interaction.focusVisible);
  return (
    <Pressable
      {...interaction.handlers}
      onPress={onPress}
      disabled={disabled}
      role="button"
      aria-label="Search"
      hitSlop={6}
      style={[
        styles.icon,
        left ? styles.iconLeft : styles.iconRight,
        interactiveStyles.base,
        interaction.pressed && styles.pressedDown,
        interaction.focusVisible && focusRingStyle(theme.colors.focusRing),
      ]}
    >
      <SearchIcon color={lit ? theme.colors.textMuted : withAlpha(theme.colors.textMuted, 0.6)} size={size * 1.05} />
    </Pressable>
  );
};

/** Circle-plus button with an "Add an image" style tooltip on hover / keyboard focus. */
const AttachButton = ({
  label,
  accept,
  onAttach,
  size,
  disabled,
}: {
  label: string;
  accept: string;
  onAttach: (files?: readonly WebFile[]) => void;
  size: number;
  disabled: boolean;
}) => {
  const theme = useTheme();
  const interaction = useInteraction({});
  const active = !disabled && (interaction.hovered || interaction.focusVisible);

  const pick = () => pickFiles(accept, onAttach);

  return (
    <Pressable
      {...interaction.handlers}
      onPress={pick}
      disabled={disabled}
      role="button"
      aria-label={label}
      hitSlop={6}
      style={[styles.icon, styles.iconLeft, interactiveStyles.base, interaction.focusVisible && focusRingStyle(theme.colors.focusRing)]}
    >
      <AttachIcon
        color={active ? theme.colors.text : theme.colors.textMuted}
        fill={active ? withAlpha(theme.colors.text, 0.12) : 'transparent'}
        size={size}
      />
      {active && (
        <View pointerEvents="none" style={[styles.tooltipLane, { bottom: size + 12 }]}>
          <View style={[styles.tooltip, webOnly({ boxShadow: '0 5px 10px rgba(0, 0, 0, 0.6)' })]}>
            <Text numberOfLines={1} style={styles.tooltipText}>
              {label}
            </Text>
          </View>
        </View>
      )}
    </Pressable>
  );
};

/** Paper-plane send button: dim and disabled while the box is empty, lit once there is text. */
const SendIconButton = ({ label, active, onPress, size }: { label: string; active: boolean; onPress: () => void; size: number }) => {
  const theme = useTheme();
  const interaction = useInteraction({});
  const lit = active && (interaction.hovered || interaction.pressed || interaction.focusVisible);
  return (
    <Pressable
      {...interaction.handlers}
      onPress={onPress}
      disabled={!active}
      role="button"
      aria-label={label}
      aria-disabled={!active}
      hitSlop={6}
      style={[
        styles.sendButton,
        { width: size + 14, height: size + 14, borderRadius: (size + 14) / 2 },
        interactiveStyles.base,
        !active && interactiveStyles.inactive,
        lit && { backgroundColor: withAlpha(theme.colors.text, 0.12) },
        interaction.focusVisible && focusRingStyle(theme.colors.focusRing),
      ]}
    >
      <PaperPlane color={active ? theme.colors.text : withAlpha(theme.colors.textMuted, 0.7)} size={size * 0.9} />
    </Pressable>
  );
};

interface WaveLabelProps {
  text: string;
  required: boolean;
  floated: boolean;
  restingTop: number;
  floatedTop: number;
  restingSize: number;
  floatedSize: number;
  idleColor: string;
  activeColor: string;
  requiredColor: string;
  reducedMotion: boolean;
  duration?: number;
  easing?: (value: number) => number;
}

/** Label split into letters that rise one after another (50 ms apart), like a wave. */
const WaveLabel = ({
  text,
  required,
  floated,
  restingTop,
  floatedTop,
  restingSize,
  floatedSize,
  idleColor,
  activeColor,
  requiredColor,
  reducedMotion,
  duration = 200,
  easing = EASE_OUT,
}: WaveLabelProps) => {
  const chars = useMemo(() => [...Array.from(text), ...(required ? [' ', '*'] : [])], [text, required]);
  // One value per letter; created once per label so running animations are not reset on re-render.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const values = useMemo(() => chars.map(() => new Animated.Value(floated ? 1 : 0)), [chars]);

  useEffect(() => {
    Animated.stagger(
      reducedMotion ? 0 : 50,
      values.map((v) =>
        Animated.timing(v, {
          toValue: floated ? 1 : 0,
          duration: reducedMotion ? 0 : duration,
          easing,
          useNativeDriver: false,
        }),
      ),
    ).start();
  }, [floated, values, reducedMotion, duration, easing]);

  return (
    // Hidden from screen readers: the input itself carries the label (read once, not letter by letter).
    <View pointerEvents="none" aria-hidden style={styles.waveLabel}>
      {chars.map((char, i) => (
        <Animated.Text
          key={i}
          style={{
            transform: [{ translateY: values[i].interpolate({ inputRange: [0, 1], outputRange: [restingTop, floatedTop] }) }],
            fontSize: values[i].interpolate({ inputRange: [0, 1], outputRange: [restingSize, floatedSize] }),
            color: char === '*' && i === chars.length - 1 && required
              ? requiredColor
              : values[i].interpolate({ inputRange: [0, 1], outputRange: [idleColor, activeColor], extrapolate: 'clamp' }),
          }}
        >
          {char === ' ' ? '\u00A0' : char}
        </Animated.Text>
      ))}
    </View>
  );
};

/** Text field with a floating label, helper / error text and type-specific extras. */
export const Input: ForwardRefExoticComponent<InputProps & RefAttributes<InputRef>> = forwardRef<InputRef, InputProps>(
  (
    {
      type = 'text',
      label,
      variant: variantProp,
      size = 'md',
      rounded,
      color: colorProp,
      helperText,
      error,
      required = false,
      disabled = false,
      readOnly = false,
      clearable,
      showCount = false,
      rows = 4,
      renderLeftIcon,
      renderRightIcon,
      fullWidth = true,
      expandOnFocus = false,
      collapsedWidth = 160,
      expandedWidth = 300,
      style,
      inputStyle,
      value,
      defaultValue,
      onChangeText,
      onFocus,
      onBlur,
      placeholder,
      maxLength,
      shortcut,
      onKeyPress,
      onSend,
      onSearch,
      onAttach,
      attachAccept = 'image/*',
      attachLabel = 'Add an image',
      sendLabel = 'Send',
      onSubmitEditing,
      labelBackground,
      voice = false,
      voiceLang,
      onVoicePress,
      voiceLabel = 'Search by voice',
      attachActions = NO_ACTIONS,
      onVoiceChange,
      suggestions,
      onSuggestionPress,
      actions = NO_ACTIONS,
      searchPosition = 'right',
      gradientColors = DEFAULT_GRADIENT,
      placeholders,
      glowColors = DEFAULT_GLOW_COLORS,
      loading = false,
      submitLabel = 'Ask AI',
      ...rest
    },
    ref,
  ) => {
    const theme = useTheme();
    const reducedMotion = useReducedMotion();
    const inputRef = useRef<InputRef>(null);
    useImperativeHandle(ref, () => inputRef.current as InputRef);

    const [internal, setInternal] = useState(defaultValue ?? '');
    const text = value ?? internal;
    const [focused, setFocused] = useState(false);
    const [revealed, setRevealed] = useState(false);
    const hover = useInteraction({});

    const dims = SIZES[size];
    const isMessage = type === 'message';
    // A message box looks like a chat composer unless a variant is chosen.
    const variant = variantProp ?? (isMessage ? 'command' : 'outlined');
    const isTextarea = type === 'textarea';
    const hasLabel = !!label;
    const hasError = !!error;
    const floated = focused || text.length > 0;
    const color = colorProp ?? 'primary';
    const accent = hasError
      ? theme.palette.danger
      : variant === 'cyber' && !colorProp
        ? CYBER_PRIMARY
        : theme.palette[color];
    const editable = !disabled && !readOnly;
    const showClear = (clearable ?? type === 'search') && text.length > 0 && editable;
    const message = typeof error === 'string' ? error : helperText;
    const isLine = variant === 'underline' || variant === 'wave' || variant === 'bounce';
    const isWave = variant === 'wave';
    const isBounce = variant === 'bounce';
    const isCommand = variant === 'command';
    const isSoft = variant === 'soft';
    const isNotched = variant === 'notched';
    const isPill = variant === 'pill';
    const isSolid = variant === 'solid';
    const isCard = variant === 'card';
    const isCyber = variant === 'cyber';
    const isAi = variant === 'ai';
    const isGradient = variant === 'gradient';
    const isGlow = variant === 'glow';
    const searchLeft = isSoft && type === 'search' && searchPosition === 'left';

    // Suggestions dropdown: opens on focus; closing waits a moment so a tap on an item still lands.
    const [panelOpen, setPanelOpen] = useState(false);
    const panelHover = useRef(false);
    const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    useEffect(() => () => {
      if (closeTimer.current) clearTimeout(closeTimer.current);
    }, []);
    const radius = theme.borderRadius[rounded ?? (isCommand ? 'lg' : isSoft || isPill || isSolid || isAi || isGlow ? 'full' : isNotched ? 'xl' : isGradient ? 'lg' : isCyber ? 'none' : 'md')];

    // Width animation for expandOnFocus.
    const filled = text.length > 0;
    const grow = useRef(new Animated.Value(focused || filled ? 1 : 0)).current;
    useEffect(() => {
      if (!expandOnFocus) return;
      Animated.timing(grow, {
        toValue: focused || filled ? 1 : 0,
        duration: reducedMotion ? 0 : 250,
        easing: EASE_OUT,
        useNativeDriver: false,
      }).start();
    }, [expandOnFocus, focused, filled, grow, reducedMotion]);

    // Card variant: the left icon turns a full circle on hover.
    const spin = useRef(new Animated.Value(0)).current;
    useEffect(() => {
      if (!isCard) return;
      Animated.timing(spin, {
        toValue: hover.hovered ? 1 : 0,
        duration: reducedMotion ? 0 : 300,
        easing: EASE_OUT,
        useNativeDriver: USE_NATIVE_DRIVER,
      }).start();
    }, [isCard, hover.hovered, spin, reducedMotion]);

    // Voice input. Support is checked after mount so server and client render the same markup.
    const [speechSupported, setSpeechSupported] = useState(false);
    const [listening, setListening] = useState(false);
    const recognition = useRef<SpeechRecognitionLike | null>(null);
    useEffect(() => {
      if (voice) setSpeechSupported(getSpeechRecognition() != null);
      return () => recognition.current?.abort();
    }, [voice]);
    const showMic = voice && !isTextarea && !isAi && (speechSupported || onVoicePress != null);

    // AI composer: voice "conversation". On the web it also listens and sends what was said.
    const [conversing, setConversing] = useState(false);
    const conversation = useRef<SpeechRecognitionLike | null>(null);
    useEffect(() => () => conversation.current?.abort(), []);
    const hasText = text.length > 0;
    // Rotating hints show in the empty field, once any label has moved out of their way.
    const showRotating = placeholders != null && placeholders.length > 0 && !hasText && (!hasLabel || floated);
    const neutralBorder = withAlpha(theme.colors.text, 0.35);

    const float = useRef(new Animated.Value(floated ? 1 : 0)).current;
    const focus = useRef(new Animated.Value(0)).current;
    const typed = useRef(new Animated.Value(hasText ? 1 : 0)).current;

    useEffect(() => {
      Animated.timing(typed, { toValue: hasText ? 1 : 0, duration: reducedMotion ? 0 : 200, easing: EASE_OUT, useNativeDriver: false }).start();
    }, [hasText, typed, reducedMotion]);

    useEffect(() => {
      if (!shortcut || disabled) return undefined;
      return listenForShortcut(shortcut, () => inputRef.current?.focus());
    }, [shortcut, disabled]);

    useEffect(() => {
      Animated.timing(float, {
        toValue: floated ? 1 : 0,
        duration: reducedMotion ? 0 : isNotched ? 150 : 180,
        easing: isNotched ? MATERIAL_EASE : EASE_OUT,
        // Animates `top` and `fontSize`, which need the JS driver.
        useNativeDriver: false,
      }).start();
    }, [floated, float, reducedMotion]);

    useEffect(() => {
      Animated.timing(focus, { toValue: focused ? 1 : 0, duration: reducedMotion ? 0 : 180, useNativeDriver: false }).start();
    }, [focused, focus, reducedMotion]);

    const setText = (next: string) => {
      if (value === undefined) setInternal(next);
      onChangeText?.(next);
    };

    const toggleVoice = () => {
      if (listening) {
        recognition.current?.stop();
        return;
      }
      const Speech = getSpeechRecognition();
      if (!Speech) {
        onVoicePress?.();
        return;
      }
      const rec = new Speech();
      rec.lang = voiceLang ?? (typeof navigator !== 'undefined' ? navigator.language : 'en-US');
      rec.interimResults = true;
      rec.continuous = false;
      let heard = '';
      rec.onresult = (event) => {
        heard = Array.from(event.results)
          .map((result) => result[0].transcript)
          .join('');
        // Words appear as they are recognised.
        setText(heard);
      };
      rec.onend = () => {
        setListening(false);
        recognition.current = null;
        if (heard && type === 'search') onSearch?.(heard);
      };
      rec.onerror = () => setListening(false);
      recognition.current = rec;
      setListening(true);
      rec.start();
    };

    const endConversation = () => {
      conversation.current?.abort();
      conversation.current = null;
      setConversing(false);
      onVoiceChange?.(false);
    };

    const startConversation = () => {
      setConversing(true);
      onVoiceChange?.(true);
      const Speech = getSpeechRecognition();
      if (!Speech) return;
      const rec = new Speech();
      rec.lang = voiceLang ?? (typeof navigator !== 'undefined' ? navigator.language : 'en-US');
      rec.interimResults = false;
      rec.continuous = false;
      let heard = '';
      rec.onresult = (event) => {
        heard = Array.from(event.results)
          .map((result) => result[0].transcript)
          .join('')
          .trim();
      };
      rec.onend = () => {
        if (conversation.current !== rec) return;
        if (heard) onSend?.(heard);
        endConversation();
      };
      rec.onerror = () => {
        if (conversation.current === rec) endConversation();
      };
      conversation.current = rec;
      rec.start();
    };

    const chooseSuggestion = (item: InputSuggestion) => {
      const chosen = item.value ?? item.label;
      setText(chosen);
      item.onPress?.();
      onSuggestionPress?.(item);
      if (type === 'search') onSearch?.(chosen);
      panelHover.current = false;
      setPanelOpen(false);
      inputRef.current?.blur();
    };

    const send = () => {
      const outgoing = text.trim();
      if (!outgoing || !editable) return;
      onSend?.(outgoing);
      setText('');
      // Stay in the box, ready for the next message.
      inputRef.current?.focus();
    };

    // Label geometry: resting (inside the field) and floated (small, at the top).
    // The notched variant floats the label onto the top border instead of inside the field.
    const notchedSmall = Math.round(dims.font * 0.8);
    // Bounce keeps its letters full size when floated, so the text needs more room underneath.
    const bounceTextTop = (size === 'sm' ? 5 : 7) + Math.round(dims.font * 1.3);
    const fieldHeight = isNotched
      ? dims.height + 6
      : isCyber
        ? dims.height + 10
      : isBounce && hasLabel
        ? bounceTextTop + Math.round(dims.font * 1.3) + 10
        : hasLabel
          ? dims.labelHeight
          : dims.height;
    const floatedTop = isNotched ? -BORDER - (notchedSmall * 1.25) / 2 : isCyber ? -24 : size === 'sm' ? 5 : 7;
    const textTop = !hasLabel || isNotched || isCyber ? 0 : isBounce ? bounceTextTop : floatedTop + dims.small + 4;
    const restingTop = isTextarea
      ? textTop || 10
      : isBounce && hasLabel
        ? // Sits exactly on the text line below, where the letters spring up from.
          textTop + (fieldHeight - BORDER * 2 - textTop - 4 - dims.font * 1.3) / 2
        : (fieldHeight - BORDER * 2 - dims.font * 1.3) / 2;
    const lineHeight = Math.round(dims.font * 1.4);
    const fieldPadding = isLine ? 2 : isCyber ? 16 : dims.px;

    const idleBorder =
      isGradient || isGlow
        ? 'transparent'
        : isAi
        ? hasError
          ? theme.palette.danger
          : 'transparent'
        : isSolid
        ? hasError
          ? theme.palette.danger
          : 'transparent'
        : isCard
        ? hasError
          ? theme.palette.danger
          : hover.hovered && editable
            ? neutralBorder
            : 'transparent'
        : isPill
        ? hasError
          ? theme.palette.danger
          : (hover.hovered && editable) || focused
            ? 'transparent'
            : theme.colors.border
        : isNotched || isBounce
        ? hasError
          ? theme.palette.danger
          : hasText
            ? accent
            : hover.hovered && editable
              ? withAlpha(theme.colors.text, 0.6)
              : withAlpha(theme.colors.text, 0.38)
        : isSoft
        ? hasError
          ? theme.palette.danger
          : 'transparent'
        : isCommand
        ? hasError
          ? theme.palette.danger
          : hover.hovered && editable
            ? neutralBorder
            : isMessage
              ? theme.colors.border
              : 'transparent'
        : variant === 'filled'
        ? 'transparent'
        : hasError
          ? theme.palette.danger
          : hover.hovered && editable
            ? withAlpha(theme.colors.text, 0.35)
            : theme.colors.border;

    const iconColor = hasError ? theme.palette.danger : focused ? accent : theme.colors.textMuted;
    const iconProps = { color: iconColor, size: dims.icon };
    const leftIcon =
      renderLeftIcon ?? (type === 'search' && !isSoft && !isGradient && !isGlow ? SearchIcon : isCard && type === 'email' ? MailIcon : undefined);

    const glow = webOnly(
      Object.assign(
        {
          transitionProperty: 'box-shadow, background-color',
          transitionDuration: '200ms',
        },
        !isLine && !isCommand && !isSoft && !isNotched && !isPill && !isSolid && !isCard && !isCyber && !isAi && !isGradient && !isGlow && focused ? { boxShadow: `0 0 0 3px ${withAlpha(accent, 0.18)}` } : {},
      ) as Record<string, string>,
    );

    return (
      <Animated.View
        style={[
          fullWidth && !expandOnFocus ? styles.stretch : styles.start,
          // Keep the open conversation card above what follows.
          ((isAi && conversing) || (suggestions && panelOpen)) && styles.raised,
          // Room above the field for the cyber label once it jumps up.
          isCyber && hasLabel && { marginTop: 26 },
          expandOnFocus && {
            minWidth: 0,
            width: grow.interpolate({ inputRange: [0, 1], outputRange: [collapsedWidth, expandedWidth] }),
          },
        ]}
      >
        <View
          style={
            isAi
              ? styles.aiRow
              : isGradient
                ? gradientFrame(gradientColors, radius, theme.mode === 'dark')
                : isGlow
                  ? { padding: GLOW_BORDER, borderRadius: radius }
                  : undefined
          }
        >
        {isGlow && (
          <GlowLayers
            colors={glowColors}
            radius={radius}
            active={focused || (hover.hovered && editable)}
            loading={loading}
            reducedMotion={reducedMotion}
          />
        )}
        {isAi && (
          <AiAttachArea
            expanded={focused || hasText}
            hidden={conversing}
            actions={attachActions}
            onPlus={onAttach ? () => pickFiles(attachAccept, onAttach) : undefined}
            plusLabel={attachLabel}
            background={aiPillBackground(theme.mode === 'dark')}
          />
        )}
        <Pressable
          {...hover.handlers}
          onPress={() => inputRef.current?.focus()}
          disabled={disabled}
          // The wrapper only forwards taps to the input; the TextInput itself is the accessible element.
          accessible={false}
          focusable={false}
          style={[
            styles.field,
            { paddingHorizontal: fieldPadding },
            isTextarea
              ? { minHeight: (textTop || 10) + rows * lineHeight + 12, alignItems: 'flex-start' }
              : { height: fieldHeight },
            isLine ? { borderBottomWidth: BORDER } : { borderWidth: BORDER, borderRadius: radius },
            variant === 'filled' && {
              backgroundColor: withAlpha(theme.colors.text, hover.hovered && editable && !focused ? 0.08 : 0.05),
            },
            isPill && { backgroundColor: theme.colors.surface },
            isSolid && { backgroundColor: focused ? 'transparent' : withAlpha(accent, theme.mode === 'dark' ? 0.16 : 0.08) },
            isCard && { backgroundColor: theme.colors.surface },
            isAi && { flex: 1, backgroundColor: aiPillBackground(theme.mode === 'dark') },
            isGradient && { backgroundColor: theme.colors.surface, borderWidth: 0, borderRadius: Math.max(0, radius - 4) },
            isGlow && { backgroundColor: theme.colors.surface, borderWidth: 0, borderRadius: Math.max(0, radius - GLOW_BORDER) },
            isCyber && {
              backgroundColor: CYBER_BACKGROUND,
              borderWidth: 0,
              borderBottomWidth: 2,
              borderRadius: 0,
              borderColor: focused ? 'transparent' : '#333333',
            },
            isSoft && {
              backgroundColor: withAlpha(theme.colors.text, theme.mode === 'dark' ? (focused ? 0.11 : 0.08) : focused ? 0.06 : 0.045),
            },
            isCommand && {
              backgroundColor: withAlpha(theme.colors.text, theme.mode === 'dark' ? (focused ? 0.16 : 0.12) : focused ? 0.09 : 0.06),
            },
            glow,
            // After `glow` so its slower transition wins.
            isPill && pillShadow((hover.hovered && editable) || focused, theme.mode === 'dark'),
            isSolid && solidShadow(theme.mode === 'dark'),
            isCard && cardShadow(hover.hovered && editable, theme.mode === 'dark'),
            isSoft && softShadow(focused || (hover.hovered && editable), theme.mode === 'dark'),
            disabled && styles.disabled,
            style,
          ]}
        >
          {isCyber && <CyberDecor focused={focused} accent={accent} fieldHeight={fieldHeight} reducedMotion={reducedMotion} />}
          <Animated.View
            pointerEvents="none"
            style={[
              StyleSheet.absoluteFill,
              (isCyber || isGradient || isGlow) && styles.hidden,
              isLine
                ? { top: undefined, height: BORDER, bottom: -BORDER }
                : { borderRadius: radius, margin: -BORDER },
              {
                // The wave variant keeps its line neutral; its coloured bar grows in below instead.
                borderColor: focus.interpolate({ inputRange: [0, 1], outputRange: [idleBorder, isWave || ((isSoft || isPill || isAi) && !hasError) ? idleBorder : isCommand && !hasError ? neutralBorder : accent] }),
              },
              isLine ? { borderBottomWidth: BORDER } : { borderWidth: BORDER },
            ]}
          />
          {isWave && (
            <Animated.View
              pointerEvents="none"
              style={[styles.waveBar, { backgroundColor: accent, transform: [{ scaleX: focus }] }]}
            />
          )}
          {isMessage && onAttach && !isAi && (
            <AttachButton label={attachLabel} accept={attachAccept} onAttach={onAttach} size={dims.icon} disabled={!editable} />
          )}
          {(isGradient || isGlow) && renderLeftIcon == null && (
            <View style={[styles.icon, styles.iconLeft]}>
              <Sparkles color={theme.colors.textMuted} size={Math.round(dims.icon * 1.45)} active={focused || hover.hovered || loading} reducedMotion={reducedMotion} />
            </View>
          )}
          {searchLeft && renderLeftIcon == null && (
            <SearchSubmitButton size={dims.icon} onPress={() => onSearch?.(text)} disabled={disabled} left />
          )}
          {leftIcon != null && isCommand && type === 'search' && renderLeftIcon == null ? (
            // Command search: the icon slides in from the left once something is typed.
            <Animated.View
              style={[
                styles.icon,
                styles.slideIcon,
                {
                  width: typed.interpolate({ inputRange: [0, 1], outputRange: [0, dims.icon * 0.8 + 8] }),
                  opacity: typed,
                  transform: [{ translateX: typed.interpolate({ inputRange: [0, 1], outputRange: [-8, 0] }) }],
                },
              ]}
            >
              {renderIcon(leftIcon, { color: theme.colors.textMuted, size: dims.icon * 0.8 })}
            </Animated.View>
          ) : (
            leftIcon != null && (
              <Animated.View
                style={[
                  styles.icon,
                  styles.iconLeft,
                  isTextarea && { marginTop: textTop || 10 },
                  isCard && { transform: [{ rotate: spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }] },
                ]}
              >
                {renderIcon(leftIcon, iconProps)}
              </Animated.View>
            )
          )}
          <View style={[styles.middle, isTextarea && styles.middleTextarea, conversing && styles.hidden]}>
            {hasLabel && isCyber && (
              <CyberLabel
                floated={floated}
                focused={focused}
                restingTop={restingTop}
                floatedTop={floatedTop}
                floatedLeft={-fieldPadding}
                fontSize={dims.font}
                smallSize={Math.round(dims.font * 0.8)}
                textColor="#e5e5e5"
                accent={accent}
                reducedMotion={reducedMotion}
              >
                {label}
                {required ? ' *' : ''}
              </CyberLabel>
            )}
            {hasLabel && isBounce && (
              <WaveLabel
                text={label}
                required={required}
                floated={floated}
                restingTop={restingTop - 1}
                floatedTop={floatedTop - 1}
                restingSize={dims.font * 1.1}
                floatedSize={dims.font * 1.1}
                idleColor={hasError ? theme.palette.danger : theme.colors.textMuted}
                activeColor={accent}
                requiredColor={theme.palette.danger}
                reducedMotion={reducedMotion}
                duration={300}
                easing={BOUNCE_EASE}
              />
            )}
            {hasLabel && isWave && (
              <WaveLabel
                text={label}
                required={required}
                floated={floated}
                restingTop={restingTop - 1}
                floatedTop={floatedTop - 1}
                restingSize={dims.font * 1.1}
                floatedSize={dims.small + 1}
                idleColor={hasError ? theme.palette.danger : theme.colors.textMuted}
                activeColor={accent}
                requiredColor={theme.palette.danger}
                reducedMotion={reducedMotion}
              />
            )}
            {hasLabel && !isWave && !isBounce && !isCyber && (
              <Animated.Text
                numberOfLines={1}
                aria-hidden
                pointerEvents="none"
                style={[
                  styles.label,
                  {
                    top: float.interpolate({ inputRange: [0, 1], outputRange: [restingTop, floatedTop] }),
                    fontSize: float.interpolate({ inputRange: [0, 1], outputRange: [dims.font, isNotched ? notchedSmall : dims.small] }),
                    color: hasError
                      ? theme.palette.danger
                      : // Notched keeps the accent while the field is filled, like the border.
                        (isNotched ? float : focus).interpolate({ inputRange: [0, 1], outputRange: [theme.colors.textMuted, accent] }),
                  },
                  isNotched && [
                    styles.notchedLabel,
                    { lineHeight: float.interpolate({ inputRange: [0, 1], outputRange: [dims.font * 1.3, notchedSmall * 1.25] }) },
                    floated && { backgroundColor: labelBackground ?? theme.colors.background },
                  ],
                ]}
              >
                {label}
                {required && <Text style={{ color: theme.palette.danger }}> *</Text>}
              </Animated.Text>
            )}
            {showRotating && (
              <RotatingPlaceholder
                items={placeholders}
                color={isSoft ? withAlpha(theme.colors.textMuted, 0.6) : isAi ? '#959595' : theme.colors.textMuted}
                fontSize={isCyber ? Math.round(dims.font * 1.1) : dims.font}
                top={textTop}
                reducedMotion={reducedMotion}
              />
            )}
            <TextInput
              {...TYPE_PROPS[type]}
              {...rest}
              ref={inputRef}
              value={text}
              onChangeText={setText}
              onFocus={(event) => {
                setFocused(true);
                if (closeTimer.current) clearTimeout(closeTimer.current);
                if (suggestions) setPanelOpen(true);
                onFocus?.(event);
              }}
              onBlur={(event) => {
                setFocused(false);
                if (suggestions) {
                  closeTimer.current = setTimeout(() => {
                    if (!panelHover.current) setPanelOpen(false);
                  }, 150);
                }
                onBlur?.(event);
              }}
              onSubmitEditing={(event) => {
                if (isMessage) send();
                if (type === 'search') onSearch?.(text);
                onSubmitEditing?.(event);
              }}
              {...(isMessage ? { blurOnSubmit: false } : null)}
              {...(isCyber ? { selectionColor: accent, cursorColor: accent } : null)}
              onKeyPress={(event) => {
                if (event.nativeEvent.key === 'Escape') {
                  if (panelOpen) setPanelOpen(false);
                  else if (shortcut) inputRef.current?.blur();
                }
                onKeyPress?.(event);
              }}
              editable={editable}
              maxLength={maxLength}
              multiline={isTextarea}
              numberOfLines={isTextarea ? rows : undefined}
              secureTextEntry={type === 'password' && !revealed}
              // With a label, the placeholder only appears once the label has moved out of the way.
              placeholder={showRotating || (hasLabel && !floated) ? undefined : placeholder}
              placeholderTextColor={isSoft ? withAlpha(theme.colors.textMuted, 0.6) : isAi ? '#959595' : theme.colors.textMuted}
              aria-label={label ?? (showRotating ? placeholders[0] : undefined)}
              aria-disabled={disabled}
              aria-invalid={hasError}
              accessibilityHint={message}
              style={[
                styles.input,
                webOnly({ outlineStyle: 'none' }),
                {
                  color: isCyber ? accent : isAi && theme.mode !== 'dark' ? '#4c4c4c' : theme.colors.text,
                  fontSize: isCyber ? Math.round(dims.font * 1.1) : dims.font,
                  fontFamily: isCyber ? CYBER_FONT : undefined,
                  paddingTop: isTextarea ? textTop || 10 : textTop,
                },
                isTextarea && { minHeight: rows * lineHeight, lineHeight, paddingBottom: 10 },
                !isTextarea && hasLabel && { paddingBottom: 4 },
                // Room for the key cap so a long placeholder does not run under it.
                shortcut && !isTextarea && !floated && { paddingRight: 32 },
                inputStyle,
              ]}
            />
          </View>
          {isAi && isMessage && !conversing && (
            <AiSendVoice
              hasText={text.trim().length > 0 && editable}
              showVoice={voice || onVoiceChange != null}
              onSend={send}
              onVoice={startConversation}
              sendLabel={sendLabel}
              voiceLabel={voiceLabel === 'Search by voice' ? 'Start a voice conversation' : voiceLabel}
            />
          )}
          {isMessage && !isAi && !isGlow && <SendIconButton label={sendLabel} active={text.trim().length > 0 && editable} onPress={send} size={dims.icon} />}
          {shortcut && !isTextarea && (
            // Key cap hint; fades out while the field is focused or has text.
            <Animated.View
              pointerEvents="none"
              aria-hidden
              style={[
                styles.keycap,
                keycapStyle(theme.mode === 'dark'),
                {
                  borderColor: theme.colors.border,
                  opacity: float.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
                },
              ]}
            >
              <Text style={[styles.keycapText, { color: theme.colors.textMuted }]}>{formatShortcut(shortcut)}</Text>
            </Animated.View>
          )}
          {showClear && (
            <Pressable
              onPress={() => {
                setText('');
                inputRef.current?.focus();
              }}
              role="button"
              aria-label="Clear"
              hitSlop={8}
              style={[styles.icon, styles.iconRight, webOnly({ cursor: 'pointer' })]}
            >
              <ClearIcon color={isSolid ? accent : withAlpha(theme.colors.textMuted, 0.7)} size={dims.icon * 0.9} />
            </Pressable>
          )}
          {type === 'password' && (
            <Pressable
              onPress={() => setRevealed((r) => !r)}
              disabled={disabled}
              role="button"
              aria-label={revealed ? 'Hide password' : 'Show password'}
              hitSlop={8}
              style={[styles.icon, styles.iconRight, webOnly({ cursor: 'pointer' })]}
            >
              <EyeIcon color={iconColor} size={dims.icon} crossed={revealed} />
            </Pressable>
          )}
          {showMic && (
            <MicButton label={voiceLabel} listening={listening} onPress={toggleVoice} size={dims.icon} disabled={!editable} hoverColor={accent} />
          )}
          {actions.map((action) => (
            <IconActionButton key={action.label} action={action} size={dims.icon} hoverColor={accent} disabled={!editable} />
          ))}
          {isSoft && type === 'search' && !searchLeft && renderRightIcon == null && (
            <SearchSubmitButton size={dims.icon} onPress={() => onSearch?.(text)} disabled={disabled} />
          )}
          {renderRightIcon != null && <View style={[styles.icon, styles.iconRight]}>{renderIcon(renderRightIcon, iconProps)}</View>}
          {isGlow && renderRightIcon == null && (
            <GlowSubmit
              colors={glowColors}
              label={isMessage ? sendLabel : submitLabel}
              active={text.trim().length > 0 && editable}
              loading={loading}
              onPress={isMessage ? send : () => onSearch?.(text.trim())}
              size={dims.icon}
              reducedMotion={reducedMotion}
              focusRing={theme.colors.focusRing}
            />
          )}
        </Pressable>
        </View>
        {suggestions && (
          <SuggestionsPanel
            open={panelOpen}
            top={fieldHeight + (isGradient ? 8 : isGlow ? GLOW_BORDER * 2 : 0) + 8}
            sections={suggestions}
            accent={accent}
            onChoose={chooseSuggestion}
            onHoverChange={(hovered) => {
              panelHover.current = hovered;
            }}
            reducedMotion={reducedMotion}
          />
        )}
        {isAi && (
          <View pointerEvents="box-none" style={[styles.aiCardAnchor, { top: fieldHeight / 2 }]}>
            <AiConversationCard visible={conversing} onCancel={endConversation} />
          </View>
        )}
        {(message || (showCount && maxLength)) && (
          <View style={[styles.below, { paddingHorizontal: isLine ? 2 : dims.px }]}>
            <Text
              style={[styles.message, { color: hasError ? theme.palette.danger : theme.colors.textMuted }]}
              role={hasError ? 'alert' : undefined}
            >
              {message ?? ''}
            </Text>
            {showCount && maxLength != null && (
              <Text style={[styles.message, { color: theme.colors.textMuted }]}>
                {text.length}/{maxLength}
              </Text>
            )}
          </View>
        )}
      </Animated.View>
    );
  },
);

Input.displayName = 'Input';

const styles = StyleSheet.create({
  stretch: {
    alignSelf: 'stretch',
  },
  start: {
    alignSelf: 'flex-start',
    minWidth: 220,
  },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    borderColor: 'transparent',
    ...webOnly({ cursor: 'text' }),
  },
  middle: {
    flex: 1,
    alignSelf: 'stretch',
    justifyContent: 'center',
  },
  middleTextarea: {
    justifyContent: 'flex-start',
  },
  label: {
    position: 'absolute',
    left: 0,
    right: 0,
  },
  // Hugs the text (not full width) with a little padding, so the gap it cuts in the border fits the label.
  notchedLabel: {
    right: undefined,
    marginLeft: -4,
    paddingHorizontal: 4,
  },
  waveLabel: {
    position: 'absolute',
    left: 0,
    top: 0,
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  // Grows from the centre out to both edges (scaleX), covering the neutral bottom line.
  waveBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: -BORDER,
    height: 2,
  },
  input: {
    flex: 1,
    margin: 0,
    paddingHorizontal: 0,
    paddingVertical: 0,
    borderWidth: 0,
    backgroundColor: 'transparent',
  },
  icon: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconLeft: {
    marginRight: 8,
  },
  slideIcon: {
    alignItems: 'flex-start',
    overflow: 'hidden',
  },
  keycap: {
    position: 'absolute',
    right: 8,
    minWidth: 20,
    height: 20,
    paddingHorizontal: 5,
    borderRadius: 4,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendButton: {
    marginLeft: 6,
    marginRight: -4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tooltipLane: {
    position: 'absolute',
    left: -10,
    width: 220,
    alignItems: 'flex-start',
  },
  tooltip: {
    backgroundColor: '#000000',
    borderWidth: 1,
    borderColor: '#3c3c3c',
    borderRadius: 5,
    paddingVertical: 6,
    paddingHorizontal: 10,
  },
  tooltipText: {
    color: '#ffffff',
    fontSize: 11,
  },
  keycapText: {
    fontSize: 12,
    lineHeight: 14,
  },
  iconRight: {
    marginLeft: 8,
  },
  below: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 4,
    gap: 8,
  },
  message: {
    fontSize: 12,
    flexShrink: 1,
  },
  disabled: {
    opacity: 0.5,
  },
  hidden: {
    opacity: 0,
  },
  raised: {
    zIndex: 50,
  },
  pressedDown: {
    transform: [{ translateY: 2 }],
  },
  aiRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  aiCardAnchor: {
    position: 'absolute',
    right: 0,
    width: 0,
    height: 0,
    alignItems: 'flex-end',
  },
});
