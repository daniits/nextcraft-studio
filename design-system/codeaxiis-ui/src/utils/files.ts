import { Platform } from 'react-native';

/** The parts of a browser `File` the attach callbacks expose (real `File` objects satisfy it). */
export interface WebFile {
  name: string;
  size: number;
  type: string;
}

/**
 * On the web, opens the browser file picker (through a detached `<input type="file">`, so no HTML
 * is rendered) and passes the chosen files. On native it calls `onPick()` with no files, so the app
 * can open its own picker (e.g. expo-image-picker).
 */
export const pickFiles = (accept: string, onPick: (files?: readonly WebFile[]) => void) => {
  if (Platform.OS === 'web' && typeof document !== 'undefined') {
    const picker = document.createElement('input');
    picker.type = 'file';
    picker.accept = accept;
    picker.multiple = true;
    picker.onchange = () => onPick(picker.files ? Array.from(picker.files) : []);
    picker.click();
  } else {
    onPick();
  }
};
