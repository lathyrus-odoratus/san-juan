import { addPlugin, addServerHandler, createResolver, defineNuxtModule } from '@nuxt/kit'

/**
 * Lets one browser play all four seats while developing (#35). Everything it needs is
 * registered here and only under `nuxt dev`, so a production build never bundles it;
 * `npm run check:build` verifies that on the build output.
 */
export default defineNuxtModule({
  meta: { name: 'dev-players' },
  setup(_options, nuxt) {
    if (!nuxt.options.dev) {
      return
    }

    const { resolve } = createResolver(import.meta.url)
    addPlugin({ src: resolve('./runtime/switcher.client'), mode: 'client' })
    addServerHandler({ middleware: true, handler: resolve('./runtime/server/signIn') })
    addServerHandler({ route: '/api/dev/games', method: 'post', handler: resolve('./runtime/server/games.post') })
  }
})
