import { fieldToEvidence } from '../../../content/passive'
import type { Confidence, Evidence } from '../../origin'
import type { OriginSource, ProductSeed } from '../source'
import type { ParsedAmazonPage } from './parse-amazon-page'

/**
 * The same product's page on another Amazon store.
 *
 * Measured in SOURCE-COVERAGE.md (2026-12-19): amazon.com states an origin on none of
 * the 15 corpus products, while amazon.ca states one for 8 of them under the same ASIN.
 * Stores share catalogue entries for established brands, and amazon.ca shows the
 * "Country of Origin" row that amazon.com leaves out.
 *
 * Three rules keep this honest:
 *
 * - **Same product, checked.** An ASIN on another store is not guaranteed to be the same
 *   item, so a field is used only when the GTIN matches, or the model number where either
 *   page has no GTIN. With neither to compare, nothing is used.
 * - **Signed out.** The request carries no cookies (`credentials: 'omit'`) and no
 *   identifying headers: the user's account on the other store is never involved.
 * - **A robot check stops it.** It is reported as a failed source, never retried or
 *   worked around.
 *
 * What it reads is another store's listing, and stores sometimes disagree (Owala: China
 * on .ca, USA on the EU stores), so each field's confidence drops one step and the
 * evidence names the store it came from.
 */
export interface FetchedPage {
  status: number
  html: string
}

export interface AmazonStoreDeps {
  fetchPage(url: string, signal: AbortSignal): Promise<FetchedPage>
  parsePage(html: string, url: string): Promise<ParsedAmazonPage>
  now?: () => Date
}

const STEP_DOWN: Record<Confidence, Confidence> = { high: 'medium', medium: 'low', low: 'low' }

const sameModel = (a: string, b: string) =>
  a.replace(/[\s-]/g, '').toLowerCase() === b.replace(/[\s-]/g, '').toLowerCase()

/** Whether the other store's page is provably the same product as the seed. */
export function isSameProduct(seed: ProductSeed, page: ParsedAmazonPage): boolean {
  if (seed.gtin && page.gtin) return seed.gtin === page.gtin
  if (seed.model && page.model) return sameModel(seed.model, page.model)
  return false
}

export function amazonStoreSource(
  store: 'amazon.ca',
  forMarketplaces: readonly ProductSeed['marketplace'][],
  deps: AmazonStoreDeps
): OriginSource {
  const id = store.replace('.', '-')
  return {
    id,
    label: `The same product on ${store}`,
    origins: [`https://www.${store}/*`],
    applies: (seed) => forMarketplaces.includes(seed.marketplace),

    async search(seed, signal): Promise<Evidence[]> {
      const url = `https://www.${store}/dp/${seed.asin}`
      const page = await deps.fetchPage(url, signal)
      if (page.status === 404) return []
      if (page.status >= 400) throw new Error(`${store} answered HTTP ${page.status}`)

      const parsed = await deps.parsePage(page.html, url)
      if (parsed.robotCheck) throw new Error(`${store} asked for a robot check; not retried`)
      if (!parsed.isProduct || !isSameProduct(seed, parsed)) return []

      const at = (deps.now ?? (() => new Date()))().toISOString()
      return parsed.fields.map((field) => ({
        ...fieldToEvidence(field, url, at),
        sourceId: id,
        sourceLabel: `${store}: ${field.label}`,
        confidence: STEP_DOWN[field.confidence],
      }))
    },
  }
}

/** The real fetch: signed out, no cookies, the browser's own headers. */
export async function fetchSignedOut(url: string, signal: AbortSignal): Promise<FetchedPage> {
  const response = await fetch(url, { credentials: 'omit', redirect: 'follow', signal })
  return { status: response.status, html: await response.text() }
}
