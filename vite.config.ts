import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  build:
    process.env.ATLAS_SCENE_TEST === '1'
      ? {
          rollupOptions: {
            input: {
              main: resolve('index.html'),
              atlasFixture: resolve('e2e/atlas-scene-fixture/index.html'),
              shellFixture: resolve('e2e/atlas-shell-fixture/index.html'),
              storageFixture: resolve('e2e/storage-fixture/index.html'),
            },
          },
        }
      : {},
  test: {
    projects: [
      {
        test: {
          name: 'engine',
          environment: 'node',
          include: ['src/engine/**/*.test.ts', 'src/rules/**/*.test.ts'],
        },
      },
      {
        extends: true,
        test: {
          name: 'ui',
          environment: 'jsdom',
          include: ['src/**/*.test.{ts,tsx}'],
          exclude: ['src/engine/**', 'src/rules/**'],
          setupFiles: ['./src/test/setup.ts'],
        },
      },
    ],
  },
});
