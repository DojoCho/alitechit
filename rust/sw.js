/**
 * Service worker for the web build only.
 *
 * The page already promises "works offline": true in the installed app, which carries
 * everything in its bundle, but until now a lie on the web. This makes it true there
 * too, and it is also what Chrome wants before it offers to install the site.
 *
 * Two strategies, for two very different kinds of file:
 *  - the shell (document, scripts, styles, fonts) is served from cache first and
 *    refreshed in the background, so a cold start on a dead signal still works;
 *  - the 1200-odd item icons are cached the first time they are actually drawn.
 *    Precaching 5.9 MB of art nobody has looked at yet would be rude on mobile data.
 */
const VERSION = 'rrt-v1'
const SHELL = `${VERSION}-shell`
const ICONS = `${VERSION}-icons`

// Only the entry point. Vite fingerprints the rest, so the shell cache fills itself
// on first visit rather than carrying a list that goes stale on every build.
const ENTRY = ['./', './index.html', './manifest.webmanifest']

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL)
      .then((cache) => cache.addAll(ENTRY))
      .catch(() => undefined)
      .then(() => self.skipWaiting())
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => !k.startsWith(VERSION)).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  )
})

function cacheFirst(request, cacheName) {
  return caches.open(cacheName).then((cache) =>
    cache.match(request).then((hit) => {
      const live = fetch(request)
        .then((response) => {
          if (response.ok) cache.put(request, response.clone())
          return response
        })
        .catch(() => hit)
      return hit || live
    })
  )
}

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return

  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return

  if (url.pathname.includes('/icons/')) {
    event.respondWith(cacheFirst(request, ICONS))
    return
  }

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(() =>
        caches.match('./index.html', { ignoreSearch: true }).then((hit) => hit || Response.error())
      )
    )
    return
  }

  event.respondWith(cacheFirst(request, SHELL))
})
