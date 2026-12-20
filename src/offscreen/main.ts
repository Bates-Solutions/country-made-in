import { parseAmazonPage } from '../shared/deep/sources/parse-amazon-page'
import { OFFSCREEN_PARSE } from '../shared/deep/offscreen'

/**
 * The offscreen document: a hidden extension page whose only job is to parse HTML.
 *
 * The service worker fetches another store's page but has no DOM to read it with, and
 * the extractor needs a real one. `DOMParser` here builds an inert document: no scripts
 * run, no resources load.
 */
chrome.runtime.onMessage.addListener((message: unknown, _sender, reply) => {
  const m = message as { type?: unknown; html?: unknown; url?: unknown }
  if (m?.type !== OFFSCREEN_PARSE || typeof m.html !== 'string' || typeof m.url !== 'string') {
    return false
  }
  const doc = new DOMParser().parseFromString(m.html, 'text/html')
  reply(parseAmazonPage(doc, m.url))
  return false
})
