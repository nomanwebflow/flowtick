import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { crx } from '@crxjs/vite-plugin'
import manifest from './manifest.json' with { type: 'json' }
import path from 'path'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

export default defineConfig(({ mode }) => {
    const env = loadEnv(mode, process.cwd(), '')

    return {
        plugins: [react(), crx({ manifest })],
        resolve: {
            alias: {
                '@': path.resolve(__dirname, './src'),
            },
        },
        define: {
            'import.meta.env.VITE_CONVEX_URL': JSON.stringify(env.VITE_CONVEX_URL),
        },
        base: './',
        build: {
            rollupOptions: {
                output: {
                    // Prevent service worker chunks from being split
                    // which causes Chrome Status 15 errors
                    manualChunks: (id) => {
                        if (id.includes('background')) {
                            return 'background'
                        }
                    },
                },
            },
        },
        worker: {
            format: 'es',
        }
    }
})
