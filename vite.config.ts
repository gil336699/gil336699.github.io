// Vite builds the stylesheet and the HTML shell; scripts/prerender.mjs then writes one HTML file per page.
// base is '/' (not './' as in the apps) because this is the user site at the root of gil336699.github.io,
// and pages live in nested folders such as /work/medical/, where './' would point to the wrong place.
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

export default defineConfig({
  base: '/',
  plugins: [react()],
  // The 3D viewer's file is three.js, about 620 kB (160 kB compressed). It is fetched only on a sheet with a model,
  // as that model comes into view, so its size never touches the other pages.
  build: { outDir: 'dist', emptyOutDir: true, chunkSizeWarningLimit: 700 },
  test: {
    environment: 'node',
    include: ['src/**/*.test.{ts,tsx}', 'scripts/**/*.test.{ts,mjs}'],
  },
})
