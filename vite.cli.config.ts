// Builds the `mallu` command into dist/mallu.js: one file with no runtime dependencies.
import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));

export default defineConfig({
  define: { __MALLU_VERSION__: JSON.stringify(pkg.version) },
  build: {
    ssr: 'src/cli/mallu.ts',
    outDir: 'dist',
    emptyOutDir: false, // the library build is already in dist/
    target: 'node18',
    minify: false,
    rollupOptions: {
      output: { entryFileNames: 'mallu.js', banner: '#!/usr/bin/env node' },
    },
  },
});
