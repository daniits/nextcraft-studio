import { StyleSheet, View } from 'react-native';
import { ChevronDown } from '../../utils/icons';
import { BaseButton, type BaseButtonProps } from '../BaseButton/BaseButton';
import { Menu, type MenuItem } from '../Menu/Menu';
import { useMenuAnchor } from '../Menu/useMenuAnchor';

export interface DropdownButtonProps extends Omit<BaseButtonProps, 'onPress' | 'renderRightIcon'> {
  items: MenuItem[];
  /** Line the menu up with the button's left (`start`) or right (`end`) edge. */
  menuAlign?: 'start' | 'end';
}

/** A button that opens a menu of actions. */
export const DropdownButton = ({ items, menuAlign = 'start', fullWidth, ...rest }: DropdownButtonProps) => {
  const menu = useMenuAnchor();

  return (
    <View ref={menu.ref} collapsable={false} style={fullWidth ? styles.stretch : styles.start}>
      <BaseButton
        {...rest}
        fullWidth={fullWidth}
        renderRightIcon={ChevronDown}
        aria-haspopup="menu"
        aria-expanded={menu.open}
        onPress={menu.show}
      />
      <Menu visible={menu.open} anchor={menu.anchor} items={items} onClose={menu.close} align={menuAlign} />
    </View>
  );
};

const styles = StyleSheet.create({
  start: { alignSelf: 'flex-start' },
  stretch: { alignSelf: 'stretch' },
});
