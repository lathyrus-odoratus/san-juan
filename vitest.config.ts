import { defineVitestConfig } from '@nuxt/test-utils/config'

export default defineVitestConfig({
  test: {
    environment: 'happy-dom',
    include: ['tests/unit/**/*.test.ts'],
    exclude: ['node_modules', '.nuxt', 'dist'],
    // Node 25+ has its own `localStorage`, which is undefined without a storage file and hides
    // happy-dom's. Turning it off keeps `window.localStorage` working in tests.
    execArgv: ['--no-experimental-webstorage'],
  },
})
