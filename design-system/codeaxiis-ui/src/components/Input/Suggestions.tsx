import { isValidElement, useEffect, useRef, type ReactNode } from 'react';
import { Animated, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme, withAlpha } from '../../theme';
import { EASE_OUT, USE_NATIVE_DRIVER } from '../../utils/motion';
import { focusRingStyle, interactiveStyles, useInteraction, webOnly } from '../../utils/useInteraction';
import type { ButtonIcon } from '../BaseButton/BaseButton';

export interface InputSuggestion {
  /** Text shown, and put into the field when chosen (unless `value` is set). */
  label: string;
  /** Put into the field instead of `label`. */
  value?: string;
  /** `cards` layout: picture on the left (any element, e.g. an `<Image>`). */
  image?: ReactNode;
  /** `cards` layout: small details under the title, e.g. a date and a view count. */
  meta?: readonly { icon?: ButtonIcon; text: string }[];
  /** Called when chosen, in addition to `onSuggestionPress`. */
  onPress?: () => void;
}

export interface InputSuggestionSection {
  /** Small heading, e.g. "Last searches". */
  title?: string;
  /** `list` (default): one line per item. `cards`: picture + title + details. */
  layout?: 'list' | 'cards';
  items: readonly InputSuggestion[];
}

const renderGlyph = (icon: ButtonIcon | undefined, color: string, size: number): ReactNode =>
  typeof icon === 'function' ? icon({ color, size }) : isValidElement(icon) ? icon : null;

const ListItem = ({ item, accent, onChoose }: { item: InputSuggestion; accent: string; onChoose: (item: InputSuggestion) => void }) => {
  const theme = useTheme();
  const interaction = useInteraction({});
  return (
    <Pressable
      {...interaction.handlers}
      onPress={() => onChoose(item)}
      role="button"
      style={[
        styles.listItem,
        interactiveStyles.base,
        (interaction.hovered || interaction.pressed) && { backgroundColor: withAlpha(accent, 0.12) },
        interaction.focusVisible && focusRingStyle(theme.colors.focusRing),
      ]}
    >
      <Text numberOfLines={1} style={[styles.listText, { color: theme.colors.text }]}>
        {item.label}
      </Text>
    </Pressable>
  );
};

const CardItem = ({ item, accent, onChoose }: { item: InputSuggestion; accent: string; onChoose: (item: InputSuggestion) => void }) => {
  const theme = useTheme();
  const interaction = useInteraction({});
  const lit = interaction.hovered || interaction.focusVisible;
  return (
    <Pressable
      {...interaction.handlers}
      onPress={() => onChoose(item)}
      role="button"
      style={[
        styles.card,
        { borderColor: theme.colors.border },
        interactiveStyles.base,
        interaction.focusVisible && focusRingStyle(theme.colors.focusRing),
      ]}
    >
      <View style={[styles.cardImage, { backgroundColor: withAlpha(accent, 0.08) }]}>{item.image}</View>
      <View style={styles.cardBody}>
        <Text
          numberOfLines={2}
          style={[styles.cardTitle, { color: lit ? accent : theme.colors.text }, webOnly({ transitionProperty: 'color', transitionDuration: '200ms' })]}
        >
          {item.label}
        </Text>
        {item.meta && item.meta.length > 0 && (
          <View style={styles.metaRow}>
            {item.meta.map((m, i) => (
              <View key={i} style={styles.meta}>
                {renderGlyph(m.icon, theme.colors.textMuted, 14)}
                <Text style={[styles.metaText, { color: theme.colors.textMuted }]}>{m.text}</Text>
              </View>
            ))}
          </View>
        )}
      </View>
    </Pressable>
  );
};

/** Dropdown panel under the field: headed sections of suggestions, fading and sliding in while open. */
export const SuggestionsPanel = ({
  open,
  top,
  sections,
  accent,
  onChoose,
  onHoverChange,
  reducedMotion,
}: {
  open: boolean;
  top: number;
  sections: readonly InputSuggestionSection[];
  accent: string;
  onChoose: (item: InputSuggestion) => void;
  onHoverChange: (hovered: boolean) => void;
  reducedMotion: boolean;
}) => {
  const theme = useTheme();
  const shown = useRef(new Animated.Value(open ? 1 : 0)).current;

  useEffect(() => {
    Animated.timing(shown, { toValue: open ? 1 : 0, duration: reducedMotion ? 0 : 200, easing: EASE_OUT, useNativeDriver: USE_NATIVE_DRIVER }).start();
  }, [open, shown, reducedMotion]);

  const visible = sections.some((section) => section.items.length > 0);
  if (!visible) return null;

  return (
    <Animated.View
      pointerEvents={open ? 'auto' : 'none'}
      aria-hidden={!open}
      onPointerEnter={() => onHoverChange(true)}
      onPointerLeave={() => onHoverChange(false)}
      style={[
        styles.panel,
        { top, backgroundColor: theme.colors.surface, borderColor: theme.colors.border },
        Platform.OS === 'web'
          ? webOnly({ boxShadow: theme.mode === 'dark' ? '0 10px 25px rgba(0, 0, 0, 0.6)' : '0 10px 15px -3px rgba(0, 0, 0, 0.1), 0 4px 6px -4px rgba(0, 0, 0, 0.1)' })
          : { shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 14, shadowOffset: { width: 0, height: 8 }, elevation: 10 },
        {
          opacity: shown,
          transform: [{ translateY: shown.interpolate({ inputRange: [0, 1], outputRange: [-8, 0] }) }],
        },
      ]}
    >
      {sections.map((section, s) =>
        section.items.length === 0 ? null : (
          <View key={s} style={s > 0 && styles.section}>
            {section.title && <Text style={[styles.title, { color: theme.colors.textMuted }]}>{section.title}</Text>}
            <View style={section.layout === 'cards' ? styles.cards : styles.list}>
              {section.items.map((item, i) =>
                section.layout === 'cards' ? (
                  <CardItem key={i} item={item} accent={accent} onChoose={onChoose} />
                ) : (
                  <ListItem key={i} item={item} accent={accent} onChoose={onChoose} />
                ),
              )}
            </View>
          </View>
        ),
      )}
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  panel: {
    position: 'absolute',
    left: 0,
    right: 0,
    zIndex: 500,
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
  },
  section: {
    marginTop: 16,
  },
  title: {
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  list: {
    marginTop: 8,
    gap: 4,
  },
  listItem: {
    paddingHorizontal: 8,
    paddingVertical: 8,
    borderRadius: 8,
  },
  listText: {
    fontSize: 14,
  },
  cards: {
    marginTop: 12,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  card: {
    flexDirection: 'row',
    flexGrow: 1,
    flexBasis: 260,
    minHeight: 96,
    borderWidth: 1,
    borderRadius: 12,
    overflow: 'hidden',
  },
  cardImage: {
    width: '30%',
    overflow: 'hidden',
  },
  cardBody: {
    flex: 1,
    padding: 12,
    justifyContent: 'space-between',
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '500',
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 16,
    gap: 8,
  },
  meta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  metaText: {
    fontSize: 13,
  },
});
