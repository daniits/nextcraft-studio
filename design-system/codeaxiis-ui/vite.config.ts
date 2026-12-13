import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import dts from 'vite-plugin-dts';
import { resolve } from 'node:path';

// Library build. `react-native` is kept external and NOT aliased here, so the
// published bundle works in Metro (mobile) as-is. Web apps alias
// react-native -> react-native-web in their own bundler config.
export default defineConfig({
  plugins: [react(), dts({ include: ['src'], insertTypesEntry: true })],
  build: {
    lib: {
      entry: resolve(import.meta.dirname, 'src/index.ts'),
      formats: ['es', 'cjs'],
      fileName: (format) => `index.${format === 'es' ? 'js' : 'cjs'}`,
    },
    rollupOptions: {
      external: ['react', 'react/jsx-runtime', 'react-dom', 'react-native', 'react-native-web'],
      // Components use hooks/interaction, so Next.js App Router must treat them as client components.
      output: { banner: '"use client";' },
    },
  },
});
