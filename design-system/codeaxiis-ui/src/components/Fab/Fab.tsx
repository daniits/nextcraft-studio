import { StyleSheet } from 'react-native';
import { spacing } from '../../theme';
import { BaseButton, type ButtonIcon, type BaseButtonProps } from '../BaseButton/BaseButton';

export type FabPlacement = 'bottom-right' | 'bottom-left' | 'top-right' | 'top-left' | 'none';

export interface FabProps extends Omit<BaseButtonProps, 'renderLeftIcon' | 'renderRightIcon' | 'shadow'> {
  icon: ButtonIcon;
  /** Add a label for an "extended" FAB (pill with icon + text). */
  text?: string;
  /** Absolutely positions the FAB in a corner of its parent. `none` leaves it in the normal flow. */
  placement?: FabPlacement;
}

/** Floating action button: the main action of a screen, e.g. "compose" or "add". */
export const Fab = ({
  icon,
  text,
  placement = 'bottom-right',
  size = 'lg',
  rounded = 'full',
  variant = 'filled',
  style,
  ...rest
}: FabProps) => (
  <BaseButton
    {...rest}
    text={text}
    renderLeftIcon={icon}
    variant={variant}
    size={size}
    rounded={rounded}
    shadow
    style={[placement !== 'none' && [styles.floating, placementStyles[placement]], style]}
  />
);

const styles = StyleSheet.create({
  floating: {
    position: 'absolute',
    zIndex: 10,
  },
});

const placementStyles = StyleSheet.create({
  'bottom-right': { bottom: spacing.xl, right: spacing.xl },
  'bottom-left': { bottom: spacing.xl, left: spacing.xl },
  'top-right': { top: spacing.xl, right: spacing.xl },
  'top-left': { top: spacing.xl, left: spacing.xl },
});
