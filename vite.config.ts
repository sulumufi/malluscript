// Builds the library (what `import { run } from 'malluscript'` gives you) into dist/index.js.
// The `mallu` command has its own config: vite.cli.config.ts.
import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    lib: { entry: 'src/index.ts', formats: ['es'], fileName: 'index' },
    outDir: 'dist',
    emptyOutDir: true,
    target: 'es2022',
    minify: false,
  },
});
