import { extractOriginFields } from '../../../content/adapters/extract'
import { extractIdentity } from '../../../content/adapters/identity'
import type { OriginField } from '../../../content/adapters/extract'

/**
 * What another Amazon store's product page says, reduced to plain data.
 *
 * Plain so it can cross a message boundary: the service worker has no DOM, so the page is
 * parsed in the offscreen document (`src/offscreen/`) and only this comes back.
 */
export interface ParsedAmazonPage {
  /** Amazon answered with its robot check instead of the page. */
  robotCheck: boolean
  /** The page is a product page at all (a missing ASIN renders a "page not found" dog). */
  isProduct: boolean
  gtin: string | null
  model: string | null
  fields: OriginField[]
}

/**
 * Amazon's robot check. Detected so it can be reported and respected: the source stops
 * and says so, it never retries or works around it.
 */
function isRobotCheck(root: Document): boolean {
  if (root.querySelector('form[action*="validateCaptcha"]')) return true
  const text = root.body?.textContent ?? ''
  return /Enter the characters you see below|Type the characters you see in this image|To discuss automated access to Amazon data/i.test(
    text
  )
}

/** Read another store's product page with the same extractor the badge uses. */
export function parseAmazonPage(doc: Document, url: string): ParsedAmazonPage {
  if (isRobotCheck(doc)) {
    return { robotCheck: true, isProduct: false, gtin: null, model: null, fields: [] }
  }
  const isProduct = doc.querySelector('#productTitle') !== null
  if (!isProduct) {
    return { robotCheck: false, isProduct: false, gtin: null, model: null, fields: [] }
  }
  const identity = extractIdentity(doc, url)
  return {
    robotCheck: false,
    isProduct: true,
    gtin: identity.gtin,
    model: identity.model,
    fields: extractOriginFields(doc),
  }
}
