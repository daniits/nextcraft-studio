import { isValidElement, useState, type ReactNode } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type LayoutChangeEvent,
} from 'react-native';
import { useTheme, withAlpha } from '../../theme';
import { focusRingStyle, interactiveStyles, useInteraction } from '../../utils/useInteraction';
import type { ButtonIcon } from '../BaseButton/BaseButton';

export interface MenuItem {
  label: string;
  onPress: () => void;
  icon?: ButtonIcon;
  /** Red text, for actions like "Delete". */
  destructive?: boolean;
  disabled?: boolean;
  key?: string;
}

/** Window-relative rectangle of the element the menu opens from (from `measureInWindow`). */
export interface MenuAnchor {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface MenuProps {
  visible: boolean;
  anchor: MenuAnchor | null;
  items: MenuItem[];
  onClose: () => void;
  /** Line the menu up with the anchor's left (`start`) or right (`end`) edge. */
  align?: 'start' | 'end';
  /** Defaults to the anchor's width. */
  minWidth?: number;
}

const GAP = 4;
const EDGE = 8;

const MenuRow = ({ item, onSelect }: { item: MenuItem; onSelect: (item: MenuItem) => void }) => {
  const theme = useTheme();
  const interaction = useInteraction({});
  const color = item.destructive ? theme.palette.danger : theme.colors.text;
  const icon =
    typeof item.icon === 'function' ? item.icon({ color, size: 18 }) : isValidElement(item.icon) ? item.icon : null;

  return (
    <Pressable
      {...interaction.handlers}
      role="menuitem"
      aria-disabled={item.disabled}
      disabled={item.disabled}
      onPress={() => onSelect(item)}
      style={[
        styles.item,
        interactiveStyles.base,
        item.disabled && [styles.disabled, interactiveStyles.inactive],
        (interaction.hovered || interaction.pressed) && { backgroundColor: withAlpha(theme.palette.primary, 0.1) },
        interaction.focusVisible && focusRingStyle(theme.colors.focusRing),
      ]}
    >
      {icon != null && <View style={styles.itemIcon}>{icon as ReactNode}</View>}
      <Text style={[styles.itemText, { color }]} numberOfLines={1}>
        {item.label}
      </Text>
    </Pressable>
  );
};

/** Pop-up list of actions anchored to a button. Closes on selection, backdrop press, Esc or Android back. */
export const Menu = ({ visible, anchor, items, onClose, align = 'start', minWidth }: MenuProps) => {
  const theme = useTheme();
  const window = useWindowDimensions();
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);

  const onLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    if (width !== size?.width || height !== size?.height) setSize({ width, height });
  };

  const select = (item: MenuItem) => {
    onClose();
    item.onPress();
  };

  let position = { top: 0, left: 0 };
  if (anchor && size) {
    const below = anchor.y + anchor.height + GAP;
    // Flip above the anchor when there is no room below.
    const top = below + size.height > window.height - EDGE ? Math.max(EDGE, anchor.y - GAP - size.height) : below;
    const left = align === 'end' ? anchor.x + anchor.width - size.width : anchor.x;
    position = { top, left: Math.min(Math.max(EDGE, left), window.width - size.width - EDGE) };
  }

  return (
    <Modal
      transparent
      visible={visible}
      animationType="fade"
      onRequestClose={onClose}
      statusBarTranslucent
      onDismiss={() => setSize(null)}
    >
      <Pressable style={[StyleSheet.absoluteFill, styles.backdrop]} onPress={onClose} aria-label="Close menu" />
      <View
        role="menu"
        onLayout={onLayout}
        style={[
          styles.menu,
          theme.mode === 'dark' ? styles.shadowDark : styles.shadow,
          {
            backgroundColor: theme.colors.surface,
            borderColor: theme.colors.border,
            minWidth: minWidth ?? anchor?.width ?? 160,
            ...position,
          },
          // Stay invisible for the first frame, until the menu has been measured and placed.
          !(anchor && size) && styles.measuring,
        ]}
      >
        {items.map((item) => (
          <MenuRow key={item.key ?? item.label} item={item} onSelect={select} />
        ))}
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    backgroundColor: 'transparent',
  },
  menu: {
    position: 'absolute',
    paddingVertical: 4,
    borderRadius: 10,
    borderWidth: 1,
    maxWidth: 320,
  },
  measuring: {
    opacity: 0,
  },
  shadow: Platform.select({
    web: { boxShadow: '0 8px 24px rgba(0, 0, 0, 0.14)' },
    default: { shadowColor: '#000', shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.16, shadowRadius: 16, elevation: 8 },
  })!,
  shadowDark: Platform.select({
    web: { boxShadow: '0 8px 24px rgba(0, 0, 0, 0.6)' },
    default: { shadowColor: '#000', shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.5, shadowRadius: 16, elevation: 8 },
  })!,
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 40,
    paddingHorizontal: 14,
    marginHorizontal: 4,
    borderRadius: 6,
  },
  itemIcon: {
    width: 18,
    marginRight: 10,
    alignItems: 'center',
  },
  itemText: {
    fontSize: 15,
  },
  disabled: {
    opacity: 0.45,
  },
});
