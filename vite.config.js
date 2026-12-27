import { defineConfig } from 'vite';
import { resolve } from 'node:path';

export default defineConfig({
  build: {
    rollupOptions: {
      input: {
        index: resolve(import.meta.dirname, 'index.html'),
        action1: resolve(import.meta.dirname, 'action1.html'),
        action2: resolve(import.meta.dirname, 'action2.html'),
        action3: resolve(import.meta.dirname, 'action3.html'),
        action4: resolve(import.meta.dirname, 'action4.html'),
        action5: resolve(import.meta.dirname, 'action5.html'),
        action6: resolve(import.meta.dirname, 'action6.html'),
        action7: resolve(import.meta.dirname, 'action7.html'),
        action8: resolve(import.meta.dirname, 'action8.html'),
        action9: resolve(import.meta.dirname, 'action9.html'),
        action10: resolve(import.meta.dirname, 'action10.html'),
      },
    },
  },
});
