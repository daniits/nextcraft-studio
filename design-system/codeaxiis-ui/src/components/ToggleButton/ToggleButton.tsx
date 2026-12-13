import { useState } from 'react';
import type { GestureResponderEvent } from 'react-native';
import { BaseButton, type BaseButtonProps, type ButtonVariant } from '../BaseButton/BaseButton';

export interface ToggleButtonProps extends Omit<BaseButtonProps, 'variant'> {
  /** Controlled on/off state. Leave out to let the button manage it (see `defaultSelected`). */
  selected?: boolean;
  defaultSelected?: boolean;
  onChange?: (selected: boolean) => void;
  selectedVariant?: ButtonVariant;
  unselectedVariant?: ButtonVariant;
}

/** A button that stays pressed: bold/italic, favourite, follow, filter chips. */
export const ToggleButton = ({
  selected,
  defaultSelected = false,
  onChange,
  selectedVariant = 'filled',
  unselectedVariant = 'outlined',
  onPress,
  accessibilityState,
  ...rest
}: ToggleButtonProps) => {
  const [internal, setInternal] = useState(defaultSelected);
  const isOn = selected ?? internal;

  const handlePress = (event: GestureResponderEvent) => {
    if (selected === undefined) setInternal(!isOn);
    onChange?.(!isOn);
    onPress?.(event);
  };

  return (
    <BaseButton
      {...rest}
      variant={isOn ? selectedVariant : unselectedVariant}
      onPress={handlePress}
      aria-pressed={isOn}
      accessibilityState={{ ...accessibilityState, selected: isOn }}
    />
  );
};
