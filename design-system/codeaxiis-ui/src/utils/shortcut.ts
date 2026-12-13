import { Platform } from 'react-native';

const isMac = () =>
  Platform.OS === 'web' && typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

interface ParsedShortcut {
  key: string;
  mod: boolean;
  shift: boolean;
  alt: boolean;
}

/** `'/'`, `'k'`, `'mod+k'`, `'shift+/'`; `mod` means ⌘ on Mac and Ctrl elsewhere. */
export const parseShortcut = (shortcut: string): ParsedShortcut => {
  const parts = shortcut.toLowerCase().split('+');
  // A trailing "+" (e.g. "mod++") means the plus key itself.
  const key = shortcut.endsWith('++') ? '+' : parts[parts.length - 1];
  return { key, mod: parts.includes('mod'), shift: parts.includes('shift'), alt: parts.includes('alt') };
};

/** Human label for the key cap: `/`, `⌘K`, `Ctrl K`. */
export const formatShortcut = (shortcut: string) => {
  const { key, mod, shift, alt } = parseShortcut(shortcut);
  const mac = isMac();
  const mods = [mod ? (mac ? '⌘' : 'Ctrl') : '', shift ? (mac ? '⇧' : 'Shift') : '', alt ? (mac ? '⌥' : 'Alt') : ''].filter(Boolean);
  const label = key.length === 1 ? key.toUpperCase() : key[0].toUpperCase() + key.slice(1);
  if (!mods.length) return key.length === 1 ? key : label;
  return mac ? `${mods.join('')}${label}` : `${mods.join(' ')} ${label}`;
};

const isTypingTarget = (target: EventTarget | null) => {
  const el = target as HTMLElement | null;
  if (!el || !el.tagName) return false;
  const tag = el.tagName.toLowerCase();
  return tag === 'input' || tag === 'textarea' || tag === 'select' || el.isContentEditable;
};

/**
 * Web only: calls `onTrigger` when the shortcut is pressed anywhere on the page, except while
 * the user is already typing in another field (a plain `/` must still type a slash there).
 * Returns a cleanup function.
 */
export const listenForShortcut = (shortcut: string, onTrigger: () => void) => {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return () => {};
  const { key, mod, shift, alt } = parseShortcut(shortcut);
  const handler = (event: KeyboardEvent) => {
    const modPressed = isMac() ? event.metaKey : event.ctrlKey;
    if (event.key.toLowerCase() !== key || modPressed !== mod || event.altKey !== alt) return;
    if (shift && !event.shiftKey) return;
    if (!mod && isTypingTarget(event.target)) return;
    event.preventDefault();
    onTrigger();
  };
  document.addEventListener('keydown', handler);
  return () => document.removeEventListener('keydown', handler);
};
