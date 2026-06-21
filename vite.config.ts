/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// El repo de GitHub Pages servirá la app bajo /boulder-planner/.
// Para desarrollo local Vite ignora `base`. Si publicás bajo otro nombre de
// repo, cambiá BASE o seteá la env VITE_BASE.
const base = process.env.VITE_BASE ?? '/boulder-planner/'

// https://vite.dev/config/
export default defineConfig({
  base,
  plugins: [react()],
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
})
