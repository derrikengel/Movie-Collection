import { fileURLToPath, URL } from 'node:url'
import { configDefaults, defineConfig } from 'vitest/config'
import vue from '@vitejs/plugin-vue'
import vueDevTools from 'vite-plugin-vue-devtools'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
export default defineConfig({
    plugins: [
        vue(),
        vueDevTools(),
        VitePWA({
            registerType: 'autoUpdate',
            strategies: 'injectManifest',
            srcDir: 'src',
            filename: 'sw.js',
            devOptions: {
                enabled: true,
                type: 'module',
            },
            manifest: {
                id: '/',
                name: 'Movies',
                short_name: 'Movies',
                description: 'Browse and manage the movie collection.',
                start_url: '/',
                scope: '/',
                display: 'standalone',
                launch_handler: {
                    client_mode: 'focus-existing'
                },
                background_color: '#060A0C',
                theme_color: '#060A0C',
                icons: [
                    {
                        src: '/icon-192.png',
                        sizes: '192x192',
                        type: 'image/png'
                    },
                    {
                        src: '/icon-512.png',
                        sizes: '512x512',
                        type: 'image/png'
                    },
                    {
                        src: '/icon-1024.png',
                        sizes: '1024x1024',
                        type: 'image/png'
                    },
                    {
                        src: '/icon-512.png',
                        sizes: '512x512',
                        type: 'image/png',
                        purpose: 'maskable'
                    },
                    {
                        src: '/icon-1024.png',
                        sizes: '1024x1024',
                        type: 'image/png',
                        purpose: 'maskable'
                    }
                ]
            }
        }),
    ],
    resolve: {
        alias: {
            '@': fileURLToPath(new URL('./src', import.meta.url))
        },
    },
    // Vitest: unit tests only. Playwright owns e2e/, Deno owns supabase/functions/ (docs/testing.md).
    test: {
        environment: 'node',
        exclude: [...configDefaults.exclude, 'e2e/**', 'supabase/**'],
        // Point the Supabase client at a dead address so a unit test that forgets to mock
        // @/lib/supabase fails loudly instead of reading or writing the production database.
        env: {
            VITE_SUPABASE_URL: 'http://127.0.0.1:9',
            VITE_SUPABASE_PUBLISHABLE_KEY: 'test-key',
        },
    },
})
