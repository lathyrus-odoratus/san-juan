import { copyFile, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { addDevServerHandler, defineNuxtModule } from '@nuxt/kit'
import { defineEventHandler, setResponseHeader } from 'h3'

const FILE_NAME = 'issue-map.html'

/**
 * Serves docs/todo/issue-map.html at /issue-map.html, in dev and in the production build.
 *
 * docs/ stays the only copy of the page. CI skips pushes that only change docs/, so editing the map
 * never redeploys the site (a deploy clears the games in progress); the site serves the new map from
 * the next deploy that changes code. Issue states are fetched from GitHub by the page itself, so they
 * are current either way.
 */
export default defineNuxtModule({
  meta: { name: 'issue-map' },
  setup(_options, nuxt) {
    const source = join(nuxt.options.rootDir, 'docs/todo', FILE_NAME)

    if (nuxt.options.dev) {
      // Read the file on every request, so edits show without restarting the dev server.
      addDevServerHandler({
        route: `/${FILE_NAME}`,
        handler: defineEventHandler(async (event) => {
          setResponseHeader(event, 'content-type', 'text/html; charset=utf-8')
          return readFile(source, 'utf8')
        })
      })
      return
    }

    // Nitro has copied public/ into the output by now and lists that folder when it bundles the
    // server next, so the page is served like any file in public/.
    nuxt.hook('nitro:init', (nitro) => {
      nitro.hooks.hook('rollup:before', async () => {
        await copyFile(source, join(nitro.options.output.publicDir, FILE_NAME))
      })
    })
  }
})
