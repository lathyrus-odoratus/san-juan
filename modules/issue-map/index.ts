import { copyFile, mkdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { addDevServerHandler, defineNuxtModule } from '@nuxt/kit'
import { defineEventHandler, getRequestURL, setResponseHeader } from 'h3'

const ROUTE = '/issue-map'

/**
 * Serves docs/todo/issue-map.html at /issue-map, in dev and in the production build.
 *
 * docs/ stays the only copy of the page. CI skips pushes that only change docs/, so editing the map
 * never redeploys the site (a deploy clears the games in progress); the site serves the new map from
 * the next deploy that changes code. Issue states are fetched from GitHub by the page itself, so they
 * are current either way.
 */
export default defineNuxtModule({
  meta: { name: 'issue-map' },
  setup(_options, nuxt) {
    const source = join(nuxt.options.rootDir, 'docs/todo/issue-map.html')

    if (nuxt.options.dev) {
      // Read the file on every request, so edits show without restarting the dev server.
      addDevServerHandler({
        route: ROUTE,
        handler: defineEventHandler(async (event) => {
          // A dev handler also gets longer paths that start with the route, such as
          // /issue-map.html; leave those to the rest of the server, as the production build does.
          if (getRequestURL(event).pathname.replace(/\/$/, '') !== ROUTE) {
            return
          }
          setResponseHeader(event, 'content-type', 'text/html; charset=utf-8')
          return readFile(source, 'utf8')
        })
      })
      return
    }

    // Nitro has copied public/ into the output by now and lists that folder when it bundles the
    // server next, so the page is served like any file in public/. Nitro serves a folder's
    // index.html at the folder's path, which gives the address without a file name.
    nuxt.hook('nitro:init', (nitro) => {
      nitro.hooks.hook('rollup:before', async () => {
        const directory = join(nitro.options.output.publicDir, ROUTE)
        await mkdir(directory, { recursive: true })
        await copyFile(source, join(directory, 'index.html'))
      })
    })
  }
})
