// https://nuxt.com/docs/api/configuration/nuxt-config
import tailwindcss from "@tailwindcss/vite";

export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  devtools: { enabled: true },
  // nuxi only reads PORT from the shell; .env is loaded before this file is evaluated,
  // so reading it here lets PORT in .env choose the dev server port too.
  devServer: {
    port: Number(process.env.PORT) || 3000
  },
  vite: {
    plugins: [
      tailwindcss(),
    ],
  },
  css: ['./app/assets/css/main.css'],
  modules: ['@nuxt/eslint', '@nuxt/test-utils/module','@nuxt/ui'],
  runtimeConfig: {
    discordClientId: '',
    discordClientSecret: '',
    discordRedirectUri: '',
    sessionSecret: ''
  },
  // Follow the system by default; users can switch in the header. The game table has a fixed
  // light palette, so app/pages/game/[id].vue forces light mode with definePageMeta.
  colorMode: {
    preference: 'system',
    fallback: 'light'
  },
})