import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Local web preview of the components (npm run dev). This is where the
// react-native -> react-native-web alias belongs, same as in any consuming web app.
export default defineConfig({
  root: 'playground',
  plugins: [react()],
  resolve: {
    alias: { 'react-native': 'react-native-web' },
    extensions: ['.web.tsx', '.web.ts', '.tsx', '.ts', '.web.js', '.js'],
  },
  define: { __DEV__: JSON.stringify(true) },
});
