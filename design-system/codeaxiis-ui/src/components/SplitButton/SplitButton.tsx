import { StyleSheet, View, type GestureResponderEvent, type StyleProp, type ViewStyle } from 'react-native';
import { useTheme, withAlpha } from '../../theme';
import { ChevronDown } from '../../utils/icons';
import {
  BaseButton,
  getButtonForeground,
  type ButtonColor,
  type ButtonIcon,
  type ButtonRounded,
  type ButtonSize,
  type ButtonVariant,
} from '../BaseButton/BaseButton';
import { Menu, type MenuItem } from '../Menu/Menu';
import { useMenuAnchor } from '../Menu/useMenuAnchor';

export interface SplitButtonProps {
  /** Main action label. */
  text: string;
  onPress?: (event: GestureResponderEvent) => void;
  /** Secondary actions shown in the menu. */
  items: MenuItem[];
  variant?: Exclude<ButtonVariant, 'link' | 'icon-only' | 'text'>;
  color?: ButtonColor;
  size?: ButtonSize;
  rounded?: ButtonRounded;
  renderLeftIcon?: ButtonIcon;
  loading?: boolean;
  disabled?: boolean;
  /** Accessible name of the arrow part. */
  menuLabel?: string;
  style?: StyleProp<ViewStyle>;
}

/** Main action on the left, arrow on the right that opens more related actions. */
export const SplitButton = ({
  text,
  onPress,
  items,
  variant = 'filled',
  color = 'primary',
  size = 'md',
  rounded = 'md',
  renderLeftIcon,
  loading,
  disabled,
  menuLabel = 'More options',
  style,
}: SplitButtonProps) => {
  const theme = useTheme();
  const menu = useMenuAnchor();
  const radius = theme.borderRadius[rounded];
  const divider = withAlpha(getButtonForeground(theme, variant, color), 0.35);
  const shared = { variant, color, size, disabled, rounded: 'none' as const };

  return (
    <View ref={menu.ref} collapsable={false} style={[styles.row, style]}>
      <BaseButton
        {...shared}
        text={text}
        onPress={onPress}
        loading={loading}
        renderLeftIcon={renderLeftIcon}
        style={[styles.clip, { borderTopLeftRadius: radius, borderBottomLeftRadius: radius }]}
      />
      <BaseButton
        {...shared}
        accessibilityLabel={menuLabel}
        aria-haspopup="menu"
        aria-expanded={menu.open}
        renderLeftIcon={ChevronDown}
        onPress={menu.show}
        style={[
          styles.clip,
          styles.arrow,
          { borderTopRightRadius: radius, borderBottomRightRadius: radius },
          variant === 'filled' || variant === 'tonal' ? { borderLeftColor: divider } : styles.overlap,
        ]}
      />
      <Menu visible={menu.open} anchor={menu.anchor} items={items} onClose={menu.close} align="end" />
    </View>
  );
};

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignSelf: 'flex-start',
  },
  // Keeps the hover layer inside the half-rounded corners.
  clip: {
    overflow: 'hidden',
  },
  arrow: {
    width: undefined,
    paddingHorizontal: 6,
  },
  // Outlined halves share one border line.
  overlap: {
    marginLeft: -1,
  },
});
