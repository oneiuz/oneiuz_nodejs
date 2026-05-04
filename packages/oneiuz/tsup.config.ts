import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['src/index.ts'],
  format: ['esm'],
  dts: {
    resolve: ['@oneiuz/core', '@oneiuz/payme'],
  },
  clean: true,
  splitting: false,
  sourcemap: true,
  minify: false,
  // Bundle all workspace packages starting with @oneiuz/
  noExternal: [/^@oneiuz\//],
});
