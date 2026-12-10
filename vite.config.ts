import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: '/healthy-hands/',
  plugins: [
    vue(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.png', 'logo.png'],
      manifest: {
        name: 'Healthy Hands',
        short_name: 'Healthy Hands',
        description: 'Private hand and wrist self-checks: motor tests, webcam range of motion, QuickDASH/BCTQ-inspired questionnaire and a breathing studio.',
        theme_color: '#171512',
        background_color: '#171512',
        display: 'standalone',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'logo.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,png,woff2}'],
        // The hand-tracking runtime and model are large: cache them on first use.
        runtimeCaching: [
          {
            urlPattern: /\.(wasm|task)$/,
            handler: 'CacheFirst',
            options: { cacheName: 'hand-model', expiration: { maxEntries: 6 } },
          },
          {
            urlPattern: /vision_wasm_internal.*\.js$/,
            handler: 'CacheFirst',
            options: { cacheName: 'hand-model-loader', expiration: { maxEntries: 4 } },
          },
        ],
      },
    }),
  ],
});
