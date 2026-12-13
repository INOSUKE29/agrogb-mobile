import path from 'path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import electron from 'vite-plugin-electron/simple'

const packagesDir = path.resolve(import.meta.dirname, '../../packages')

// https://vite.dev/config/
export default defineConfig({
  base: './',
  resolve: {
    alias: {
      '@agrogb/types': path.resolve(packagesDir, 'types/index.mjs'),
      '@agrogb/shared': path.resolve(packagesDir, 'shared/index.js'),
      '@agrogb/services': path.resolve(packagesDir, 'services/src'),
      '@agrogb/ui': path.resolve(packagesDir, 'ui/index.mjs'),
    },
  },
  plugins: [
    react(),
    tailwindcss(),
    electron({
      main: {
        // Atalho para o processo Main do Electron
        entry: 'electron/main.ts',
      },
      preload: {
        input: 'electron/preload.ts',
      }
    }),
  ],
})
