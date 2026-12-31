/** How the product on the page compares with the one the other store served. */
export type MatchResult = 'gtin' | 'gtin-differs' | 'model' | 'model-differs' | 'nothing-to-compare'

/** Where a lookup ended. Each value is one row of the tally in `SOURCE-COVERAGE.md`. */
export type LookupResult =
  | 'answer'
  /** The same product, but its page states no origin. */
  | 'no-origin'
  /** A product page that is not provably the same product. */
  | 'no-match'
  | 'not-listed'
  /** A page came back, but not a product page. */
  | 'not-a-product'
  | 'robot-check'
  | 'http-error'
  /** The fetch or the page reader failed, or the search was cancelled. */
  | 'error'

/** What one lookup on another store saw at each step. */
export interface LookupTrace {
  store: string
  asin: string
  result: LookupResult
  status?: number
  error?: string
  match?: MatchResult
  /** Identifiers from the page being browsed. */
  seed: { gtin: string | null; model: string | null }
  /** Identifiers from the other store's page. */
  page?: { gtin: string | null; model: string | null }
  /** Origin fields on the other store's page, listed even when the match rejected them. */
  fields?: string[]
}

/** One line of JSON, so a session's lookups can be copied out of the console and counted. */
export function logLookup(trace: LookupTrace): void {
  console.log(`[country-made-in] lookup ${JSON.stringify(trace)}`)
}
