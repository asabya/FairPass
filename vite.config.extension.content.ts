import { defineConfig } from 'vite'
import { resolve } from 'path'

// Content scripts build: IIFE format (no ES module support in content scripts)
export default defineConfig({
  resolve: {
    alias: {
      '@shared': resolve(__dirname, 'src'),
    },
  },
  build: {
    outDir: 'dist-extension',
    emptyOutDir: false, // Don't wipe the main build output
    lib: {
      entry: resolve(__dirname, 'extension/src/content/detector.ts'),
      formats: ['iife'],
      name: 'FairPassDetector',
      fileName: () => 'detector.js',
    },
    rollupOptions: {
      output: {
        // Ensure everything is inlined into a single file
        inlineDynamicImports: true,
      },
    },
  },
})
