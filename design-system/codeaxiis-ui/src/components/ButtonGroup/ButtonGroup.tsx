import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { borderRadius } from '../../theme';
import {
  BaseButton,
  type ButtonColor,
  type ButtonIcon,
  type ButtonRounded,
  type ButtonSize,
  type ButtonVariant,
} from '../BaseButton/BaseButton';

export interface ButtonGroupOption<T extends string | number> {
  value: T;
  label?: string;
  icon?: ButtonIcon;
  /** Needed when the option has an icon and no label. */
  accessibilityLabel?: string;
  disabled?: boolean;
}

export interface ButtonGroupProps<T extends string | number> {
  options: ButtonGroupOption<T>[];
  value: T;
  onChange: (value: T) => void;
  color?: ButtonColor;
  size?: ButtonSize;
  rounded?: ButtonRounded;
  selectedVariant?: ButtonVariant;
  unselectedVariant?: ButtonVariant;
  /** Stretch to the parent's width, sharing it equally between options. */
  fullWidth?: boolean;
  style?: StyleProp<ViewStyle>;
}

/** Joined row of buttons where exactly one is selected (segmented control). */
export const ButtonGroup = <T extends string | number>({
  options,
  value,
  onChange,
  color = 'primary',
  size = 'md',
  rounded = 'md',
  selectedVariant = 'filled',
  unselectedVariant = 'outlined',
  fullWidth = false,
  style,
}: ButtonGroupProps<T>) => {
  const radius = borderRadius[rounded];

  return (
    <View role="radiogroup" style={[styles.row, fullWidth && styles.fullWidth, style]}>
      {options.map((option, index) => {
        const isFirst = index === 0;
        const isLast = index === options.length - 1;
        const isSelected = option.value === value;
        return (
          <BaseButton
            key={String(option.value)}
            text={option.label}
            renderLeftIcon={option.icon}
            accessibilityLabel={option.accessibilityLabel ?? option.label}
            role="radio"
            aria-checked={isSelected}
            accessibilityState={{ selected: isSelected, checked: isSelected }}
            disabled={option.disabled}
            variant={isSelected ? selectedVariant : unselectedVariant}
            color={color}
            size={size}
            rounded="none"
            onPress={() => onChange(option.value)}
            style={[
              styles.clip,
              fullWidth && styles.grow,
              !isFirst && styles.overlap,
              isSelected && styles.raised,
              isFirst && { borderTopLeftRadius: radius, borderBottomLeftRadius: radius },
              isLast && { borderTopRightRadius: radius, borderBottomRightRadius: radius },
            ]}
          />
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignSelf: 'flex-start',
  },
  fullWidth: {
    alignSelf: 'stretch',
  },
  grow: {
    flex: 1,
  },
  // Keeps the hover layer inside the half-rounded end corners.
  clip: {
    overflow: 'hidden',
  },
  // Adjacent borders overlap so the dividers are 1px, not 2px.
  overlap: {
    marginLeft: -1,
  },
  raised: {
    zIndex: 1,
  },
});
