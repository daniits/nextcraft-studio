import { useRef, useState, type ComponentRef, type RefObject } from 'react';
import type { View } from 'react-native';
import type { MenuAnchor } from './Menu';

export interface MenuAnchorState {
  ref: RefObject<ComponentRef<typeof View> | null>;
  anchor: MenuAnchor | null;
  open: boolean;
  show: () => void;
  close: () => void;
}

/** Ref for the element a menu opens from, plus open/close helpers that measure it on open. */
export const useMenuAnchor = (): MenuAnchorState => {
  const ref = useRef<ComponentRef<typeof View>>(null);
  const [anchor, setAnchor] = useState<MenuAnchor | null>(null);
  const [open, setOpen] = useState(false);

  const show = () => {
    ref.current?.measureInWindow((x, y, width, height) => {
      setAnchor({ x, y, width, height });
      setOpen(true);
    });
  };

  return { ref, anchor, open, show, close: () => setOpen(false) };
};
